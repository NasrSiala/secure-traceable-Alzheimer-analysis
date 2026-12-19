import pytest
import yaml

from saam.pipeline.agents.validation import LEXICON, evaluate_rules, expected_classes


@pytest.mark.parametrize(
    "report", ["Infarctus antérieur", "Myokardinfarkt", "Myocardial infarction"]
)
def test_report_lexicon_detects_same_class_in_three_languages(report):
    lexicon = yaml.safe_load(LEXICON.read_text(encoding="utf-8"))["classes"]
    assert expected_classes(report, lexicon) == {"MI"}
    assert expected_classes("Signal enregistré", lexicon) == set()


@pytest.mark.parametrize(
    ("change", "rule", "status", "decision"),
    [
        ({}, "R1", "ok", "accepte"),
        ({"confidence": 0.69}, "R1", "echec", "revision_requise"),
        ({"quality": 0.89}, "R2", "echec", "revision_requise"),
        ({"expected": {"MI"}}, "R3", "echec", "revision_requise"),
        ({"expected": set()}, "R3", "non_applicable", "accepte"),
        ({"present": 3}, "R4", "echec", "rejete"),
        ({"verified": 3}, "R5", "echec", "rejete"),
    ],
)
def test_each_rule_and_final_decision(change, rule, status, decision):
    args = {
        "predicted_class": "NORM",
        "confidence": 0.70,
        "quality": 0.90,
        "conf_high": 0.70,
        "quality_min": 0.90,
        "expected": {"NORM"},
        "present": 4,
        "verified": 4,
    }
    found, details = evaluate_rules(**(args | change))
    assert found == decision
    assert [row["rule_id"] for row in details] == ["R1", "R2", "R3", "R4", "R5"]
    assert {row["rule_id"]: row["status"] for row in details}[rule] == status
