"""FM-05 : reprendre un worker interrompu sans dupliquer les ancrages."""

from __future__ import annotations

import pytest

from saam.pipeline.graph import STAGES, GraphRunner, WorkerInterrupted, fake_agent

pytest_plugins = ("tests.pipeline.test_graph",)

pytestmark = pytest.mark.fabric


def test_interrupted_worker_resumes_checkpoint_without_duplicate_anchors(
    pipeline,
) -> None:
    cases, uploads, tools, ledger, case_id = pipeline
    interrupted = False
    calls = []

    def agent(step, state, files):
        nonlocal interrupted
        calls.append(step)
        if step == "features" and not interrupted:
            interrupted = True
            raise WorkerInterrupted("Worker interrompu pendant le job.")
        return fake_agent(step, state, files)

    job = cases.claim_job("resilience-worker")
    assert job is not None
    runner = GraphRunner(
        cases, uploads, tools, agents={step: agent for step in STAGES}
    )
    try:
        with pytest.raises(WorkerInterrupted):
            runner.run(job)
    finally:
        runner.close()

    initial_records = set(ledger.records)
    assert len(initial_records) == 2
    assert cases.get_case(case_id)["status"] == "en_cours"
    with cases.connect() as db:
        db.execute(
            "UPDATE jobs SET heartbeat_at=now()-interval '6 minutes' WHERE id=%s",
            (job.id,),
        )
    assert cases.recover_jobs() == 1
    resumed_job = cases.claim_job("resilience-worker-restarted")
    assert resumed_job is not None
    assert resumed_job.id == job.id and resumed_job.attempts == 2

    resumed_runner = GraphRunner(
        cases, uploads, tools, agents={step: agent for step in STAGES}
    )
    try:
        result = resumed_runner.run(resumed_job)
    finally:
        resumed_runner.close()

    assert result["status"] == "termine"
    assert initial_records <= set(ledger.records)
    assert len(ledger.records) == 7
    assert len(set(ledger.records)) == 7
    assert calls.count("ingestion") == calls.count("preparation") == 1
    assert cases.get_case(case_id)["status"] == "termine"
