"""Pseudonymisation du dépôt d'un cas et des entrées de l'agent d'ingestion."""

from __future__ import annotations

import re

from saam.hashing import canonical_text

ECG_LEADS = ("I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6")
_LEAD_NAMES = {lead.upper(): lead for lead in ECG_LEADS}
ANONYMIZED = "[ANONYMISÉ]"
REMOVED_FIELDS = frozenset(
    {
        "wfdb_record_name",
        "wfdb_record_metadata",
        "wfdb_signal_filenames",
        "wfdb_signal_metadata",
        "wfdb_comments",
        "report_identifiers",
    }
)

_NAME_LABELS = r"patient(?:[ -]name)?|nom(?: du patient)?|name|pr[ée]nom|patientenname"
_IDENTITY_FIELDS = re.compile(
    rf"(?i)\b(?P<label>{_NAME_LABELS}|date of birth|date de naissance|dob|"
    r"patient[ -]id|identifiant patient|geburtsdatum|patienten-id)[ \t]*[:=][ \t]*"
    r"(?P<value>[^\r\n,;]+)"
)
_NAME_LABEL = re.compile(rf"(?:{_NAME_LABELS})", re.IGNORECASE)
_NAME = r"[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ'’-]+(?:[ \t]+[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ'’-]+){1,2}"
_LABELLED_NAME = re.compile(_NAME, re.IGNORECASE)
_CONTEXTUAL_NAME = re.compile(
    r"\b(?i:dr\.?|doctor|mr\.?|mrs\.?|ms\.?|miss|mme?\.?|monsieur|madame|"
    r"(?:le |la )?patient(?:e)?(?: is| est)?)"
    rf"[ \t]+(?P<name>{_NAME})\b"
)
_DATES = re.compile(
    r"\b(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b"
)

_WFDB_FORMAT = re.compile(r"[0-9]+(?:x[0-9]+)?(?::[+-]?[0-9]+)?(?:\+[0-9]+)?")
_WFDB_GAIN = re.compile(
    r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?"
    r"(?:\([+-]?[0-9]+\))?(?:/(?:[uµμm]?V))?",
    re.IGNORECASE,
)
_WFDB_INTEGER = re.compile(r"[+-]?[0-9]+")


def _identified_names(text: str) -> set[str]:
    return {
        name
        for match in _IDENTITY_FIELDS.finditer(text)
        if _NAME_LABEL.fullmatch(match["label"])
        and _LABELLED_NAME.fullmatch(name := match["value"].strip())
    } | {match["name"] for match in _CONTEXTUAL_NAME.finditer(text)}


def _redact_report(text: str, header_names: set[str]) -> str:
    names = header_names | _identified_names(text)
    text = _IDENTITY_FIELDS.sub(lambda match: f"{match['label']}: {ANONYMIZED}", text)
    for name in sorted(names, key=lambda value: (-len(value), value)):
        text = re.sub(rf"(?<!\w){re.escape(name)}(?!\w)", ANONYMIZED, text, flags=re.I)
    return _DATES.sub(ANONYMIZED, text)


def _wfdb_signal(line: str) -> tuple[str, set[str]]:
    fields = line.split()
    if len(fields) < 2 or not _WFDB_FORMAT.fullmatch(fields[1]):
        raise ValueError("Description de signal WFDB invalide.")
    removed = {"wfdb_signal_filenames"} if fields[0] != "ecg.dat" else set()
    output = ["ecg.dat", fields[1]]
    index = 2
    if len(fields) > index and _WFDB_GAIN.fullmatch(fields[index]):
        output.append(fields[index])
        index += 1
        while index < min(8, len(fields)) and _WFDB_INTEGER.fullmatch(fields[index]):
            output.append(fields[index])
            index += 1
    if index < len(fields) and (lead := _LEAD_NAMES.get(fields[index].upper())):
        output.append(lead)
        index += 1
    if index < len(fields):
        removed.add("wfdb_signal_metadata")
    return " ".join(output), removed


def _wfdb_header(data: bytes) -> tuple[bytes, set[str], set[str]]:
    lines = data.decode("utf-8-sig").splitlines()
    if len(lines) < 13:
        raise ValueError("En-tête WFDB incomplet.")
    fields = lines[0].split()
    if len(fields) < 4 or fields[1] != "12":
        raise ValueError("En-tête WFDB invalide.")
    frequency = float(fields[2].split("/")[0].split("(")[0])
    if not 50 <= frequency <= 10000 or not frequency.is_integer():
        raise ValueError("Fréquence WFDB invalide.")
    samples = int(fields[3])
    output = [f"ecg 12 {int(frequency)} {samples}"]
    removed = set()
    if fields[0] != "ecg":
        removed.add("wfdb_record_name")
    if len(fields) > 4 or fields[2] != str(int(frequency)):
        removed.add("wfdb_record_metadata")
    for line in lines[1:13]:
        signal, signal_fields = _wfdb_signal(line)
        output.append(signal)
        removed.update(signal_fields)
    if any(line.strip() for line in lines[13:]):
        removed.add("wfdb_comments")
    return (
        canonical_text("\n".join(output) + "\n"),
        removed,
        _identified_names("\n".join(lines[13:])),
    )


def pseudonymize_upload(
    files: dict[str, tuple[str, bytes]],
) -> tuple[dict[str, tuple[str, bytes]], set[str]]:
    """Garde uniquement les fichiers prévus pour l'artefact original."""
    data_files = files.keys() - {"report.txt"}
    if data_files not in ({"ecg.csv"}, {"ecg.hea", "ecg.dat"}):
        raise ValueError("Fichiers du cas invalides.")
    sanitized = dict(files)
    removed: set[str] = set()
    header_names: set[str] = set()
    if "ecg.hea" in sanitized:
        header, removed, header_names = _wfdb_header(sanitized["ecg.hea"][1])
        sanitized["ecg.hea"] = ("text/plain", header)
    if "report.txt" in sanitized:
        original = sanitized["report.txt"][1].decode("utf-8")
        report = _redact_report(original, header_names)
        sanitized["report.txt"] = ("text/plain", canonical_text(report))
        if report != original:
            removed.add("report_identifiers")
    return sanitized, removed
