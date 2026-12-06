"""Contrôle des octets des vecteurs publics dans un checkout Windows ou Linux."""

from shutil import copytree

import pandas as pd
import pytest

from ml.data import DEFAULT_VECTOR_ROOT, check_hw_vectors
from saam.hashing import file_hash

# Sous-ensemble du manifeste SHA256SUMS.txt publié par PhysioNet pour PTB-XL 1.0.3.
CHECKSUMS = """\
6ea17f48f6b9ece5bff7ca319de8d8eb89eb7d1f6664bc295a5d5ed427f175bc records500/00000/00009_hr.dat
9e3c5cbdd796d27688d94e0410814be661852b9378859e75798edd320e85e607 records500/00000/00009_hr.hea
f0f75fc1f8f7d8224dacc8572bc7ba45e188651e69e8d43bf4a4a00ac4fce3c0 records500/00000/00038_hr.dat
49253a6fe11d127691089751f742f1f95f0ad8a77f617a9e7cba7ba8589985b5 records500/00000/00038_hr.hea
ef54564993e01dfdfa165e58e90e8c4eed7e63b0f3d41ff8490f8a2ecd1fa4ba records500/00000/00040_hr.dat
d3ef24b9022af31dc2d3008d35da646d287d98511b9d0bf5555a7dfa04f0a55f records500/00000/00040_hr.hea
1339a5f8000982272f0e49893506baeafb357994a171b665198d67c84b873870 records500/00000/00057_hr.dat
ffc96d075363ceeaa83aeaeb8239f0cda6d9984e1afea67f5f89005eccf0d76e records500/00000/00057_hr.hea
7c52621feb8d29c3407dc81b8d8586e0781d5a288f07bd6032b9bfdd01613dff records500/00000/00059_hr.dat
b11301d8fe9dc29c6af1794d27b248a489c6f3cbc850f7b8b0301ec1255ebf73 records500/00000/00059_hr.hea
"""
RECORD_IDS = (9, 38, 40, 57, 59)


@pytest.fixture
def dataset_root(tmp_path):
    root = tmp_path / "ptbxl"
    copytree(DEFAULT_VECTOR_ROOT / "records500", root / "records500")
    metadata = (
        pd.DataFrame(
            {
                "ecg_id": RECORD_IDS,
                "patient_id": RECORD_IDS,
                "strat_fold": 10,
                "filename_hr": [
                    f"records500/00000/{identifier:05d}_hr" for identifier in RECORD_IDS
                ],
                "scp_codes": "{}",
            }
        )
        .to_csv(index=False)
        .encode()
    )
    (root / "ptbxl_database.csv").write_bytes(metadata)
    (root / "scp_statements.csv").write_text(
        ",diagnostic,diagnostic_class\n", encoding="utf-8"
    )
    (root / "SHA256SUMS.txt").write_text(
        CHECKSUMS + f"{file_hash(metadata)} ptbxl_database.csv\n", encoding="utf-8"
    )
    return root


def test_checked_out_vectors_match_public_distribution(dataset_root):
    result = check_hw_vectors(dataset_root)
    assert result["fold"] == 10
    assert [vector["ecg_id"] for vector in result["vectors"]] == list(RECORD_IDS)
    assert all(vector["status"] == "valid" for vector in result["vectors"])


def test_vector_check_rejects_converted_header(dataset_root, tmp_path):
    vectors = tmp_path / "vectors"
    copytree(DEFAULT_VECTOR_ROOT / "records500", vectors / "records500")
    header = vectors / "records500/00000/00009_hr.hea"
    header.write_bytes(header.read_bytes().replace(b"\n", b"\r\n"))

    with pytest.raises(ValueError, match="00009_hr.hea"):
        check_hw_vectors(dataset_root, vectors)
