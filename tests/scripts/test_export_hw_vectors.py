"""Export T3.22 sur PostgreSQL et stockage AES-GCM avec historique Fabric simulé."""

import io
import json
from dataclasses import replace
from datetime import timedelta
from uuid import uuid4

import httpx
import numpy as np
import psycopg
import pytest

from saam.cases import CaseNotFound, CaseService
from saam.identity.auth import AuthError, User
from saam.ledger import LedgerClient, LedgerUnavailable
from saam.storage import ArtifactStore
from saam.traceability import ArtifactFile
from saam.traceability.tool import AGENTS
from scripts import export_hw_vectors
from scripts.export_hw_vectors import FIR_FILES, export_case
from tests.api.conftest import PASSWORD
from tests.api.conftest import auth_service as auth_service
from tests.pipeline.test_traceability import setup as setup

pytestmark = pytest.mark.fabric


@pytest.fixture
def anchored_case(setup, postgres, migrated_database):
    tool, ledger, store, original, worker_url, _, _ = setup
    fir_files = []
    for filename, length in zip(FIR_FILES, (5000, 1011), strict=True):
        with io.BytesIO() as stream:
            np.save(stream, np.zeros((12, length), dtype="<i2"), allow_pickle=False)
            fir_files.append(
                ArtifactFile(filename, "application/octet-stream", stream.getvalue())
            )
    artifacts = [original]
    for kind, agent in AGENTS.items():
        if kind == "original":
            continue
        artifacts.append(
            replace(
                original,
                id=str(uuid4()),
                type=kind,
                agent=agent,
                parent_id=artifacts[-1].id,
                created_at=original.created_at + timedelta(seconds=len(artifacts)),
                files=tuple(fir_files) if kind == "processed" else (),
                metadata={"fir_coef_id": "1234abcd"} if kind == "processed" else {},
            )
        )
    for artifact in artifacts:
        tool.record(artifact)
    with psycopg.connect(worker_url) as db:
        db.execute(
            """UPDATE cases SET status='termine', decision='revision_requise', completed_at=now()
               WHERE id=%s""",
            (original.case_id,),
        )
    cases = CaseService(postgres.dsn(migrated_database, "app_api"))
    admin = User(str(uuid4()), "export@demo.test", "Admin synthétique", "admin")
    return cases, admin, store, ledger, artifacts


def test_exports_only_original_manifest_bytes_and_fir_arrays(anchored_case, tmp_path):
    cases, admin, store, ledger, artifacts = anchored_case
    case_ref = f"CASE-{artifacts[0].case_id}"
    root = tmp_path / "exports"
    target = export_case(cases, admin, store, ledger, case_ref, root)

    assert target == root / case_ref
    expected = {
        f"{artifact.type}.manifest.json": store.read(artifact.id, "manifest.json")
        for artifact in artifacts
    } | {file.name: file.data for file in artifacts[1].files}
    assert {path.name: path.read_bytes() for path in target.iterdir()} == expected
    assert list(root.iterdir()) == [target]
    with pytest.raises(ValueError, match="déjà exportés"):
        export_case(cases, admin, store, ledger, case_ref, root)
    assert {path.name: path.read_bytes() for path in target.iterdir()} == expected


def test_refuses_operator_unknown_case_and_unfinished_case(anchored_case, tmp_path):
    cases, admin, store, ledger, artifacts = anchored_case
    case_id = artifacts[0].case_id
    root = tmp_path / "exports"
    with pytest.raises(AuthError, match="Action non autorisée"):
        export_case(
            cases, replace(admin, role="operator"), store, ledger, case_id, root
        )
    with pytest.raises(CaseNotFound, match="Cas introuvable"):
        export_case(cases, admin, store, ledger, str(uuid4()), root)
    with psycopg.connect(cases.database_url) as db:
        operator = db.execute("SELECT id FROM users WHERE role='operator'").fetchone()[
            0
        ]
        unfinished = db.execute(
            """INSERT INTO cases (created_by,ecg_format,original_sampling_hz,has_report)
               VALUES (%s,'csv',100,false) RETURNING id""",
            (operator,),
        ).fetchone()[0]
    with pytest.raises(ValueError, match="doit être terminé"):
        export_case(cases, admin, store, ledger, str(unfinished), root)
    assert not root.exists()


def test_cli_authenticates_admin_and_reads_fabric_history(
    anchored_case, auth_service, tmp_path, monkeypatch, capsys
):
    _, _, store, memory, artifacts = anchored_case
    case_ref = f"CASE-{artifacts[0].case_id}"
    monkeypatch.setenv("DATABASE_URL_API", auth_service.database_url)
    monkeypatch.setenv("JWT_SECRET", auth_service.jwt_secret)
    monkeypatch.setattr(export_hw_vectors.getpass, "getpass", lambda _: PASSWORD)
    monkeypatch.setattr(export_hw_vectors, "EXPORT_ROOT", tmp_path / "exports")
    monkeypatch.setattr(ArtifactStore, "from_environment", lambda: store)
    token = "synthetic-verifier-token"

    def history(request):
        assert request.method == "GET"
        assert request.url.path == f"/ledger/cases/{case_ref}"
        assert request.headers["X-Agent-Token"] == token
        return httpx.Response(200, json=memory.get_case_history(case_ref))

    def ledger_from_environment(identity):
        assert identity == "verifier"
        return LedgerClient(
            "http://test-gateway", token, transport=httpx.MockTransport(history)
        )

    monkeypatch.setattr(LedgerClient, "from_environment", ledger_from_environment)
    args = ["--case", case_ref, "--admin-email"]
    assert export_hw_vectors.main([*args, "operator@demo.test"]) == 1
    assert not (tmp_path / "exports").exists()
    assert capsys.readouterr().err == "Action non autorisée.\n"
    assert export_hw_vectors.main([*args, "admin@demo.test"]) == 0
    assert len(list((tmp_path / "exports" / case_ref).iterdir())) == 9
    assert case_ref in capsys.readouterr().out


@pytest.mark.parametrize(
    "failure, error, message",
    [
        ("absent", ValueError, "Sept artefacts ancrés"),
        ("wrong_parent", ValueError, "Historique Fabric incohérent"),
        ("modified_manifest", ValueError, "Manifeste non vérifiable"),
        ("modified_fir", ValueError, "Fichier FIR non vérifiable"),
        ("offline", LedgerUnavailable, "Registre indisponible"),
    ],
)
def test_refuses_to_publish_unverified_exports(
    anchored_case, tmp_path, monkeypatch, failure, error, message
):
    cases, admin, store, ledger, artifacts = anchored_case
    original, processed, *_, last = artifacts
    root = tmp_path / "exports"
    if failure == "absent":
        del ledger.records[last.id]
    elif failure == "wrong_parent":
        ledger.records[last.id]["parentArtifactId"] = original.id
    elif failure == "modified_manifest":
        data = json.loads(store.read(last.id, "manifest.json"))
        data["metadata"] = {"simulation": True}
        store.write(last.id, "manifest.json", json.dumps(data).encode())
    elif failure == "modified_fir":
        data = store.read(processed.id, FIR_FILES[1])
        store.write(processed.id, FIR_FILES[1], data[:-1] + b"\x01")
    else:

        def offline(_case_ref):
            raise LedgerUnavailable()

        monkeypatch.setattr(ledger, "get_case_history", offline)
    with pytest.raises(error, match=message):
        export_case(cases, admin, store, ledger, original.case_id, root)
    assert not root.exists()
