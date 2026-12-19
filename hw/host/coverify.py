"""Co-vérifier sur la Zybo les vecteurs exportés d'un cas."""

from __future__ import annotations

import argparse
import contextlib
import json
import os
import struct
import sys
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime
from io import BytesIO
from pathlib import Path
from typing import Any
from uuid import UUID

import numpy as np

HOST = Path(__file__).resolve().parent
ROOT = HOST.parents[1]
for _path in (str(ROOT), str(HOST)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from uart_framing import MAX_PAYLOAD  # noqa: E402
from zybo_client import (  # noqa: E402
    TRANSMISSION,
    UNREACHABLE,
    BoardUnreachable,
    TransmissionError,
    ZyboClient,
)

from saam.hashing import canonical_manifest, file_hash  # noqa: E402
from saam.ledger import Ledger, LedgerClient, LedgerError, LedgerUnavailable  # noqa: E402
from saam.verification.service import ARTIFACT_TYPES  # noqa: E402

EXPORT_ROOT = ROOT / "hw" / "vectors" / "cases"
REPORT_ROOT = ROOT / "hw" / "reports"
BAUD_RATE = 115_200
LEADS = ("I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6")
FIR_PADDING = 55
MANIFEST_NAMES = {kind: f"{kind}.manifest.json" for kind in ARTIFACT_TYPES}


@dataclass(frozen=True)
class CaseVectors:
    case_ref: str
    manifests: dict[str, bytes]
    manifest_objects: dict[str, dict[str, Any]]
    fir_input: np.ndarray
    fir_stage: np.ndarray

    @property
    def coef_id(self) -> str:
        value = self.manifest_objects["processed"]["metadata"].get("fir_coef_id")
        if not isinstance(value, str):
            raise ValueError("Identifiant des coefficients FIR absent ou invalide.")
        return value


class CoefficientsDifferents(ValueError):
    def __init__(self, board: str, case: str) -> None:
        super().__init__(f"Coefficients différents (carte : {board}, cas : {case})")
        self.board = board
        self.case = case


def _case_identifier(case_ref: str) -> str:
    try:
        identifier = str(UUID(case_ref.removeprefix("CASE-")))
    except ValueError:
        raise ValueError("Référence de cas invalide.") from None
    if case_ref != f"CASE-{identifier}":
        raise ValueError("Référence de cas invalide.")
    return identifier


def _read_npy(
    data: bytes, filename: str, expected_shape: tuple[int, int]
) -> np.ndarray:
    try:
        with BytesIO(data) as stream:
            array = np.load(stream, allow_pickle=False)
    except (OSError, ValueError) as exc:
        raise ValueError(f"Vecteur FIR non vérifiable : {filename}.") from exc
    if (
        not isinstance(array, np.ndarray)
        or array.dtype != np.dtype("<i2")
        or array.shape != expected_shape
    ):
        raise ValueError(f"Vecteur FIR invalide : {filename}.")
    return array


def load_case_vectors(case_ref: str, vectors_root: Path = EXPORT_ROOT) -> CaseVectors:
    case_id = _case_identifier(case_ref)
    target = vectors_root / case_ref
    if target.is_symlink() or not target.is_dir():
        raise FileNotFoundError(
            f"Vecteurs introuvables pour {case_ref} — lancez export_hw_vectors.py."
        )

    manifests: dict[str, bytes] = {}
    manifest_objects: dict[str, dict[str, Any]] = {}
    expected_parent: str | None = None
    for kind in ARTIFACT_TYPES:
        path = target / MANIFEST_NAMES[kind]
        try:
            encoded = path.read_bytes()
        except OSError as exc:
            raise FileNotFoundError(
                f"Vecteurs introuvables pour {case_ref} — lancez export_hw_vectors.py."
            ) from exc
        try:
            value = json.loads(encoded)
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError(f"Manifeste non vérifiable pour l'artefact {kind}.") from exc
        if (
            not isinstance(value, dict)
            or canonical_manifest(value) != encoded
            or value.get("artifact_id") is None
            or value.get("case_id") != case_id
            or value.get("type") != kind
            or value.get("parent_artifact_id") != expected_parent
        ):
            raise ValueError(f"Manifeste non vérifiable pour l'artefact {kind}.")
        artifact_id = value["artifact_id"]
        if not isinstance(artifact_id, str):
            raise ValueError(f"Manifeste non vérifiable pour l'artefact {kind}.")
        manifests[kind] = encoded
        manifest_objects[kind] = value
        expected_parent = artifact_id

    metadata = manifest_objects["processed"].get("metadata")
    if not isinstance(metadata, dict):
        raise ValueError("Identifiant des coefficients FIR absent ou invalide.")
    coef_id = metadata.get("fir_coef_id")
    if not isinstance(coef_id, str) or len(coef_id) != 8 or any(
        character not in "0123456789abcdef" for character in coef_id
    ):
        raise ValueError("Identifiant des coefficients FIR absent ou invalide.")

    processed_files = manifest_objects["processed"].get("files")
    if not isinstance(processed_files, list):
        raise ValueError("Manifeste processed non vérifiable.")
    descriptors = {
        item.get("name"): item
        for item in processed_files
        if isinstance(item, dict) and isinstance(item.get("name"), str)
    }
    if len(descriptors) != len(processed_files):
        raise ValueError("Manifeste processed non vérifiable.")
    vector_data: dict[str, bytes] = {}
    for filename in ("fir_input.npy", "fir_stage.npy"):
        descriptor = descriptors.get(filename)
        if not isinstance(descriptor, dict):
            raise ValueError(f"Fichier absent du manifeste : {filename}.")
        try:
            data = (target / filename).read_bytes()
        except OSError as exc:
            raise ValueError(f"Vecteur FIR non vérifiable : {filename}.") from exc
        if (
            len(data) != descriptor.get("size")
            or file_hash(data) != descriptor.get("sha256")
        ):
            raise ValueError(f"Vecteur FIR non vérifiable : {filename}.")
        vector_data[filename] = data

    return CaseVectors(
        case_ref,
        manifests,
        manifest_objects,
        _read_npy(vector_data["fir_input.npy"], "fir_input.npy", (12, 5000)),
        _read_npy(vector_data["fir_stage.npy"], "fir_stage.npy", (12, 1011)),
    )


def verify_ledger_history(case: CaseVectors, ledger: Ledger) -> dict[str, dict[str, Any]]:
    try:
        records = ledger.get_case_history(case.case_ref)
    except LedgerUnavailable:
        raise
    if len(records) != len(ARTIFACT_TYPES):
        raise ValueError("Sept artefacts ancrés sont requis.")
    by_type: dict[str, dict[str, Any]] = {}
    parent: str | None = None
    for kind, record in zip(ARTIFACT_TYPES, records, strict=True):
        manifest = case.manifest_objects[kind]
        artifact_id = manifest["artifact_id"]
        if (
            record.get("artifactType") != kind
            or record.get("artifactId") != artifact_id
            or record.get("caseId") != case.case_ref
            or record.get("parentArtifactId") != parent
            or record.get("offchainRef") != f"artifact://{artifact_id}"
            or record.get("sha256") != file_hash(case.manifests[kind])
        ):
            raise ValueError(f"Historique Fabric incohérent pour l'artefact {kind}.")
        by_type[kind] = record
        parent = artifact_id
    return by_type


def _vector_digest(values: list[int]) -> str:
    return file_hash(np.asarray(values, dtype="<i2").tobytes())


def run_coverify(
    case: CaseVectors, ledger: Ledger, client: ZyboClient
) -> dict[str, Any]:
    records = verify_ledger_history(case, ledger)
    version, board_coef = client.info()
    board_coef_id = f"{board_coef:08x}"
    if board_coef_id != case.coef_id:
        raise CoefficientsDifferents(board_coef_id, case.coef_id)

    hashes = []
    for kind in ARTIFACT_TYPES:
        obtained = client.sha256(case.manifests[kind]).hex()
        expected = records[kind]["sha256"]
        hashes.append(
            {
                "artifact_type": kind,
                "expected": expected,
                "obtained": obtained,
                "identical": obtained == expected,
            }
        )

    derivations = []
    for index, lead in enumerate(LEADS):
        samples = np.concatenate(
            (
                case.fir_input[index],
                np.zeros(FIR_PADDING, dtype=np.int16),
            )
        )
        obtained = client.fir(samples.tolist())
        expected = case.fir_stage[index].tolist()
        derivations.append(
            {
                "lead": lead,
                "sample_count": len(expected),
                "expected_sha256": _vector_digest(expected),
                "obtained_sha256": _vector_digest(obtained),
                "identical": obtained == expected,
            }
        )
    checks = hashes + derivations
    return {
        "case_ref": case.case_ref,
        "target": "board",
        "bitstream_version": f"{version:08x}",
        "coef_id": board_coef_id,
        "identical_count": sum(check["identical"] for check in checks),
        "check_count": len(checks),
        "identical": all(check["identical"] for check in checks),
        "hashes": hashes,
        "derivations": derivations,
    }


def write_report(result: dict[str, Any], report_root: Path = REPORT_ROOT) -> tuple[Path, Path]:
    timestamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    stem = f"{timestamp}-board-{result['case_ref']}"
    json_path, markdown_path = report_root / f"{stem}.json", report_root / f"{stem}.md"
    report_root.mkdir(parents=True, exist_ok=True)
    with json_path.open("x", encoding="utf-8") as stream:
        json.dump(result, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")

    lines = [
        f"# Co-vérification carte — {result['case_ref']}",
        "",
        f"- VERSION : `{result.get('bitstream_version', 'inconnue')}`",
        f"- COEF_ID : `{result.get('coef_id', 'inconnu')}`",
    ]
    if "error" in result:
        lines.extend(["", f"- Résultat : {result['error']}"])
    else:
        lines.extend(["", "## Empreintes"])
        lines.extend(
            f"- {item['artifact_type']} : attendue `{item['expected']}`, "
            f"obtenue `{item['obtained']}` — "
            f"{'IDENTIQUE' if item['identical'] else 'DIFFÉRENT'}"
            for item in result["hashes"]
        )
        lines.extend(["", "## Dérivations FIR"])
        lines.extend(
            f"- {item['lead']} ({item['sample_count']} valeurs) : attendue "
            f"`{item['expected_sha256']}`, obtenue `{item['obtained_sha256']}` — "
            f"{'IDENTIQUE' if item['identical'] else 'DIFFÉRENT'}"
            for item in result["derivations"]
        )
        lines.extend(
            [
                "",
                f"## Verdict : {'IDENTIQUE' if result['identical'] else 'DIFFÉRENT'} "
                f"({result['identical_count']}/{result['check_count']})",
            ]
        )
    with markdown_path.open("x", encoding="utf-8") as stream:
        stream.write("\n".join(lines) + "\n")
    return markdown_path, json_path


@contextlib.contextmanager
def board_client(port_name: str | None) -> Iterator[ZyboClient]:
    if not port_name:
        raise BoardUnreachable(UNREACHABLE)
    import serial

    try:
        port = serial.Serial(
            port_name, BAUD_RATE, timeout=3, write_timeout=10, exclusive=True
        )
    except (OSError, ValueError) as exc:
        raise BoardUnreachable(UNREACHABLE) from exc

    def read_exact(size: int) -> bytes:
        received = bytearray()
        while len(received) < size:
            part = port.read(size - len(received))
            if not part:
                raise TimeoutError
            received.extend(part)
        return bytes(received)

    def exchange(frame: bytes) -> bytes:
        if port.write(frame) != len(frame):
            raise TimeoutError
        header = read_exact(6)
        size = struct.unpack_from("<I", header, 2)[0]
        if size > MAX_PAYLOAD:
            raise ValueError("charge de réponse trop longue")
        return header + read_exact(size + 4)

    try:
        yield ZyboClient(exchange)
    finally:
        port.close()


def _verdict_line(identical: bool, count: int, total: int) -> str:
    if identical:
        return f"✔ IDENTIQUE ({count}/{total})"
    return f"✖ DIFFÉRENT ({count}/{total})"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", required=True)
    parser.add_argument("--target", choices=("board",), required=True)
    parser.add_argument("--port", default=os.environ.get("SAAM_ZYBO_PORT"))
    parser.add_argument("--vectors-root", type=Path, default=EXPORT_ROOT)
    parser.add_argument("--report-dir", type=Path, default=REPORT_ROOT)
    args = parser.parse_args(argv)
    case_ref = args.case if args.case.startswith("CASE-") else f"CASE-{args.case}"

    try:
        case = load_case_vectors(case_ref, args.vectors_root)
        with LedgerClient.from_environment("verifier") as ledger:
            with board_client(args.port) as client:
                result = run_coverify(case, ledger, client)
        report_path, _ = write_report(result, args.report_dir)
        print(
            f"VERSION {result['bitstream_version']} — COEF_ID {result['coef_id']}"
        )
        for item in result["hashes"]:
            print(
                f"{item['artifact_type']}: {item['expected']} / {item['obtained']}"
            )
        for item in result["derivations"]:
            print(
                f"{item['lead']}: {item['expected_sha256']} / "
                f"{item['obtained_sha256']}"
            )
        print(
            _verdict_line(
                result["identical"],
                result["identical_count"],
                result["check_count"],
            )
        )
        print(f"Rapport : {report_path}")
        return 0 if result["identical"] else 1
    except BoardUnreachable:
        result = {
            "case_ref": case_ref,
            "target": "board",
            "error": UNREACHABLE,
            "verdict": None,
        }
        try:
            write_report(result, args.report_dir)
        except OSError:
            print("Impossible d'écrire le rapport de co-vérification.", file=sys.stderr)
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
