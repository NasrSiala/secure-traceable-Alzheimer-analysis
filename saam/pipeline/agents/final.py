"""T3.12 : explication de la décision et résultat final en français."""

import json

from saam.pipeline.graph import AgentOutput, CaseState
from saam.traceability import TraceabilityTool, json_file

DECISIONS = {
    "accepte": "Accepté pour le prototype",
    "revision_requise": "Révision requise",
    "rejete": "Rejeté",
}


def explanation_agent(
    _step: str,
    state: CaseState,
    files: dict[str, tuple[str, bytes]],
    *,
    trace: TraceabilityTool,
) -> AgentOutput:
    prediction = json.loads(
        trace.read(state["artifacts"]["prediction"], "prediction.json")
    )
    validation = json.loads(files["validation.json"][1])
    scores = prediction["probabilities"]
    first, second, third = sorted(scores, key=scores.__getitem__, reverse=True)[:3]
    failed = [
        rule["rule_id"] for rule in validation["rules"] if rule["status"] == "echec"
    ]
    checks = (
        "Contrôles non satisfaits " + ", ".join(failed)
        if failed
        else "Tous les contrôles applicables sont satisfaits"
    )
    decision = DECISIONS[validation["decision"]]
    confidence = round(float(scores[first]) * 100)
    text = (
        f"Classe principale {first} avec une confiance de {confidence} %. "
        f"Les deux classes suivantes sont {second} et {third}. "
        f"{checks}. {decision}."
    )
    return AgentOutput(
        files=(
            json_file(
                "explanation.json",
                {
                    "text": text,
                    "top_classes": [first, second, third],
                    "rule_ids": failed,
                },
            ),
        )
    )


def finalization_agent(
    _step: str,
    state: CaseState,
    _files: dict[str, tuple[str, bytes]],
) -> AgentOutput:
    decision = (
        "rejete" if state.get("errors") else state.get("decision", "revision_requise")
    )
    revision = decision == "revision_requise"
    return AgentOutput(
        files=(
            json_file(
                "final_result.json",
                {
                    "decision": decision,
                    "label": DECISIONS[decision],
                    "message": "prototype — pas un diagnostic médical",
                    "reason": state.get("reason"),
                    "revision_required": revision,
                    "reason_codes": state.get("errors", []),
                },
            ),
        ),
        decision=decision,
    )
