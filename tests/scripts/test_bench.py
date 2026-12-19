"""Vérifier le calcul des percentiles et la lecture de configuration du banc."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from scripts import bench  # noqa: E402


def test_nearest_rank_p95_uses_the_ceiling_rank() -> None:
    assert bench.nearest_rank([5, 1, 4, 2, 3], 50) == 3
    assert bench.nearest_rank([5, 1, 4, 2, 3], 95) == 5
    assert bench.summarize([0.1, 0.2, 0.3, 0.4, 0.5]) == {
        "p50_seconds": 0.3,
        "p95_seconds": 0.5,
        "maximum_seconds": 0.5,
    }


@pytest.mark.parametrize(
    "samples,percentile",
    [
        ([], 95),
        ([1], 0),
        ([1], 100.1),
        ([float("nan")], 95),
        ([True], 95),
    ],
)
def test_nearest_rank_rejects_invalid_inputs(samples, percentile) -> None:
    with pytest.raises(ValueError):
        bench.nearest_rank(samples, percentile)


def test_selects_ten_distinct_fold_10_records(tmp_path: Path) -> None:
    rows = ["ecg_id,strat_fold,filename_hr"]
    for ecg_id in range(12, 0, -1):
        rows.append(
            f"{ecg_id},{10 if ecg_id != 11 else 9},records500/00000/{ecg_id:05d}_hr"
        )
    (tmp_path / "ptbxl_database.csv").write_text(
        "\n".join(rows) + "\n", encoding="utf-8"
    )
    records = tmp_path / "records500" / "00000"
    records.mkdir(parents=True)
    for ecg_id in range(1, 13):
        for extension in (".hea", ".dat"):
            (records / f"{ecg_id:05d}_hr{extension}").touch()

    pairs = bench.fold10_pairs(tmp_path)
    assert [ecg_id for ecg_id, _ in pairs] == list(range(1, 11))
    assert len({paths for _, paths in pairs}) == 10


def test_load_config_reads_env_file_and_applies_overrides(
    tmp_path: Path, monkeypatch
) -> None:
    case_ref = "CASE-00000000-0000-0000-0000-000000000001"
    env_file = tmp_path / ".env"
    env_file.write_text(
        f"PTBXL_ROOT={tmp_path / 'dataset'}\n"
        "HTTPS_PORT=9443\n"
        f"SAAM_BENCH_CASE={case_ref}\n"
        "SAAM_ZYBO_PORT=COM5\n",
        encoding="utf-8",
    )
    with env_file.open("a", encoding="utf-8") as stream:
        for index in range(1, bench.READERS + 1):
            stream.write(
                f"SAAM_BENCH_READER_{index}_EMAIL=reader{index}@example.test\n"
                f"SAAM_BENCH_READER_{index}_PASSWORD=password{index}\n"
            )
    monkeypatch.setattr(bench.coverify, "load_case_vectors", lambda case: case)

    config = bench.load_config(
        env_file,
        base_url="https://localhost:10443",
        board_port="COM6",
    )
    assert config.data_dir == tmp_path / "dataset"
    assert str(config.base_url) == "https://localhost:10443"
    assert config.board_case == case_ref
    assert config.board_port == "COM6"
    assert config.reader_credentials == tuple(
        (f"reader{index}@example.test", f"password{index}")
        for index in range(1, bench.READERS + 1)
    )
    assert config.environment["HTTPS_PORT"] == "9443"


def test_load_config_rejects_reused_readers(tmp_path: Path, monkeypatch) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text(
        "SAAM_BENCH_CASE=CASE-00000000-0000-0000-0000-000000000001\n"
        + "".join(
            f"SAAM_BENCH_READER_{index}_EMAIL=reader@example.test\n"
            f"SAAM_BENCH_READER_{index}_PASSWORD=password{index}\n"
            for index in range(1, bench.READERS + 1)
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(bench.coverify, "load_case_vectors", lambda case: case)
    with pytest.raises(ValueError, match="comptes distincts"):
        bench.load_config(env_file)
