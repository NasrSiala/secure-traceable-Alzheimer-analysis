"""Contract checks for generated Q1.15 FIR coefficient metadata."""

import json
from pathlib import Path

import numpy as np

from hw.gen.gen_fir_coeffs import measure_response
from saam.hashing import canonical_json, file_hash

ROOT = Path(__file__).resolve().parents[2]


def test_quantized_coefficients_meet_ac16_1_template() -> None:
    data = json.loads((ROOT / "saam/dsp/fir_coeffs.json").read_text())
    coefficients = np.asarray(data["q"], dtype=np.float64) / 32768

    response = measure_response(coefficients)

    assert response["passband_ripple_db"] <= 0.5
    assert response["stopband_attenuation_db"] >= 40


def test_fir_coefficient_id_uses_shared_hash_without_changing_id() -> None:
    raw = (ROOT / "saam/dsp/fir_coeffs.json").read_bytes()
    data = json.loads(raw)
    first = canonical_json(data)
    second = canonical_json(data)
    assert first == second == raw
    assert file_hash(first)[:8] == "ca0e824c"
