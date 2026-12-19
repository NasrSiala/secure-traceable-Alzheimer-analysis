"""FM-04 et FM-06 : erreurs visibles puis reprise après rétablissement."""

from __future__ import annotations

import psycopg
import pytest

from tests.api.test_cases_create import headers
from tests.api.test_history import MESSAGE as HISTORY_UNAVAILABLE

pytest_plugins = ("tests.api.test_cases_create", "tests.api.test_history")

pytestmark = pytest.mark.fabric


def test_gateway_outage_shows_app_flow_message_then_history_recovers(
    history_client,
) -> None:
    setup = history_client
    setup["mode"] = "connect"
    response = setup["client"].get(
        f"/api/v1/cases/{setup['id']}/history", headers=setup["headers"]
    )
    assert response.status_code == 502
    assert response.json()["error"]["message"] == HISTORY_UNAVAILABLE

    setup["mode"] = None
    recovered = setup["client"].get(
        f"/api/v1/cases/{setup['id']}/history", headers=setup["headers"]
    )
    assert recovered.status_code == 200
    assert len(recovered.json()) == 7


def test_postgres_outage_returns_safe_service_message_then_recovers(
    cases_client, monkeypatch
) -> None:
    client, _, _ = cases_client
    authorization = headers(client)
    original_connect = psycopg.connect

    def unavailable(*_args, **_kwargs):
        raise psycopg.OperationalError("private database detail")

    monkeypatch.setattr(psycopg, "connect", unavailable)
    response = client.get("/api/v1/cases", headers=authorization)
    assert response.status_code == 503
    assert response.json()["error"]["message"] == "Service indisponible. Réessayer."
    assert "private database detail" not in response.text

    monkeypatch.setattr(psycopg, "connect", original_connect)
    recovered = client.get("/api/v1/cases", headers=authorization)
    assert recovered.status_code == 200
