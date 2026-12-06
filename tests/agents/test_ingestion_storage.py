"""Contrat de pseudonymisation des fichiers de T3.6."""

import pytest

from saam.traceability.pseudonymization import pseudonymize_upload


def test_wfdb_keeps_calibration_and_removes_identity() -> None:
    hea = (
        "test_record 12 500/1000(1) 5000 10:33:20 12/03/1970\n"
        + "test_signal.dat 16 1000.0(0)/mV 16 0 -120 49488 0 I Camille Exemple\n" * 12
        + "# Patient name: Camille Exemple\n# Patient ID: TEST-123\n"
    ).encode()
    signal = b"\x01\x00"
    files, removed = pseudonymize_upload(
        {
            "ecg.hea": ("text/plain", hea),
            "ecg.dat": ("application/octet-stream", signal),
            "report.txt": ("text/plain", b"ECG de Camille Exemple. Rythme sinusal."),
        }
    )
    assert (
        files["ecg.hea"][1]
        == (
            "ecg 12 500 5000\n" + "ecg.dat 16 1000.0(0)/mV 16 0 -120 49488 0 I\n" * 12
        ).encode()
    )
    assert files["ecg.dat"][1] == signal
    assert files["report.txt"][1].decode() == "ECG de [ANONYMISÉ]. Rythme sinusal."
    assert removed == {
        "wfdb_record_name",
        "wfdb_record_metadata",
        "wfdb_signal_filenames",
        "wfdb_signal_metadata",
        "wfdb_comments",
        "report_identifiers",
    }
    assert pseudonymize_upload(files) == (files, set())


def test_csv_keeps_signal_and_medical_text() -> None:
    original = {"ecg.csv": ("text/csv", b"signal-public")}
    files, removed = pseudonymize_upload(
        original
        | {
            "report.txt": (
                "text/plain",
                "Mme Camille Exemple. Le patient présente un rythme sinusal.".encode(),
            ),
        }
    )
    assert files["ecg.csv"] == original["ecg.csv"]
    assert files["report.txt"][1].decode() == (
        "Mme [ANONYMISÉ]. Le patient présente un rythme sinusal."
    )
    assert removed == {"report_identifiers"}
    assert pseudonymize_upload(original) == (original, set())


@pytest.mark.parametrize("name", ["source.csv", "source.txt", "ecg.hea"])
def test_unexpected_upload_files_are_refused(name: str) -> None:
    with pytest.raises(ValueError, match="Fichiers du cas invalides"):
        pseudonymize_upload(
            {"ecg.csv": ("text/csv", b"signal-public"), name: ("text/plain", b"")}
        )
