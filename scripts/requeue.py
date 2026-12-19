"""Remettre en file un cas en erreur après correction de sa cause."""

from __future__ import annotations

import argparse
import getpass
import os
import sys
from pathlib import Path
from uuid import UUID

import psycopg

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from saam.cases import CaseNotFound, CaseService, InvalidTransition  # noqa: E402
from saam.identity.auth import AuthError, IdentityService, User  # noqa: E402


def requeue_case(cases: CaseService, actor: User, case_ref: str) -> str:
    if actor.role != "admin":
        raise AuthError(403, "FORBIDDEN", "Action non autorisée.")
    try:
        case_id = str(UUID(case_ref.removeprefix("CASE-")))
    except ValueError:
        raise CaseNotFound("Cas introuvable.") from None
    case = cases.get_case(case_id)
    if case["status"] == "erreur_ancrage":
        raise InvalidTransition(
            "Cas en erreur d'ancrage : utiliser scripts/reanchor.py."
        )
    return cases.requeue_case(case_id, expected_status="erreur")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", required=True)
    parser.add_argument("--admin-email", default=os.environ.get("SEED_ADMIN_EMAIL"))
    args = parser.parse_args(argv)
    if not args.admin_email:
        parser.error("L'adresse de l'administrateur est requise.")
    try:
        identity = IdentityService.from_environment()
        password = os.environ.get("REQUEUE_ADMIN_PASSWORD") or getpass.getpass(
            "Mot de passe admin : "
        )
        session = identity.login(args.admin_email, password, "127.0.0.1")
        identity.logout(session.refresh_token)
        job_id = requeue_case(
            CaseService(os.environ.get("DATABASE_URL_WORKER", "")),
            session.user,
            args.case,
        )
    except AuthError as error:
        print(error.message, file=sys.stderr)
        return 1
    except (CaseNotFound, InvalidTransition, ValueError) as error:
        print(str(error), file=sys.stderr)
        return 1
    except psycopg.OperationalError:
        print("Base de données injoignable.", file=sys.stderr)
        return 2
    except (EOFError, KeyboardInterrupt, OSError, psycopg.Error):
        print("Remise en file interrompue. Vérifier PostgreSQL.", file=sys.stderr)
        return 1
    print(f"Job {job_id} remis en file.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
