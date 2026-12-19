"""Exécuter l'étape matérielle de démonstration J-11."""

from __future__ import annotations

import argparse
import os
import sys
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np

HOST = Path(__file__).resolve().parent
ROOT = HOST.parents[1]
for _path in (str(ROOT), str(HOST)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from coverify import (  # noqa: E402
    EXPORT_ROOT,
    LEADS,
    CaseVectors,
    CoefficientsDifferents,
    board_client,
    load_case_vectors,
    verify_ledger_history,
)
from zybo_client import (  # noqa: E402
    TRANSMISSION,
    UNREACHABLE,
    BoardUnreachable,
    TransmissionError,
    ZyboClient,
)

from saam.hashing import file_hash  # noqa: E402
from saam.ledger import Ledger, LedgerClient, LedgerError, LedgerUnavailable  # noqa: E402

ARTIFACT_NAMES = (
    "original",
    "processed",
    "features",
    "prediction",
    "validation",
    "explanation",
    "final_result",
)
LEAD_NAMES = {name: index for index, name in enumerate(LEADS)}
STEP_BUDGET_SECONDS = 15.0


def _digest(values: list[int]) -> str:
    return file_hash(np.asarray(values, dtype="<i2").tobytes())


def run_demo_step(
    case: CaseVectors,
    ledger: Ledger,
    client: ZyboClient,
    artifact: str,
    lead: str,
    *,
    started_at: float | None = None,
    clock: Callable[[], float] = time.perf_counter,
) -> dict[str, Any]:
    if artifact not in ARTIFACT_NAMES:
        raise ValueError("Type d'artefact inconnu.")
    if lead not in LEAD_NAMES:
        raise ValueError(
            "Dérivation inconnue (attendu : I, II, III, aVR, aVL, aVF, V1–V6)."
        )
    started = clock() if started_at is None else started_at
    records = verify_ledger_history(case, ledger)
    version, board_coef = client.info()
    board_coef_id = f"{board_coef:08x}"
    if board_coef_id != case.coef_id:
        raise CoefficientsDifferents(board_coef_id, case.coef_id)

    manifest = case.manifests[artifact]
    expected_hash = records[artifact]["sha256"]
    obtained_hash = client.sha256(manifest).hex()
    index = LEAD_NAMES[lead]
    samples = list(case.fir_input[index]) + [0] * 55
    expected_fir = case.fir_stage[index].tolist()
    obtained_fir = client.fir(samples)
    elapsed = max(0.0, clock() - started)
    identical = obtained_hash == expected_hash and obtained_fir == expected_fir
    return {
        "case_ref": case.case_ref,
        "artifact": artifact,
        "lead": lead,
        "bitstream_version": f"{version:08x}",
        "coef_id": board_coef_id,
        "manifest_expected_sha256": expected_hash,
        "manifest_obtained_sha256": obtained_hash,
        "fir_expected_sha256": _digest(expected_fir),
        "fir_obtained_sha256": _digest(obtained_fir),
        "identical": identical,
        "elapsed_seconds": elapsed,
        "within_budget": elapsed <= STEP_BUDGET_SECONDS,
    }


def _print_result(result: dict[str, Any]) -> None:
    print(
        f"VERSION {result['bitstream_version']} — COEF_ID {result['coef_id']}"
    )
    print(f"Carte : {result['manifest_obtained_sha256']}")
    print(f"Registre : {result['manifest_expected_sha256']}")
    print(f"FIR carte : {result['fir_obtained_sha256']}")
    print(f"FIR processed : {result['fir_expected_sha256']}")
    if result["identical"]:
        print("✔ IDENTIQUE")
        print("IDENTIQUE — la carte Zybo a recalculé exactement la même valeur.")
    else:
        print("✖ DIFFÉRENT")
        print(
            "DIFFÉRENT — la valeur calculée par la carte ne correspond pas à la référence."
        )
    print(f"Durée étape 9 : {result['elapsed_seconds']:.3f} s")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", required=True)
    parser.add_argument("--artifact", required=True)
    parser.add_argument("--lead", required=True)
    parser.add_argument("--port", default=os.environ.get("SAAM_ZYBO_PORT"))
    parser.add_argument("--vectors-root", type=Path, default=EXPORT_ROOT)
    args = parser.parse_args(argv)
    case_ref = args.case if args.case.startswith("CASE-") else f"CASE-{args.case}"
    started = time.perf_counter()

    try:
        case = load_case_vectors(case_ref, args.vectors_root)
        with LedgerClient.from_environment("verifier") as ledger:
            with board_client(args.port) as client:
                result = run_demo_step(
                    case,
                    ledger,
                    client,
                    args.artifact,
                    args.lead,
                    started_at=started,
                )
        _print_result(result)
        if not result["within_budget"]:
            print(
                f"Étape 9 supérieure à {STEP_BUDGET_SECONDS:.0f} s (NFR-20).",
                file=sys.stderr,
            )
            return 1
        return 0 if result["identical"] else 1
    except BoardUnreachable:
        print(UNREACHABLE, file=sys.stderr)
        return 2
    except LedgerUnavailable:
        print(
            "Registre blockchain injoignable — empreintes on-chain non vérifiables, "
            "verdict SHA non émis.",
            file=sys.stderr,
        )
        return 1
    except CoefficientsDifferents as error:
        print(str(error), file=sys.stderr)
        return 1
    except TransmissionError:
        print(TRANSMISSION, file=sys.stderr)
        return 1
    except (FileNotFoundError, LedgerError, OSError, ValueError) as error:
        print(str(error), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
