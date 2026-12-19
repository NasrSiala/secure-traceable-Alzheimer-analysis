"""Co-vérification d'un export local avec le modèle PS, sans carte ni Fabric."""

from __future__ import annotations

import json
import sys
from contextlib import contextmanager
from pathlib import Path
from typing import Any
from uuid import uuid4

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[2]
HOST = ROOT / "hw" / "host"
sys.path.insert(0, str(HOST))

from ps_model import PsModel  # noqa: E402
from zybo_client import BoardUnreachable, ZyboClient  # noqa: E402

from hw.host import coverify, demo_step  # noqa: E402
from saam.dsp.fir_fixed import coef_id, filter_decimate  # noqa: E402
from saam.hashing import canonical_manifest, file_hash  # noqa: E402
from saam.ledger import LedgerUnavailable  # noqa: E402
from saam.verification.service import ARTIFACT_TYPES  # noqa: E402


class MemoryLedger:
    def __init__(self, records: list[dict[str, Any]]) -> None:
        self.records = records

    def get_case_history(self, case_ref: str) -> list[dict[str, Any]]:
        return self.records


class LedgerContext:
    def __init__(self, ledger: MemoryLedger) -> None:
        self.ledger = ledger

    def __enter__(self) -> MemoryLedger:
        return self.ledger

    def __exit__(self, *_: object) -> None:
        return None


def _npy_bytes(array: np.ndarray) -> bytes:
    import io

    stream = io.BytesIO()
    np.save(stream, array, allow_pickle=False)
    return stream.getvalue()


@pytest.fixture
def exported_case(tmp_path: Path):
    case_id = str(uuid4())
    case_ref = f"CASE-{case_id}"
    target = tmp_path / case_ref
    target.mkdir()
    source = np.zeros((12, 5000), dtype="<i2")
    source[:, 0] = np.arange(12, dtype="<i2")
    padded = np.concatenate((source, np.zeros((12, 55), dtype="<i2")), axis=1)
    expected = np.stack([filter_decimate(row.tolist()) for row in padded]).astype(
        "<i2"
    )
    vectors = {
        "fir_input.npy": _npy_bytes(source),
        "fir_stage.npy": _npy_bytes(expected),
    }

    manifests: dict[str, bytes] = {}
    values: dict[str, dict[str, Any]] = {}
    records = []
    parent = None
    for kind in ARTIFACT_TYPES:
        files = []
        if kind == "processed":
            files = [
                {
                    "name": name,
                    "media_type": "application/octet-stream",
                    "size": len(data),
                    "sha256": file_hash(data),
                }
                for name, data in vectors.items()
            ]
        manifest = {
            "artifact_id": str(uuid4()),
            "case_id": case_id,
            "type": kind,
            "parent_artifact_id": parent,
            "created_at": "2026-11-26T12:00:00Z",
            "software_version": "0.1.0",
            "model_version": None,
            "metadata": {"fir_coef_id": coef_id()} if kind == "processed" else {},
            "files": files,
        }
        encoded = canonical_manifest(manifest)
        path = target / f"{kind}.manifest.json"
        path.write_bytes(encoded)
        manifests[kind] = encoded
        values[kind] = manifest
        records.append(
            {
                "artifactId": manifest["artifact_id"],
                "caseId": case_ref,
                "artifactType": kind,
                "parentArtifactId": parent,
                "offchainRef": f"artifact://{manifest['artifact_id']}",
                "sha256": file_hash(encoded),
            }
        )
        parent = manifest["artifact_id"]
    for name, data in vectors.items():
        (target / name).write_bytes(data)
    case = coverify.load_case_vectors(case_ref, tmp_path)
    return case_ref, case, MemoryLedger(records), target, values


def test_ps_model_and_board_target_match_exported_hashes_and_fir(exported_case) -> None:
    _, case, ledger, _, _ = exported_case
    result = coverify.run_coverify(case, ledger, ZyboClient(PsModel().exchange))
    assert result["identical"]
    assert result["identical_count"] == 19
    assert result["check_count"] == 19


def test_board_unreachable_exits_two_without_an_identical_verdict(
    exported_case, monkeypatch, capsys, tmp_path
) -> None:
    case_ref, case, ledger, _, _ = exported_case

    class Factory:
        @staticmethod
        def from_environment(agent: str) -> LedgerContext:
            assert agent == "verifier"
            return LedgerContext(ledger)

    @contextmanager
    def absent_board(_port: str | None):
        raise BoardUnreachable(coverify.UNREACHABLE)
        yield  # pragma: no cover

    reports = []
    monkeypatch.setattr(coverify, "LedgerClient", Factory)
    monkeypatch.setattr(coverify, "load_case_vectors", lambda *_: case)
    monkeypatch.setattr(coverify, "board_client", absent_board)
    monkeypatch.setattr(coverify, "write_report", lambda result, *_: reports.append(result))

    exit_code = coverify.main(
        ["--case", case_ref, "--target", "board", "--report-dir", str(tmp_path)]
    )
    output = capsys.readouterr()
    assert exit_code == 2
    assert coverify.UNREACHABLE in output.err
    assert "IDENTIQUE" not in output.out + output.err
    assert reports[0]["verdict"] is None


def test_demo_step_uses_app_flow_success_copy_with_ps_model(
    exported_case, monkeypatch, capsys
) -> None:
    case_ref, case, ledger, _, _ = exported_case
    model = PsModel()

    class Factory:
        @staticmethod
        def from_environment(agent: str) -> LedgerContext:
            assert agent == "verifier"
            return LedgerContext(ledger)

    @contextmanager
    def model_board(_port: str | None):
        yield ZyboClient(model.exchange)

    monkeypatch.setattr(demo_step, "LedgerClient", Factory)
    monkeypatch.setattr(demo_step, "load_case_vectors", lambda *_: case)
    monkeypatch.setattr(demo_step, "board_client", model_board)

    exit_code = demo_step.main(
        [
            "--case",
            case_ref,
            "--artifact",
            "prediction",
            "--lead",
            "II",
        ]
    )
    output = capsys.readouterr()
    assert exit_code == 0
    assert (
        "IDENTIQUE — la carte Zybo a recalculé exactement la même valeur."
        in output.out
    )


def test_demo_step_missing_board_exits_two_without_identical_verdict(
    exported_case, monkeypatch, capsys
) -> None:
    case_ref, case, ledger, _, _ = exported_case

    class Factory:
        @staticmethod
        def from_environment(agent: str) -> LedgerContext:
            assert agent == "verifier"
            return LedgerContext(ledger)

    @contextmanager
    def absent_board(_port: str | None):
        raise BoardUnreachable(demo_step.UNREACHABLE)
        yield  # pragma: no cover

    monkeypatch.setattr(demo_step, "LedgerClient", Factory)
    monkeypatch.setattr(demo_step, "load_case_vectors", lambda *_: case)
    monkeypatch.setattr(demo_step, "board_client", absent_board)

    exit_code = demo_step.main(
        [
            "--case",
            case_ref,
            "--artifact",
            "prediction",
            "--lead",
            "II",
        ]
    )
    output = capsys.readouterr()
    assert exit_code == 2
    assert demo_step.UNREACHABLE in output.err
    assert "IDENTIQUE" not in output.out + output.err


def test_demo_step_missing_lead_uses_the_app_flow_message(exported_case) -> None:
    _, case, ledger, _, _ = exported_case
    with pytest.raises(ValueError) as error:
        demo_step.run_demo_step(
            case, ledger, ZyboClient(PsModel().exchange), "prediction", "V7"
        )
    assert str(error.value) == (
        "Dérivation inconnue (attendu : I, II, III, aVR, aVL, aVF, V1–V6)."
    )


def test_ledger_failure_does_not_issue_a_sha_verdict(exported_case) -> None:
    _, case, _, _, _ = exported_case

    class OfflineLedger:
        def get_case_history(self, _case_ref: str) -> list[dict[str, Any]]:
            raise LedgerUnavailable()

    client = ZyboClient(PsModel().exchange)
    with pytest.raises(LedgerUnavailable):
        coverify.run_coverify(case, OfflineLedger(), client)
    assert json.loads(case.manifests["prediction"])["type"] == "prediction"


def test_missing_export_uses_the_app_flow_message(tmp_path: Path) -> None:
    case_ref = f"CASE-{uuid4()}"
    with pytest.raises(FileNotFoundError) as error:
        coverify.load_case_vectors(case_ref, tmp_path)
    assert str(error.value) == (
        f"Vecteurs introuvables pour {case_ref} — lancez export_hw_vectors.py."
    )
