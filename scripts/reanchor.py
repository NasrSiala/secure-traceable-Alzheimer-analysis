"""Reprendre l'ancrage échoué d'un cas puis remettre son pipeline en file."""

from __future__ import annotations

import argparse
import getpass
import os
import sys
from collections.abc import Callable
from contextlib import AbstractContextManager
from pathlib import Path
from uuid import UUID

import psycopg

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from saam.cases import CaseNotFound, CaseService, InvalidTransition  # noqa: E402
from saam.identity.auth import AuthError, IdentityService, User  # noqa: E402
from saam.ledger import Ledger, LedgerClient, LedgerError  # noqa: E402
from saam.pipeline.graph import STAGES, TYPES, GraphRunner  # noqa: E402
from saam.storage import ArtifactStore  # noqa: E402
from saam.traceability import AnchoringError, ArtifactReader, IntegrityError  # noqa: E402
from saam.traceability.tool import TraceabilityTool  # noqa: E402


def reanchor_case(
    cases: CaseService,
    actor: User,
    case_ref: str,
    store: ArtifactStore,
    *,
    ledger_factory: Callable[
        [str], AbstractContextManager[Ledger]
    ] = LedgerClient.from_environment,
    runner_factory: Callable[[], GraphRunner] = GraphRunner.from_environment,
) -> str:
    if actor.role != "admin":
        raise AuthError(403, "FORBIDDEN", "Action non autorisée.")
    try:
        case_id = str(UUID(case_ref.removeprefix("CASE-")))
    except ValueError:
        raise CaseNotFound("Cas introuvable.") from None
    case = cases.get_case(case_id)
    if case["status"] != "erreur_ancrage":
        raise InvalidTransition("Le cas n'est pas en erreur d'ancrage.")
    step = case.get("current_step")
    if step not in STAGES:
        raise ValueError("Étape d'ancrage absente ou invalide.")

    with cases.connect() as db:
        artifacts = ArtifactReader.list_for_case(db, case_id)
    failed = [artifact for artifact in artifacts if artifact["type"] == TYPES[step]]
    if len(failed) != 1 or failed[0]["anchor_status"] not in {"echec", "ancre"}:
        raise ValueError("Aucun artefact reprenable pour l'étape en échec.")
    target = failed[0]
    artifact_id = str(target["id"])
    agent = str(target["created_by_agent"])
    with ledger_factory(agent) as ledger:
        tool = TraceabilityTool(
            cases.database_url,
            store,
            ledger,
            on_failure=cases.fail_case,
        )
        anchored = tool.reanchor(artifact_id)
    if anchored["anchor_status"] != "ancre":
        raise AnchoringError("L'artefact n'a pas été ancré.")

    job_id = cases.job_id_for_case(case_id)
    runner = runner_factory()
    try:
        runner.reopen_after_reanchor(job_id, case_id, step, artifact_id)
    finally:
        runner.close()
    cases.requeue_case(case_id, expected_status="erreur_ancrage")
    return artifact_id


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", required=True)
    parser.add_argument("--admin-email", default=os.environ.get("SEED_ADMIN_EMAIL"))
    args = parser.parse_args(argv)
    if not args.admin_email:
        parser.error("L'adresse de l'administrateur est requise.")
    try:
        identity = IdentityService.from_environment()
        password = os.environ.get("REANCHOR_ADMIN_PASSWORD") or getpass.getpass(
            "Mot de passe admin : "
        )
        session = identity.login(args.admin_email, password, "127.0.0.1")
        identity.logout(session.refresh_token)
        artifact_id = reanchor_case(
            CaseService(os.environ.get("DATABASE_URL_WORKER", "")),
            session.user,
            args.case,
            ArtifactStore.from_environment(),
        )
    except AuthError as error:
        print(error.message, file=sys.stderr)
        return 1
    except (
        AnchoringError,
        CaseNotFound,
        IntegrityError,
        InvalidTransition,
        LedgerError,
        ValueError,
    ) as error:
        print(str(error), file=sys.stderr)
        return 1
    except psycopg.OperationalError:
        print("Base de données injoignable.", file=sys.stderr)
        return 2
    except (EOFError, KeyboardInterrupt, OSError, psycopg.Error):
        print(
            "Reprise interrompue. Vérifier PostgreSQL, Fabric et le stockage.",
            file=sys.stderr,
        )
        return 1
    print(f"Artefact {artifact_id} réancré ; le cas a été remis en file.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
