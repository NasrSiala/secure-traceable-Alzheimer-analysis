import io

import numpy as np
import psycopg
import pytest
import torch
from psycopg.rows import dict_row

from saam.dsp.fir_fixed import coef_id
from saam.hashing import file_hash
from saam.ledger import RecordNotFound
from saam.pipeline.agents.model import ECGResNet1D
from saam.pipeline.agents.prediction import CLASSES, predict_probabilities
from saam.registry.management import ModelNotAnchored
from saam.registry.models import register_evaluated_model, verified_model


class ModelLedger:
    def __init__(self):
        self.models = {}
        self.writes = 0

    def register_model(self, payload):
        self.writes += 1
        self.models[payload["name"], payload["version"]] = {
            **payload,
            "docType": "model",
            "registeredAt": "2026-12-06T12:00:00Z",
            "txId": "a" * 64,
        }

    def get_model(self, name, version):
        if (name, version) not in self.models:
            raise RecordNotFound(404, "NOT_FOUND")
        return self.models[name, version]


@pytest.fixture
def model_bytes():
    buffer = io.BytesIO()
    torch.manual_seed(42)
    model = ECGResNet1D()
    torch.save(
        {
            "state_dict": model.state_dict(),
            "config": {"fir_coef_id": coef_id(), "class_names": list(CLASSES)},
        },
        buffer,
    )
    return buffer.getvalue()


def test_predictions_use_sigmoids_and_all_five_classes(model_bytes):
    values = np.zeros((12, 1000), dtype=np.float32)
    scores = predict_probabilities(model_bytes, values)
    assert tuple(scores) == CLASSES
    assert all(0 < score < 1 for score in scores.values())


def test_invalid_weights_are_rejected_even_if_they_were_registered():
    with pytest.raises(ModelNotAnchored, match="modèle non vérifiable"):
        predict_probabilities(
            b"synthetic invalid checkpoint", np.zeros((12, 1000), dtype=np.float32)
        )


@pytest.mark.fabric
def test_registration_is_idempotent_and_modified_weights_are_rejected(
    postgres, migrated_database, tmp_path, model_bytes
):
    weights = tmp_path / "weights.pt"
    weights.write_bytes(model_bytes)
    ledger = ModelLedger()
    card = {
        "model": "test-cnn",
        "version": "1.0.0",
        "weights_sha256": file_hash(model_bytes),
        "target_met": True,
        "metrics": {"auc_macro": 0.88},
    }
    options = {"card": card, "weights": weights, "file_path": str(weights)}
    with psycopg.connect(
        postgres.dsn(migrated_database, "app_worker"), row_factory=dict_row
    ) as db:
        assert register_evaluated_model(db, ledger, **options) == "a" * 64
        assert register_evaluated_model(db, ledger, **options) == "a" * 64
        assert register_evaluated_model(db, ledger, **options, check=True) == "a" * 64
        assert ledger.writes == 1
        row = db.execute("SELECT id FROM models WHERE is_active").fetchone()
        assert verified_model(db, ledger, row["id"])[1] == model_bytes
        weights.write_bytes(b"synthetic modification")
        with pytest.raises(ModelNotAnchored, match="modèle non vérifiable"):
            verified_model(db, ledger, row["id"])
