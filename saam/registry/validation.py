"""Lecture de la version des seuils retenue lors de la création du cas."""

from typing import Any

import psycopg


def validation_config(
    db: psycopg.Connection[dict[str, Any]], config_id: str | None
) -> dict[str, Any]:
    row = db.execute(
        """SELECT version, conf_high, quality_min, lexicon_version
           FROM validation_configs WHERE id=%s""",
        (config_id,),
    ).fetchone()
    if row is None:
        raise ValueError("Configuration de validation indisponible.")
    return row
