"""Enregistrement et lecture des poids confirmés en chaîne."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import psycopg
from psycopg.types.json import Jsonb

from saam.hashing import file_hash
from saam.ledger import DuplicateRecord, Ledger, LedgerError, RecordNotFound
from saam.registry.management import ModelNotAnchored, activate_model


def verified_model(
    db: psycopg.Connection[dict[str, Any]], ledger: Ledger, model_id: str | None
) -> tuple[dict[str, Any], bytes]:
    row = db.execute("SELECT * FROM models WHERE id=%s", (model_id,)).fetchone()
    if row is None or row["registered_tx_id"] is None:
        raise ModelNotAnchored("modèle non vérifiable")
    try:
        payload = Path(row["file_path"]).read_bytes()
        record = ledger.get_model(row["name"], row["version"])
    except (OSError, LedgerError):
        raise ModelNotAnchored("modèle non vérifiable") from None
    if (
        record.get("docType") != "model"
        or record.get("name") != row["name"]
        or record.get("version") != row["version"]
        or record.get("sha256") != row["sha256"]
        or record.get("txId") != row["registered_tx_id"]
        or file_hash(payload) != row["sha256"]
    ):
        raise ModelNotAnchored("modèle non vérifiable")
    return row, payload


def register_evaluated_model(
    db: psycopg.Connection[dict[str, Any]],
    ledger: Ledger,
    *,
    card: dict[str, Any],
    weights: Path,
    file_path: str,
    check: bool = False,
) -> str:
    """Ancre une version et active sa ligne, ou vérifie une version déjà active."""
    name, version = card["model"], card["version"]
    if (
        not re.fullmatch(r"[a-z0-9_-]{1,60}", name)
        or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version)
        or not 1 <= len(file_path) <= 300
    ):
        raise ValueError("Référence de version invalide.")
    digest = file_hash(weights.read_bytes())
    if card.get("weights_sha256") != digest or not card.get("target_met"):
        raise ValueError("Poids non conformes à la fiche d'évaluation.")
    db.execute("SELECT pg_advisory_xact_lock(hashtextextended('registry:models', 0))")
    existing = db.execute(
        """SELECT sha256, registered_tx_id, is_active, file_path FROM models
           WHERE name=%s AND version=%s""",
        (name, version),
    ).fetchone()
    if existing and (
        existing["sha256"] != digest or existing["file_path"] != file_path
    ):
        raise ValueError("Version locale déjà associée à d'autres poids.")
    if check and (existing is None or not existing["is_active"]):
        raise ModelNotAnchored("Le modèle n'est pas actif.")
    try:
        record = ledger.get_model(name, version)
    except RecordNotFound:
        if check:
            raise
        try:
            ledger.register_model(
                {
                    "name": name,
                    "version": version,
                    "sha256": digest,
                    "framework": "PyTorch",
                }
            )
        except DuplicateRecord:
            pass  # En cas de concurrence, la lecture confirme la version réelle.
        record = ledger.get_model(name, version)
    tx_id = record.get("txId")
    if (
        record.get("docType") != "model"
        or record.get("name") != name
        or record.get("version") != version
        or record.get("sha256") != digest
        or not isinstance(tx_id, str)
        or not re.fullmatch(r"[0-9a-f]{64}", tx_id)
    ):
        raise ModelNotAnchored(
            "Enregistrement ou reçu Fabric du modèle non vérifiable."
        )
    if check:
        assert existing is not None
        if existing["registered_tx_id"] != tx_id:
            raise ModelNotAnchored("Reçu de la version active incohérent.")
        return tx_id

    db.execute(
        """INSERT INTO models
                (name, version, framework, sha256, file_path, metrics,
                 registered_tx_id, registered_at)
           VALUES (%s, %s, 'PyTorch', %s, %s, %s, %s, %s)
           ON CONFLICT (name, version) DO UPDATE SET
                registered_tx_id=EXCLUDED.registered_tx_id,
                registered_at=EXCLUDED.registered_at""",
        (
            name,
            version,
            digest,
            file_path,
            Jsonb(card["metrics"]),
            tx_id,
            record["registeredAt"],
        ),
    )
    activate_model(db, ledger, name, version)
    return tx_id
