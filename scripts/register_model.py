"""Enregistre ou vérifie sur Fabric le modèle qualifié sur le fold 10."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from saam.dsp.fir_fixed import coef_id  # noqa: E402
from saam.ledger import LedgerClient, LedgerError  # noqa: E402
from saam.registry.models import register_evaluated_model  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    model_dir = ROOT / "ml" / "artifacts" / coef_id()
    parser.add_argument(
        "--weights", type=Path, default=model_dir / "ecg-cnn1d-1.0.0.pt"
    )
    parser.add_argument(
        "--model-card", type=Path, default=model_dir / "model_card.json"
    )
    parser.add_argument("--file-path", help="Chemin des poids dans le worker.")
    parser.add_argument("--check", action="store_true", help="Vérifie sans écrire.")
    args = parser.parse_args()
    try:
        card = json.loads(args.model_card.read_text(encoding="utf-8"))
        if card.get("fold") != 10 or card.get("fir_coef_id") != coef_id():
            raise ValueError("Fiche d'évaluation incompatible avec le FIR.")
        weights = args.weights.resolve()
        default_path = (
            weights.relative_to(ROOT) if weights.is_relative_to(ROOT) else weights
        )
        with (
            psycopg.connect(
                os.environ["DATABASE_URL_WORKER"], row_factory=dict_row
            ) as db,
            LedgerClient.from_environment("model-admin") as ledger,
        ):
            tx_id = register_evaluated_model(
                db,
                ledger,
                card=card,
                weights=weights,
                file_path=args.file_path or default_path.as_posix(),
                check=args.check,
            )
    except (OSError, KeyError, TypeError, ValueError, LedgerError, psycopg.Error):
        print(
            "Modèle non vérifiable. Contrôlez les poids, le registre et la passerelle.",
            file=sys.stderr,
        )
        return 2
    print(
        json.dumps({"model": card["model"], "version": card["version"], "tx_id": tx_id})
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
