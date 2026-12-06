"""Bit-exact FIR decimator (Architecture §5.6, ADR-14, IF-06).

y[m] = sat16((sum_k q[k] * x[5m - k] + 2^14) >> 15), x[n < 0] = 0.
The right shift is arithmetic: nearest, halves toward +inf. One call has no
memory of the previous call. Coefficients come from fir_coeffs.json, the file
produced by hw/gen/gen_fir_coeffs.py. fir_coef_id is SHA-256 of that file.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
from numpy.typing import ArrayLike, NDArray

_JSON_PATH = Path(__file__).with_name("fir_coeffs.json")

FS = 500
NUM_TAPS = 111
DECIMATION = 5
INPUT_SAMPLES = 5000
TAIL_PADDING = 55
OUTPUT_SAMPLES = 1011
Q15_FRACTIONAL_BITS = 15
Q15_ROUNDING = 1 << 14
INT16_MIN = _INT16_MIN = -32768
INT16_MAX = _INT16_MAX = 32767
INT32_MAX = (1 << 31) - 1


def load_coeffs(path: Path = _JSON_PATH) -> tuple[int, ...]:
    """Charge les coefficients Q1.15 dans l'ordre causal."""
    document = json.loads(path.read_text(encoding="utf-8"))
    if (
        document.get("fs_hz") != FS
        or document.get("decimation") != DECIMATION
        or document.get("taps") != NUM_TAPS
    ):
        raise ValueError("Contrat du fichier de coefficients FIR invalide.")
    values = tuple(document["q"])
    if len(values) != NUM_TAPS or any(
        type(coef) is not int or not INT16_MIN <= coef <= INT16_MAX for coef in values
    ):
        raise ValueError("Coefficients FIR hors de l'intervalle Q1.15.")
    return values


def coef_id(path: Path = _JSON_PATH) -> str:
    """Préfixe SHA-256 du document JCS généré."""
    return hashlib.sha256(path.read_bytes()).hexdigest()[:8]


def _causal_decimation(values: ArrayLike, coefficients: ArrayLike) -> NDArray[np.int16]:
    x = np.asarray(values, dtype=np.int64)
    q = np.asarray(coefficients, dtype=np.int64)
    sums = np.convolve(x, q)[: x.size : DECIMATION]
    rounded = (sums + Q15_ROUNDING) >> Q15_FRACTIONAL_BITS
    return np.clip(rounded, INT16_MIN, INT16_MAX).astype(np.int16)


def filter_decimate(samples: list[int] | tuple[int, ...]) -> list[int]:
    """Décime un flux de taille quelconque, comme le banc VHDL."""
    values = _as_int16(samples)
    return _causal_decimation(values, load_coeffs()).tolist() if values else []


def _as_int16(samples: list[int] | tuple[int, ...]) -> list[int]:
    if isinstance(samples, (str, bytes)) or not isinstance(samples, (list, tuple)):
        raise ValueError("samples must be a sequence of int16")  # noqa: TRY004
    values: list[int] = []
    for sample in samples:
        if isinstance(sample, bool) or not isinstance(sample, int):
            raise ValueError("samples must be a sequence of int16")  # noqa: TRY004
        if sample < _INT16_MIN or sample > _INT16_MAX:
            raise ValueError("sample out of int16 range")
        values.append(sample)
    return values


def round_shift_q15(accumulator: int) -> int:
    return (int(accumulator) + Q15_ROUNDING) >> Q15_FRACTIONAL_BITS


def saturate_int16(value: int) -> int:
    return max(INT16_MIN, min(INT16_MAX, int(value)))


def fir_fixed_point_decimated(
    samples: ArrayLike, coefficients_q15: ArrayLike
) -> NDArray[np.int16]:
    """Décime une dérivation de dix secondes, avec les 55 zéros de fin."""
    values = np.asarray(samples)
    coefficients = np.asarray(coefficients_q15)
    if values.shape != (INPUT_SAMPLES,):
        raise ValueError(f"samples must contain exactly {INPUT_SAMPLES} values")
    if coefficients.shape != (NUM_TAPS,):
        raise ValueError(f"coefficients_q15 must contain exactly {NUM_TAPS} values")
    for data in (values, coefficients):
        if not np.issubdtype(data.dtype, np.integer):
            raise TypeError("samples and coefficients must be integers")
        if np.any(data < INT16_MIN) or np.any(data > INT16_MAX):
            raise ValueError("samples and coefficients must fit in signed int16")
    if 32768 * int(np.abs(coefficients.astype(np.int64)).sum()) > INT32_MAX:
        raise OverflowError("The coefficient set exceeds the int32 accumulator bound")
    return _causal_decimation(np.pad(values, (0, TAIL_PADDING)), coefficients)


def fir_fixed_point_multilead(
    signals: ArrayLike, coefficients_q15: ArrayLike
) -> NDArray[np.int16]:
    """Applique le même oracle à chacune des douze dérivations."""
    values = np.asarray(signals)
    if values.shape != (12, INPUT_SAMPLES):
        raise ValueError("signals must have shape (12, 5000)")
    return np.stack(
        [fir_fixed_point_decimated(lead, coefficients_q15) for lead in values]
    )
