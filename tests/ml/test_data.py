"""Vérifications relançables du téléchargement PTB-XL et des noms publics."""

import httpx
import pandas as pd
import pytest

from ml.data import _download_file, _record_checksum_paths, check_dataset
from saam.hashing import file_hash


def test_download_publishes_a_complete_file_and_reuses_it(tmp_path):
    calls = []

    def respond(request):
        calls.append(request.url)
        return httpx.Response(200, content=b"public-ptb-xl-fixture")

    destination = tmp_path / "records500" / "00000" / "00009_hr.dat"
    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        _download_file(
            client, "https://physionet.org/files/ptb-xl/1.0.3/fixture", destination
        )
        _download_file(
            client, "https://physionet.org/files/ptb-xl/1.0.3/fixture", destination
        )

    assert destination.read_bytes() == b"public-ptb-xl-fixture"
    assert len(calls) == 1
    assert list(destination.parent.iterdir()) == [destination]


def test_http_failure_keeps_download_retryable(tmp_path):
    destination = tmp_path / "missing.hea"
    with httpx.Client(
        transport=httpx.MockTransport(lambda _: httpx.Response(503))
    ) as client:
        with pytest.raises(httpx.HTTPStatusError):
            _download_file(
                client, "https://physionet.org/files/ptb-xl/1.0.3/fixture", destination
            )
    assert list(tmp_path.iterdir()) == []


def test_record_list_is_limited_to_the_official_500_hz_layout():
    files = _record_checksum_paths(
        pd.DataFrame({"filename_hr": ["records500/00000/00009_hr"]})
    )
    assert [file.as_posix() for file in files] == [
        "records500/00000/00009_hr.dat",
        "records500/00000/00009_hr.hea",
    ]
    with pytest.raises(ValueError, match="records500"):
        _record_checksum_paths(
            pd.DataFrame({"filename_hr": ["records100/00000/00009_lr"]})
        )


@pytest.fixture
def dataset_root(tmp_path):
    metadata = pd.DataFrame(
        {
            "ecg_id": [1, 2, 3],
            "patient_id": [11, 12, 13],
            "strat_fold": [8, 9, 10],
            "filename_hr": [f"records500/00000/{index:05d}_hr" for index in (1, 2, 3)],
            "scp_codes": ["{'NORM': 100}", "{'NORM': 0}", "{'NORM': 100}"],
        }
    )
    files = {
        "ptbxl_database.csv": metadata.to_csv(index=False).encode(),
        "scp_statements.csv": b",diagnostic,diagnostic_class\nNORM,1,NORM\n",
    }
    for record in metadata["filename_hr"]:
        files[f"{record}.hea"] = b"header\n"
        files[f"{record}.dat"] = b"signal"
    for name, contents in files.items():
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(contents)
    (tmp_path / "SHA256SUMS.txt").write_text(
        "".join(f"{file_hash(contents)}  {name}\n" for name, contents in files.items()),
        encoding="utf-8",
    )
    return tmp_path


def test_check_dataset_verifies_metadata_and_records_by_split(dataset_root):
    summary = check_dataset(dataset_root)
    assert summary["metadata_integrity"] == "valid"
    assert summary["records500_integrity"] == "valid"
    assert summary["records500_files_checked"] == 6
    assert summary["fold_sizes"] == {"train": 1, "validation": 1, "test": 1}
    assert [
        counts["NORM"] for counts in summary["diagnostic_class_counts"].values()
    ] == [
        1,
        0,
        1,
    ]


def test_check_dataset_rejects_changed_record_bytes(dataset_root):
    (dataset_root / "records500/00000/00003_hr.hea").write_bytes(b"header\r\n")
    with pytest.raises(ValueError, match=r"checksum mismatch:.*00003_hr\.hea"):
        check_dataset(dataset_root)
