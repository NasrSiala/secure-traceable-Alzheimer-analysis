"""T3.10 : caractéristiques explicites et prédiction avec poids vérifiés."""

from __future__ import annotations

import io
import pickle
from typing import cast

import neurokit2 as nk  # type: ignore[import-untyped]
import numpy as np
import torch
from numpy.typing import NDArray

from saam.cases import CaseService
from saam.dsp.fir_fixed import coef_id
from saam.pipeline.agents.model import ECGResNet1D
from saam.pipeline.graph import AgentOutput, CaseState
from saam.registry import ModelNotAnchored, verified_model
from saam.traceability import ArtifactFile, TraceabilityTool, json_file
from saam.traceability.pseudonymization import ECG_LEADS

CLASSES = ("NORM", "MI", "STTC", "CD", "HYP")


def read_tensor(raw: bytes) -> NDArray[np.float32]:
    values = np.load(io.BytesIO(raw), allow_pickle=False)
    if (
        values.shape != (12, 1000)
        or values.dtype != np.dtype("<f4")
        or not np.isfinite(values).all()
    ):
        raise ValueError("Tenseur ECG invalide.")
    return cast(NDArray[np.float32], values)


def features_agent(
    _step: str, _state: CaseState, files: dict[str, tuple[str, bytes]]
) -> AgentOutput:
    raw = files["signal.npy"][1]
    values = read_tensor(raw)
    try:
        _, info = nk.ecg_peaks(values[1].astype(np.float64), sampling_rate=100)
        rr = np.diff(info["ECG_R_Peaks"]) * 10.0
    except (ValueError, IndexError, ZeroDivisionError):
        rr = np.array([])
    rr_mean = float(rr.mean()) if rr.size and np.all(rr > 0) else None
    measures = {
        "heart_rate_bpm": 60_000.0 / rr_mean if rr_mean else None,
        "rr_mean_ms": rr_mean,
        "rr_std_ms": float(rr.std()) if rr_mean else None,
        "reference_lead": "II",
        "amplitude_zscore": {
            lead: float(value)
            for lead, value in zip(ECG_LEADS, np.ptp(values, axis=1), strict=True)
        },
    }
    return AgentOutput(
        files=(
            ArtifactFile("input_tensor.npy", "application/octet-stream", raw),
            json_file("measures.json", measures),
        ),
        metadata={"sampling_hz": 100, "shape": [12, 1000]},
    )


def predict_probabilities(
    weights: bytes, values: NDArray[np.float32]
) -> dict[str, float]:
    try:
        checkpoint = torch.load(
            io.BytesIO(weights), map_location="cpu", weights_only=True
        )
        config = checkpoint["config"]
        if config["fir_coef_id"] != coef_id() or config["class_names"] != list(CLASSES):
            raise ValueError
        model = ECGResNet1D()
        model.load_state_dict(checkpoint["state_dict"])
        model.eval()
        with torch.inference_mode():
            scores = torch.sigmoid(model(torch.from_numpy(values.copy()).unsqueeze(0)))[
                0
            ]
        if not bool(torch.isfinite(scores).all()):
            raise ValueError
    except (
        ValueError,
        TypeError,
        AttributeError,
        KeyError,
        IndexError,
        RuntimeError,
        pickle.UnpicklingError,
        EOFError,
    ):
        raise ModelNotAnchored("modèle non vérifiable") from None
    return {label: float(score) for label, score in zip(CLASSES, scores, strict=True)}


def prediction_agent(
    _step: str,
    state: CaseState,
    files: dict[str, tuple[str, bytes]],
    *,
    cases: CaseService,
    trace: TraceabilityTool,
) -> AgentOutput:
    values = read_tensor(files["input_tensor.npy"][1])
    with cases.connect() as db:
        case = cases.get_case(state["case_id"], db=db)
        model_id = str(case["model_id"]) if case["model_id"] else None
        row, weights = verified_model(db, trace.ledger, model_id)
    scores = predict_probabilities(weights, values)
    labels = sorted(CLASSES, key=scores.__getitem__, reverse=True)
    model = {"name": row["name"], "version": row["version"], "sha256": row["sha256"]}
    prediction = {
        "predicted_class": labels[0],
        "predicted_classes": [label for label in labels if scores[label] >= 0.5],
        "probabilities": scores,
        "confidence": scores[labels[0]],
        "model": model,
        "input_artifact_id": state["artifacts"]["features"],
        "created_at": state["artifact_time"],
    }
    return AgentOutput(
        files=(json_file("prediction.json", prediction),),
        metadata={"model": model},
        model_version=str(row["version"]),
        predicted_class=labels[0],
        confidence=scores[labels[0]],
    )
