"""Exporter les vecteurs d'un cas pour la co-vérification hors ligne."""

from __future__ import annotations

import argparse
import getpass
import json
import os
import re
import sys
import tempfile
from pathlib import Path
from uuid import UUID

import psycopg

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from saam.cases import CaseNotFound, CaseService  # noqa: E402
from saam.hashing import canonical_manifest, file_hash  # noqa: E402
from saam.identity.auth import AuthError, IdentityService, User  # noqa: E402
from saam.ledger import Ledger, LedgerClient, LedgerError  # noqa: E402
from saam.storage import ArtifactStore, DecryptionError  # noqa: E402
from saam.verification.service import ARTIFACT_TYPES  # noqa: E402

EXPORT_ROOT = ROOT / "hw" / "vectors" / "cases"
FIR_FILES = ("fir_input.npy", "fir_stage.npy")


def _read_bundle(
    case_id: str, store: ArtifactStore, ledger: Ledger
) -> dict[str, bytes]:
    case_ref = f"CASE-{case_id}"
    records = ledger.get_case_history(case_ref)
    if [record.get("artifactType") for record in records] != list(ARTIFACT_TYPES):
        raise ValueError("Sept artefacts ancrés sont requis pour l'export.")
    bundle: dict[str, bytes] = {}
    artifact_ids: set[str] = set()
    parent = None
    for kind, record in zip(ARTIFACT_TYPES, records, strict=True):
        artifact_id = record.get("artifactId")
        if (
            not isinstance(artifact_id, str)
            or artifact_id in artifact_ids
            or record.get("caseId") != case_ref
            or record.get("parentArtifactId") != parent
            or record.get("offchainRef") != f"artifact://{artifact_id}"
        ):
            raise ValueError("Historique Fabric incohérent pour ce cas.")
        encoded = store.read(artifact_id, "manifest.json")
        manifest = json.loads(encoded)
        if (
            canonical_manifest(manifest) != encoded
            or file_hash(encoded) != record.get("sha256")
            or manifest["artifact_id"] != artifact_id
            or manifest["case_id"] != case_id
            or manifest["type"] != kind
            or manifest["parent_artifact_id"] != parent
        ):
            raise ValueError(f"Manifeste non vérifiable pour l'artefact {kind}.")
        bundle[f"{kind}.manifest.json"] = encoded
        if kind == "processed":
            coef_id = manifest["metadata"].get("fir_coef_id")
            if not isinstance(coef_id, str) or not re.fullmatch(
                r"[0-9a-f]{8}", coef_id
            ):
                raise ValueError("Identifiant des coefficients FIR absent ou invalide.")
            descriptors = {entry["name"]: entry for entry in manifest["files"]}
            for filename in FIR_FILES:
                if filename not in descriptors:
                    raise ValueError(f"Fichier absent du manifeste : {filename}.")
                data = store.read(artifact_id, filename)
                descriptor = descriptors[filename]
                if (
                    len(data) != descriptor["size"]
                    or file_hash(data) != descriptor["sha256"]
                ):
                    raise ValueError(f"Fichier FIR non vérifiable : {filename}.")
                bundle[filename] = data
        artifact_ids.add(artifact_id)
        parent = artifact_id
    return bundle


def export_case(
    cases: CaseService,
    actor: User,
    store: ArtifactStore,
    ledger: Ledger,
    case: str,
    output_root: Path = EXPORT_ROOT,
) -> Path:
    if actor.role != "admin":
        raise AuthError(403, "FORBIDDEN", "Action non autorisée.")
    try:
        case_id = str(UUID(case.removeprefix("CASE-")))
    except ValueError:
        raise CaseNotFound("Cas introuvable.") from None
    if cases.get_case(case_id)["status"] != "termine":
        raise ValueError("Le cas doit être terminé avant l'export.")

    target = output_root / f"CASE-{case_id}"
    if target.exists() or target.is_symlink():
        raise ValueError("Des vecteurs sont déjà exportés pour ce cas.")
    bundle = _read_bundle(case_id, store, ledger)

    output_root.mkdir(mode=0o700, parents=True, exist_ok=True)
    # Le répertoire temporaire privé contient le lot avant sa publication.
    # Le dernier renommage ne remplace pas un autre export non vide.
    with tempfile.TemporaryDirectory(prefix=".export-", dir=output_root) as temporary:
        staging = Path(temporary) / "vectors"
        staging.mkdir(mode=0o700)
        for filename, data in bundle.items():
            with (staging / filename).open("xb") as stream:
                stream.write(data)
        if target.exists() or target.is_symlink():
            raise ValueError("Des vecteurs sont déjà exportés pour ce cas.")
        staging.rename(target)
    return target


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", required=True)
    parser.add_argument("--admin-email", default=os.environ.get("SEED_ADMIN_EMAIL"))
    args = parser.parse_args(argv)
    if not args.admin_email:
        parser.error("L'adresse de l'administrateur est requise.")

    try:
        identity = IdentityService.from_environment()
        password = getpass.getpass("Mot de passe admin : ")
        session = identity.login(args.admin_email, password, "127.0.0.1")
        identity.logout(session.refresh_token)
        actor = session.user
        if actor.role != "admin":
            raise AuthError(403, "FORBIDDEN", "Action non autorisée.")
        with LedgerClient.from_environment("verifier") as ledger:
            output = export_case(
                CaseService(identity.database_url),
                actor,
                ArtifactStore.from_environment(),
                ledger,
                args.case,
                EXPORT_ROOT,
            )
    except AuthError as error:
        print(error.message, file=sys.stderr)
        return 1
    except (CaseNotFound, LedgerError, DecryptionError) as error:
        print(str(error), file=sys.stderr)
        return 1
    except json.JSONDecodeError:
        print("Manifeste illisible.", file=sys.stderr)
        return 1
    except ValueError as error:
        print(str(error), file=sys.stderr)
        return 1
    except (EOFError, KeyboardInterrupt, OSError, psycopg.Error):
        print("Export interrompu. Vérifier PostgreSQL et le stockage.", file=sys.stderr)
        return 1
    print(f"Sept manifestes et deux vecteurs FIR exportés vers {output}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
