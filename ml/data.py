# ruff: noqa: E402
"""PTB-XL v1.0.3 download, integrity, and split checks."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import httpx
import numpy as np
import pandas as pd
import wfdb

# Support the documented direct invocation, ``python ml/data.py``.
REPOSITORY_ROOT = Path(__file__).resolve().parents[1]
if str(REPOSITORY_ROOT) not in sys.path:
    sys.path.insert(0, str(REPOSITORY_ROOT))

from ai_data.ptbxl.dataset import DEFAULT_DATASET_ROOT, EXPECTED_LEADS, PTBXLDataLoader
from ai_data.ptbxl.diagnostics import summarize_diagnostics
from ai_data.ptbxl.integrity import PTBXLIntegrityChecker
from saam.hashing import file_hash

DATASET_VERSION = "1.0.3"
PHYSIONET_BASE_URL = f"https://physionet.org/files/ptb-xl/{DATASET_VERSION}"
METADATA_FILES = ("SHA256SUMS.txt", "ptbxl_database.csv", "scp_statements.csv")
VECTOR_RECORDS = (9, 38, 40, 57, 59)
DEFAULT_VECTOR_ROOT = REPOSITORY_ROOT / "hw" / "vectors" / "ptbxl"
_STEM_PATTERN = re.compile(r"records500/[0-9]{5}/[0-9]{5}_hr")


def default_dataset_root() -> Path:
    return Path(os.environ.get("PTBXL_ROOT", DEFAULT_DATASET_ROOT))


def _download_file(client: httpx.Client, url: str, destination: Path) -> None:
    """Publie un fichier complet en conservant les fichiers déjà présents."""
    if destination.exists():
        return
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=destination.parent,
            prefix=f".{destination.name}.",
            suffix=".part",
            delete=False,
        ) as temporary:
            temporary_path = Path(temporary.name)
            with client.stream("GET", url) as response:
                response.raise_for_status()
                for chunk in response.iter_bytes(chunk_size=65536):
                    temporary.write(chunk)
            temporary.flush()
            os.fsync(temporary.fileno())
        try:
            os.link(temporary_path, destination)
        except FileExistsError:
            # Un autre processus a déjà publié le fichier. Le contrôle global
            # vérifie tous les fichiers finaux avant de déclarer le jeu valide.
            pass
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def download_dataset(root: str | Path) -> Path:
    """Télécharge les fichiers publics manquants de la version 1.0.3."""
    target = Path(root).expanduser().resolve()
    target.mkdir(parents=True, exist_ok=True)
    with httpx.Client(timeout=httpx.Timeout(120.0, connect=20.0)) as client:

        def download(relative_path: Path) -> None:
            destination = target / relative_path
            if not destination.resolve().is_relative_to(target):
                raise ValueError("Le fichier PTB-XL doit rester dans le dossier cible.")
            _download_file(
                client, f"{PHYSIONET_BASE_URL}/{relative_path.as_posix()}", destination
            )

        for filename in METADATA_FILES:
            download(Path(filename))

        checks = PTBXLIntegrityChecker(target).verify_files(METADATA_FILES[1:])
        if not all(entry["valid"] for entry in checks):
            raise ValueError("Les sommes de contrôle des métadonnées PTB-XL diffèrent.")
        metadata = PTBXLDataLoader(target).load_metadata()
        paths = _record_checksum_paths(metadata)
        with ThreadPoolExecutor(max_workers=4) as executor:
            for offset in range(0, len(paths), 128):
                for _ in executor.map(download, paths[offset : offset + 128]):
                    pass
    return target


def _summarize_dataset(
    loader: PTBXLDataLoader, metadata: pd.DataFrame
) -> dict[str, Any]:
    statements = loader.load_statements()
    splits = loader.get_split()
    summary = summarize_diagnostics(metadata, statements, splits)

    return {
        "dataset": "PTB-XL",
        "version": DATASET_VERSION,
        "records": len(metadata),
        "sampling_rate_hz": 500,
        "fold_sizes": {name: len(rows) for name, rows in splits.items()},
        "diagnostic_class_counts": {
            split_name: {
                row["diagnostic_class"]: int(row["class_count"])
                for _, row in summary[summary["split"] == split_name].iterrows()
            }
            for split_name in ("train", "validation", "test")
        },
    }


def _record_checksum_paths(metadata: pd.DataFrame) -> list[Path]:
    """Return the official high-resolution header/data files for all records."""
    paths = set()
    for stem in metadata["filename_hr"].astype(str):
        if _STEM_PATTERN.fullmatch(stem) is None:
            raise ValueError("Nom d'enregistrement PTB-XL records500 invalide.")
        paths.update(
            Path(stem).with_suffix(extension) for extension in (".hea", ".dat")
        )
    return sorted(paths)


def check_dataset(root: str | Path | None = None) -> dict[str, Any]:
    """Verify metadata checksums, labels, official folds, and split isolation."""
    dataset_root = Path(root or default_dataset_root())
    checker = PTBXLIntegrityChecker(dataset_root)
    checks = checker.verify_files(METADATA_FILES[1:])
    invalid = [entry["file"] for entry in checks if not entry["valid"]]
    if invalid:
        raise ValueError(f"PTB-XL metadata checksum mismatch: {invalid}")
    loader = PTBXLDataLoader(dataset_root)
    metadata = loader.load_metadata()
    record_paths = _record_checksum_paths(metadata)
    record_checks = checker.verify_files(record_paths)
    invalid_records = [entry["file"] for entry in record_checks if not entry["valid"]]
    if invalid_records:
        raise ValueError(f"PTB-XL records500 checksum mismatch: {invalid_records[:10]}")
    summary = _summarize_dataset(loader, metadata)
    summary["metadata_checksums"] = {entry["file"]: entry["actual"] for entry in checks}
    summary["metadata_integrity"] = "valid"
    summary["records500_files_checked"] = len(record_checks)
    summary["records500_integrity"] = "valid"
    return summary


def check_hw_vectors(
    root: str | Path | None = None,
    vector_root: str | Path = DEFAULT_VECTOR_ROOT,
) -> dict[str, Any]:
    """Vérifie les cinq vecteurs du fold 10 par rapport au manifeste de PhysioNet."""
    dataset_root = Path(root or default_dataset_root())
    checker = PTBXLIntegrityChecker(dataset_root)
    if not checker.verify_file("ptbxl_database.csv")["valid"]:
        raise ValueError("La somme de contrôle de ptbxl_database.csv diffère.")
    metadata = PTBXLDataLoader(dataset_root).load_metadata()
    vectors = Path(vector_root)
    verified = []

    for ecg_id in VECTOR_RECORDS:
        record_name = f"{ecg_id:05d}_hr"
        source_stem = Path("records500") / "00000" / record_name
        row = metadata.loc[ecg_id]
        if int(row["strat_fold"]) != 10 or Path(row["filename_hr"]) != source_stem:
            raise ValueError(f"L’ECG {ecg_id} ne correspond pas au fold 10 attendu.")

        vector_stem = vectors / source_stem
        for extension in (".hea", ".dat"):
            source = source_stem.with_suffix(extension)
            checksum = checker.verify_file(source)
            if not checksum["valid"]:
                raise ValueError(
                    f"La somme de contrôle officielle diffère pour {source}."
                )
            vector = vector_stem.with_suffix(extension)
            if file_hash(vector.read_bytes()) != checksum["expected"]:
                raise ValueError(
                    f"Le vecteur diffère du fichier d’origine : {vector.name}"
                )

        record = wfdb.rdrecord(str(vector_stem))
        signal = record.p_signal
        if (
            record.fs != 500
            or signal is None
            or signal.shape != (5000, 12)
            or not np.isfinite(signal).all()
            or tuple(lead.upper() for lead in record.sig_name) != EXPECTED_LEADS
            or len(record.units) != 12
            or any(unit.lower() != "mv" for unit in record.units)
        ):
            raise ValueError(f"Le vecteur WFDB 500 Hz est invalide : {record_name}")

        verified.append({"ecg_id": ecg_id, "record": record_name, "status": "valid"})

    return {
        "dataset": "PTB-XL",
        "version": DATASET_VERSION,
        "fold": 10,
        "vectors": verified,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, help="PTB-XL v1.0.3 dataset folder")
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--check", action="store_true", help="check metadata and folds")
    action.add_argument(
        "--check-hw-vectors",
        action="store_true",
        help="verify the five public fold-10 hardware vectors",
    )
    action.add_argument(
        "--download",
        action="store_true",
        help="download PTB-XL v1.0.3 to --root or PTBXL_ROOT",
    )
    try:
        args = parser.parse_args(argv)
        root = args.root or default_dataset_root()
        if args.download:
            download_dataset(root)
            result = check_dataset(root)
        elif args.check_hw_vectors:
            result = check_hw_vectors(root)
        else:
            result = check_dataset(root)
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0
    except (OSError, ValueError, KeyError, httpx.HTTPError) as exc:
        print(f"PTB-XL check failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
