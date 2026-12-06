import json
from types import SimpleNamespace

from saam.pipeline.agents.final import explanation_agent, finalization_agent


def test_explanation_and_revision_are_anchorable():
    prediction = {"probabilities": {"NORM": 0.55, "MI": 0.3, "STTC": 0.2}}
    trace = SimpleNamespace(read=lambda *_: json.dumps(prediction).encode())
    rule_output = {
        "decision": "revision_requise",
        "rules": [{"rule_id": "R1", "status": "echec"}],
    }
    explanation = explanation_agent(
        "explanation",
        {"artifacts": {"prediction": "fixture"}},
        {"validation.json": ("application/json", json.dumps(rule_output).encode())},
        trace=trace,
    )
    payload = json.loads(explanation.files[0].data)
    assert payload["top_classes"] == ["NORM", "MI", "STTC"]
    assert payload["rule_ids"] == ["R1"]
    assert payload["text"].count(".") <= 5
    assert "55 %" in payload["text"]
    final = finalization_agent("finalization", {"decision": "revision_requise"}, {})
    assert json.loads(final.files[0].data)["revision_required"] is True


def test_final_rejection_preserves_reason_and_prototype_mention():
    final = finalization_agent(
        "finalization",
        {"errors": ["preparation:AGENT_FAILURE"], "reason": "préparation impossible"},
        {},
    )
    payload = json.loads(final.files[0].data)
    assert payload["decision"] == "rejete"
    assert payload["reason"] == "préparation impossible"
    assert "prototype — pas un diagnostic médical" == payload["message"]
