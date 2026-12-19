from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

import numpy as np

from saam.cases import CaseService
from saam.dsp.prepare import (
    QUALITY_MIN,
    assess_signal_quality,
    prepare_ecg,
)
from saam.pipeline.agents.ingestion import (
    LEADS,
    IngestionResult,
    read_csv,
    read_wfdb,
    validate_case_id,
)
from saam.pipeline.graph import AgentOutput, CaseState
from saam.traceability import ArtifactFile, json_file


@dataclass(frozen=True)
class PreparationResult:
    case_id: str
    status: str
    quality_score: float | None
    files: dict[str, bytes]
    report: dict[str, Any]
    error: str | None = None


def _npy_bytes(array: np.ndarray) -> bytes:
    buffer = io.BytesIO()
    if array.dtype.kind in {"i", "f"}:
        array = array.astype(array.dtype.newbyteorder("<"), copy=False)
    np.lib.format.write_array(buffer, array, version=(1, 0), allow_pickle=False)
    return buffer.getvalue()


def _report_bytes(report: dict[str, Any]) -> bytes:
    return json_file("processing_report.json", report).data


def _result(
    ingestion: IngestionResult,
    status: str,
    quality_score: float | None,
    report: dict[str, Any],
    arrays: dict[str, np.ndarray] | None = None,
    error: str | None = None,
) -> PreparationResult:
    files: dict[str, bytes] = {}

    if arrays:
        for filename, array in arrays.items():
            files[filename] = _npy_bytes(array)

    files["processing_report.json"] = _report_bytes(report)

    return PreparationResult(
        case_id=ingestion.case_id,
        status=status,
        quality_score=quality_score,
        files=files,
        report=report,
        error=error,
    )


def prepare_case(
    ingestion: IngestionResult,
    quality_min: float = QUALITY_MIN,
) -> PreparationResult:
    """Prepare an ingested ECG and produce the T3.7 processed artifacts."""

    if not isinstance(ingestion, IngestionResult):
        raise TypeError("ingestion must be an IngestionResult")

    validate_case_id(ingestion.case_id)

    valid_quality_min = (
        isinstance(quality_min, (int, float))
        and np.isfinite(quality_min)
        and 0.0 <= quality_min <= 1.0
    )
    base_report: dict[str, Any] = {
        "case_id": ingestion.case_id,
        "source_format": ingestion.source_format,
        "quality_min": float(quality_min) if valid_quality_min else None,
    }

    if not valid_quality_min:
        report = {
            **base_report,
            "quality_pass": False,
            "status": "rejected",
            "reason": "quality_min must be between 0 and 1",
        }
        return _result(
            ingestion,
            "rejected",
            None,
            report,
            error=report["reason"],
        )

    quality_assessment = None
    try:
        signal = np.asarray(ingestion.signal, dtype=np.float64)

        if tuple(ingestion.leads) != LEADS:
            raise ValueError("Unexpected ECG lead names or order")
        if ingestion.source_format not in {"WFDB", "CSV"}:
            raise ValueError("Unsupported ECG source format")

        quality_assessment = assess_signal_quality(
            signal,
            ingestion.sampling_rate,
            units=ingestion.units,
        )
        quality_score = float(quality_assessment["quality_score"])
        per_lead_quality = quality_assessment["per_lead_quality"]

        quality_report = {
            **base_report,
            "quality_score": quality_score,
            "quality_min": float(quality_min),
            "quality_pass": quality_score >= quality_min,
            "per_lead_quality": per_lead_quality,
            "invalid_samples": quality_assessment["invalid_samples"],
            "invalid_reason": quality_assessment["invalid_reason"],
            "invalid_sample_policy": (
                "No interpolation or replacement; invalid samples are rejected."
            ),
        }

        if quality_score < quality_min:
            report = {
                **quality_report,
                "status": "quality_insufficient",
                "reason": (
                    f"ECG quality {quality_score:.6f} is below "
                    f"the required threshold {quality_min:.6f}"
                ),
            }
            return _result(
                ingestion,
                "quality_insufficient",
                quality_score,
                report,
                error=report["reason"],
            )

        prepared = prepare_ecg(
            signal,
            ingestion.sampling_rate,
            units=ingestion.units,
            quality_min=float(quality_min),
        )

        report = {
            **prepared["report"],
            "case_id": ingestion.case_id,
            "source_format": ingestion.source_format,
            "per_lead_quality": per_lead_quality,
            "status": "processed",
        }

        arrays = {
            "fir_input.npy": prepared["fir_input"],
            "fir_stage.npy": prepared["fir_stage"],
            "signal.npy": prepared["signal"],
        }

        return _result(
            ingestion,
            "processed",
            float(prepared["quality_score"]),
            report,
            arrays=arrays,
        )

    except (ValueError, TypeError, OSError, OverflowError):
        rejected_quality_score = (
            float(quality_assessment["quality_score"])
            if quality_assessment is not None
            else None
        )
        per_lead_quality = (
            quality_assessment["per_lead_quality"]
            if quality_assessment is not None
            else None
        )
        report = {
            **base_report,
            "quality_score": rejected_quality_score,
            "per_lead_quality": per_lead_quality,
            "invalid_samples": (
                quality_assessment["invalid_samples"]
                if quality_assessment is not None
                else None
            ),
            "invalid_reason": (
                quality_assessment["invalid_reason"]
                if quality_assessment is not None
                else None
            ),
            "status": "rejected",
            "quality_pass": False,
            "reason": "préparation impossible",
            "error_code": (
                "INVALID_SIGNAL"
                if quality_assessment is not None
                and quality_assessment["invalid_reason"] is not None
                else "PREPARATION_ERROR"
            ),
            "invalid_sample_policy": (
                "No interpolation, clipping, or replacement of invalid samples."
            ),
        }
        return _result(
            ingestion,
            "rejected",
            rejected_quality_score,
            report,
            error=report["reason"],
        )


def _load_ecg(
    files: dict[str, tuple[str, bytes]], case_ref: str, sampling_hz: int
) -> IngestionResult:
    if "ecg.csv" in files:
        signal, rate, leads, units, _ = read_csv(
            io.BytesIO(files["ecg.csv"][1]), sampling_hz, case_ref
        )
        source = "CSV"
    else:
        # L'en-tête et ses seules références locales ont été pseudonymisés à
        # l'ingestion. WFDB exige un chemin pour lire le couple .hea/.dat.
        with TemporaryDirectory(prefix="saam-wfdb-") as directory:
            root = Path(directory)
            for name in ("ecg.hea", "ecg.dat"):
                (root / name).write_bytes(files[name][1])
            signal, rate, leads, units, _ = read_wfdb(root / "ecg.hea", case_ref)
        source = "WFDB"
    if rate != sampling_hz:
        raise ValueError("Fréquence de l'ECG incohérente.")
    return IngestionResult(case_ref, signal, rate, leads, units, {}, None, source)


def preparation_agent(
    step: str,
    state: CaseState,
    files: dict[str, tuple[str, bytes]],
    *,
    cases: CaseService,
) -> AgentOutput:
    """Prépare les octets de l'artefact original déjà vérifié par le graphe."""
    case = cases.get_case(state["case_id"])
    prepared = prepare_case(
        _load_ecg(files, case["case_ref"], case["original_sampling_hz"])
    )
    if prepared.status == "rejected":
        raise ValueError("préparation impossible")
    insufficient = prepared.status == "quality_insufficient"
    metadata: dict[str, Any] = {
        key: value for key, value in prepared.report.items() if key != "case_id"
    }
    return AgentOutput(
        files=tuple(
            ArtifactFile(
                name,
                "application/json"
                if name.endswith(".json")
                else "application/octet-stream",
                data,
            )
            for name, data in prepared.files.items()
        ),
        metadata=metadata,
        decision="revision_requise" if insufficient else None,
        halt=insufficient,
        quality_score=prepared.quality_score,
        reason="qualité insuffisante" if insufficient else None,
    )
