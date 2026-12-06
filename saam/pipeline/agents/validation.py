"""T3.11 : évaluation des règles R1–R5 et du lexique FR/DE/EN."""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Any

import yaml  # type: ignore[import-untyped]

from saam.cases import CaseService
from saam.pipeline.graph import AgentOutput, CaseState
from saam.registry.validation import validation_config
from saam.traceability import ArtifactReader, TraceabilityTool, json_file
from saam.verification.service import CaseVerifier

ANCESTORS = ("ingestion", "preparation", "features", "prediction")
LEXICON = Path(__file__).resolve().parents[3] / "config" / "lexicon.yaml"


def normalize(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text.casefold())
    return "".join(char for char in plain if not unicodedata.combining(char))


def expected_classes(report: str, lexicon: dict[str, list[str]]) -> set[str]:
    text = normalize(report)
    return {
        label
        for label, terms in lexicon.items()
        if any(
            re.search(r"(?<!\w)" + re.escape(normalize(term)) + r"(?!\w)", text)
            for term in terms
        )
    }


def evaluate_rules(
    *,
    predicted_class: str,
    confidence: float,
    quality: float,
    conf_high: float,
    quality_min: float,
    expected: set[str],
    present: int,
    verified: int,
) -> tuple[str, list[dict[str, Any]]]:
    checks = (
        ("R1", confidence >= conf_high, confidence, conf_high),
        ("R2", quality >= quality_min, quality, quality_min),
        (
            "R3",
            predicted_class in expected if expected else None,
            sorted(expected),
            None,
        ),
        ("R4", present == 4, present, 4),
        ("R5", verified == 4, verified, 4),
    )
    rules = [
        {
            "rule_id": rule_id,
            "status": "non_applicable" if ok is None else "ok" if ok else "echec",
            "value": value,
            "threshold": threshold,
        }
        for rule_id, ok, value, threshold in checks
    ]
    if any(row["status"] == "echec" for row in rules[3:]):
        return "rejete", rules
    if any(row["status"] == "echec" for row in rules[:3]):
        return "revision_requise", rules
    return "accepte", rules


def validation_agent(
    _step: str,
    state: CaseState,
    files: dict[str, tuple[str, bytes]],
    *,
    cases: CaseService,
    trace: TraceabilityTool,
) -> AgentOutput:
    with cases.connect() as db:
        case = cases.get_case(state["case_id"], db=db)
        config_id = (
            str(case["validation_config_id"]) if case["validation_config_id"] else None
        )
        config = validation_config(db, config_id)
    lexicon = yaml.safe_load(LEXICON.read_text(encoding="utf-8"))
    if lexicon["version"] != config["lexicon_version"]:
        raise ValueError("Version du lexique de validation indisponible.")
    ids = state["artifacts"]
    prediction = json.loads(files["prediction.json"][1])
    verifier = CaseVerifier(cases, ArtifactReader(trace.store), trace.ledger)
    status = {
        item.artifact_id: item.status for item in verifier.verify_case(state["case_id"])
    }
    selected = [status.get(ids[step]) for step in ANCESTORS]
    present = sum(value is not None and value != "manquant" for value in selected)
    verified = selected.count("valide")
    quality = 0.0
    report = ""
    if status.get(ids["preparation"]) == "valide":
        quality = float(
            trace.read_manifest(ids["preparation"])["metadata"]["quality_score"]
        )
    if status.get(ids["ingestion"]) == "valide":
        try:
            report = trace.read(ids["ingestion"], "report.txt").decode()
        except FileNotFoundError:
            pass
    decision, rules = evaluate_rules(
        predicted_class=prediction["predicted_class"],
        confidence=prediction["confidence"],
        quality=quality,
        conf_high=float(config["conf_high"]),
        quality_min=float(config["quality_min"]),
        expected=expected_classes(report, lexicon["classes"]),
        present=present,
        verified=verified,
    )
    version = config["version"]
    return AgentOutput(
        files=(
            json_file(
                "validation.json",
                {
                    "decision": decision,
                    "rules": rules,
                    "validation_config_version": version,
                    "lexicon_version": lexicon["version"],
                },
            ),
        ),
        metadata={"validation_config_version": version},
        decision=decision,
        reason="intégrité" if decision == "rejete" else None,
    )
