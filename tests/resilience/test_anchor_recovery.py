"""FM-01 : reprise d'ancrage et de checkpoint, avec PostgreSQL opt-in."""

from __future__ import annotations

import psycopg
import pytest

from saam.pipeline.graph import TYPES, GraphRunner
from saam.traceability import ArtifactReader, IntegrityError

pytest_plugins = ("tests.pipeline.test_graph",)

pytestmark = pytest.mark.fabric


def test_failed_anchor_is_reanchored_then_pipeline_resumes_without_duplicate(
    pipeline,
) -> None:
    cases, uploads, tools, ledger, case_id = pipeline
    ledger.failures = 4
    job = cases.claim_job("resilience-worker")
    assert job is not None
    runner = GraphRunner(cases, uploads, tools)
    try:
        result = runner.run(job)
    finally:
        runner.close()
    assert result["status"] == "erreur_ancrage"
    case = cases.get_case(case_id)
    assert case["error_message"] == (
        "Ancrage sur la blockchain impossible — résultat non émis."
    )
    step = case["current_step"]
    assert step in TYPES

    with cases.connect() as db:
        artifacts = ArtifactReader.list_for_case(db, case_id)
        failed = [item for item in artifacts if item["type"] == TYPES[step]]
    assert len(failed) == 1 and failed[0]["anchor_status"] == "echec"

    ledger.failures = 0
    artifact_id = str(failed[0]["id"])
    anchored = tools[step].reanchor(artifact_id)
    assert anchored["anchor_status"] == "ancre"

    resumed_runner = GraphRunner(cases, uploads, tools)
    try:
        resumed_runner.reopen_after_reanchor(job.id, case_id, step, artifact_id)
        cases.requeue_case(case_id, expected_status="erreur_ancrage")
        resumed_job = cases.claim_job("resilience-worker-restarted")
        assert resumed_job is not None and resumed_job.id == job.id
        completed = resumed_runner.run(resumed_job)
    finally:
        resumed_runner.close()

    assert completed["status"] == "termine"
    assert len(ledger.records) == 7
    assert len(set(ledger.records)) == 7
    with psycopg.connect(cases.database_url) as db:
        assert db.execute(
            "SELECT anchor_status FROM artifacts WHERE id=%s", (artifact_id,)
        ).fetchone() == ("ancre",)
        assert db.execute(
            "SELECT status FROM cases WHERE id=%s", (case_id,)
        ).fetchone() == ("termine",)


def test_reanchor_refuses_modified_saved_content(pipeline) -> None:
    cases, uploads, tools, ledger, case_id = pipeline
    job = cases.claim_job("resilience-worker")
    assert job is not None
    ledger.failures = 4
    runner = GraphRunner(cases, uploads, tools)
    try:
        assert runner.run(job)["status"] == "erreur_ancrage"
    finally:
        runner.close()

    step = cases.get_case(case_id)["current_step"]
    with cases.connect() as db:
        row = db.execute(
            "SELECT id FROM artifacts WHERE case_id=%s AND type=%s",
            (case_id, TYPES[step]),
        ).fetchone()
    assert row is not None
    artifact_id = str(row["id"])
    tools[step].store.write(artifact_id, "manifest.json", b"modified")
    with pytest.raises(IntegrityError, match="Manifeste non vérifiable"):
        tools[step].reanchor(artifact_id)
