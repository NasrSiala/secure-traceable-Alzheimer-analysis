"""Vérifier les gardes administratives sans PostgreSQL ni Fabric."""

from __future__ import annotations

from contextlib import nullcontext
from uuid import uuid4

import pytest

from saam.cases import InvalidTransition
from saam.identity.auth import AuthError, User
from scripts import reanchor, requeue

ADMIN = User(str(uuid4()), "admin@example.test", "Admin", "admin")
OPERATOR = User(str(uuid4()), "operator@example.test", "Operator", "operator")


class FakeCases:
    database_url = "unused"

    def __init__(self, status: str = "erreur_ancrage") -> None:
        self.status = status
        self.requeued = []

    def get_case(self, _case_id: str) -> dict[str, str]:
        return {"status": self.status, "current_step": "ingestion"}

    def connect(self):
        return nullcontext(object())

    def job_id_for_case(self, _case_id: str) -> str:
        return "job-id"

    def fail_case(self, _case_id: str) -> None:
        raise AssertionError("Aucun nouvel échec attendu.")

    def requeue_case(self, case_id: str, *, expected_status: str) -> str:
        self.requeued.append((case_id, expected_status))
        return "job-id"


def test_reanchor_requires_an_admin() -> None:
    with pytest.raises(AuthError, match="Action non autorisée"):
        reanchor.reanchor_case(
            FakeCases(), OPERATOR, f"CASE-{uuid4()}", object()
        )


def test_reanchor_reuses_the_saved_artifact_and_reopens_checkpoint(monkeypatch) -> None:
    case_id = str(uuid4())
    artifact_id = str(uuid4())
    calls = []

    class Reader:
        @staticmethod
        def list_for_case(_db, identifier):
            assert identifier == case_id
            return [
                {
                    "id": artifact_id,
                    "type": "original",
                    "created_by_agent": "ingestion",
                    "anchor_status": "echec",
                }
            ]

    class Tool:
        def __init__(self, *_args, **_kwargs) -> None:
            pass

        def reanchor(self, identifier):
            calls.append(("reanchor", identifier))
            return {"anchor_status": "ancre"}

    class Runner:
        def reopen_after_reanchor(self, job_id, identifier, step, artifact):
            calls.append(("resume", job_id, identifier, step, artifact))

        def close(self):
            calls.append(("close",))

    class Ledger:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

    monkeypatch.setattr(reanchor, "ArtifactReader", Reader)
    monkeypatch.setattr(reanchor, "TraceabilityTool", Tool)
    cases = FakeCases()

    result = reanchor.reanchor_case(
        cases,
        ADMIN,
        f"CASE-{case_id}",
        object(),
        ledger_factory=lambda agent: Ledger(),
        runner_factory=Runner,
    )
    assert result == artifact_id
    assert calls == [
        ("reanchor", artifact_id),
        ("resume", "job-id", case_id, "ingestion", artifact_id),
        ("close",),
    ]
    assert cases.requeued == [(case_id, "erreur_ancrage")]


def test_requeue_refuses_anchor_failure_and_explains_reanchor_path() -> None:
    with pytest.raises(InvalidTransition, match="scripts/reanchor.py"):
        requeue.requeue_case(FakeCases(), ADMIN, f"CASE-{uuid4()}")


def test_requeue_refuses_non_admin_before_touching_case() -> None:
    cases = FakeCases(status="erreur")
    with pytest.raises(AuthError, match="Action non autorisée"):
        requeue.requeue_case(cases, OPERATOR, f"CASE-{uuid4()}")
    assert cases.requeued == []


def test_requeue_returns_the_existing_job_id_for_failed_cases() -> None:
    case_id = str(uuid4())
    cases = FakeCases(status="erreur")
    assert requeue.requeue_case(cases, ADMIN, f"CASE-{case_id}") == "job-id"
    assert cases.requeued == [(case_id, "erreur")]
