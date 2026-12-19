"""Mesurer les budgets de charge T5.4 sur la pile de démonstration."""

from __future__ import annotations

import argparse
import concurrent.futures
import csv
import json
import math
import ssl
import sys
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from hw.host import coverify, demo_step  # noqa: E402
from saam.ledger import LedgerClient  # noqa: E402
from scripts.demo import read_environment  # noqa: E402

PIPELINE_COUNT = 10
VERIFICATION_COUNT = 20
READERS = 5
READS_PER_READER = 100
DEMO_COUNT = 5
POLL_INTERVAL = 2.0
PIPELINE_TIMEOUT = 180.0
BUDGETS_SECONDS = {
    "pipeline": 60.0,
    "verification": 10.0,
    "case_read": 0.300,
    "demo_step": 15.0,
}


@dataclass(frozen=True)
class BenchConfig:
    environment: Mapping[str, str]
    data_dir: Path
    base_url: httpx.URL
    ca_file: Path
    board_case: str
    board_port: str | None
    reader_credentials: tuple[tuple[str, str], ...]


def nearest_rank(samples: Sequence[float], percentile: float) -> float:
    if not samples or isinstance(percentile, bool) or not 0 < percentile <= 100:
        raise ValueError("Échantillons et percentile valide requis.")
    if any(
        isinstance(sample, bool)
        or not isinstance(sample, (int, float))
        or not math.isfinite(sample)
        or sample < 0
        for sample in samples
    ):
        raise ValueError("Les durées doivent être des nombres finis positifs.")
    ordered = sorted(float(sample) for sample in samples)
    rank = math.ceil((percentile / 100) * len(ordered))
    return ordered[max(1, rank) - 1]


def summarize(samples: Sequence[float]) -> dict[str, float]:
    return {
        "p50_seconds": nearest_rank(samples, 50),
        "p95_seconds": nearest_rank(samples, 95),
        "maximum_seconds": max(samples),
    }


def fold10_pairs(
    data_dir: Path, count: int = PIPELINE_COUNT
) -> list[tuple[int, tuple[Path, Path]]]:
    metadata_path = data_dir / "ptbxl_database.csv"
    if not metadata_path.is_file():
        raise FileNotFoundError(f"Métadonnées PTB-XL introuvables : {metadata_path}")
    try:
        with metadata_path.open(encoding="utf-8-sig", newline="") as stream:
            ids_and_stems = {
                int(row["ecg_id"]): row["filename_hr"]
                for row in csv.DictReader(stream)
                if row.get("strat_fold") == "10"
            }
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("Métadonnées PTB-XL fold 10 invalides.") from exc
    if count <= 0 or len(ids_and_stems) < count:
        raise ValueError(f"{count} ECG distincts du fold 10 sont requis.")

    pairs = []
    for ecg_id in sorted(ids_and_stems)[:count]:
        relative = Path(ids_and_stems[ecg_id])
        if relative.is_absolute() or ".." in relative.parts:
            raise ValueError("Chemin PTB-XL invalide.")
        stem = data_dir / relative
        paths = stem.with_suffix(".hea"), stem.with_suffix(".dat")
        if not all(path.is_file() for path in paths):
            raise FileNotFoundError(f"Enregistrement PTB-XL absent : {stem}")
        pairs.append((ecg_id, paths))
    return pairs


def load_config(
    env_file: Path,
    *,
    data_dir: Path | None = None,
    base_url: str | None = None,
    ca_file: Path | None = None,
    board_case: str | None = None,
    board_port: str | None = None,
) -> BenchConfig:
    values = read_environment(env_file)
    dataset = data_dir or Path(
        values.get("PTBXL_ROOT") or ROOT / "ml" / "data" / "ptb-xl" / "1.0.3"
    )
    origin = base_url or (f"https://localhost:{values.get('HTTPS_PORT') or '443'}")
    url = httpx.URL(origin)
    if (
        url.scheme != "https"
        or not url.host
        or url.username
        or url.password
        or url.query
        or url.fragment
    ):
        raise ValueError("Une URL HTTPS de l'API, sans identifiant, est requise.")
    certificate = ca_file or ROOT / "secrets" / "localhost.crt"
    case_ref = board_case or values.get("SAAM_BENCH_CASE", "")
    if not case_ref:
        raise ValueError(
            "Configurer SAAM_BENCH_CASE ou fournir --board-case avec des vecteurs exportés."
        )
    readers = []
    for index in range(1, READERS + 1):
        email = values.get(f"SAAM_BENCH_READER_{index}_EMAIL")
        password = values.get(f"SAAM_BENCH_READER_{index}_PASSWORD")
        if not email or not password:
            raise ValueError(
                f"Configurer les identifiants distincts "
                f"SAAM_BENCH_READER_{index}_EMAIL/PASSWORD."
            )
        readers.append((email, password))
    if len({email.strip().lower() for email, _ in readers}) != READERS:
        raise ValueError(
            "Les cinq lecteurs du banc doivent être des comptes distincts."
        )
    if not case_ref.startswith("CASE-"):
        case_ref = "CASE-" + case_ref
    coverify.load_case_vectors(case_ref)
    return BenchConfig(
        values,
        dataset,
        url,
        certificate,
        case_ref,
        board_port or values.get("SAAM_ZYBO_PORT"),
        tuple(readers),
    )


def authenticate(
    client: httpx.Client, environment: Mapping[str, str], role: str
) -> dict[str, str]:
    prefix = f"SEED_{role.upper()}_"
    email = environment.get(prefix + "EMAIL")
    password = environment.get(prefix + "PASSWORD")
    if not email or not password:
        raise ValueError(
            f"Configurer les identifiants de démonstration du rôle {role}."
        )
    return authenticate_credentials(client, email, password, role)


def authenticate_credentials(
    client: httpx.Client, email: str, password: str, label: str
) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )
    if response.status_code != 200:
        raise ValueError(
            f"Connexion du lecteur {label} refusée (HTTP {response.status_code})."
        )
    token = response.json().get("access_token")
    if not isinstance(token, str) or not token:
        raise ValueError("Jeton de démonstration non reçu.")
    return {"Authorization": f"Bearer {token}"}


def _json_response(response: httpx.Response, expected_status: int) -> dict[str, Any]:
    if response.status_code != expected_status:
        raise ValueError(f"API en erreur (HTTP {response.status_code}).")
    payload = response.json()
    if not isinstance(payload, dict):
        raise ValueError("Réponse inattendue de l'API.")
    return payload


def create_and_wait(
    client: httpx.Client,
    authorization: Mapping[str, str],
    pair: tuple[Path, Path],
    *,
    timeout: float = PIPELINE_TIMEOUT,
    clock: Callable[[], float] = time.monotonic,
    sleep: Callable[[float], None] = time.sleep,
) -> tuple[str, float]:
    started = clock()
    header, signal = pair
    with header.open("rb") as hea, signal.open("rb") as dat:
        created = _json_response(
            client.post(
                "/api/v1/cases",
                headers=dict(authorization),
                files=[
                    ("ecg_files[]", (header.name, hea, "text/plain")),
                    ("ecg_files[]", (signal.name, dat, "application/octet-stream")),
                ],
            ),
            202,
        )
    case_id = created.get("id")
    if not isinstance(case_id, str):
        raise ValueError("Identifiant de cas absent de la réponse.")
    path = f"/api/v1/cases/{case_id}"
    deadline = started + timeout
    while True:
        detail = _json_response(client.get(path, headers=dict(authorization)), 200)
        status = detail.get("status")
        if status == "termine" and detail.get("final_result") is not None:
            return f"CASE-{case_id}", max(0.0, clock() - started)
        if status not in {"en_attente", "en_cours"}:
            message = detail.get("error_message")
            raise ValueError(
                str(message) if isinstance(message, str) else "Le pipeline a échoué."
            )
        remaining = deadline - clock()
        if remaining <= 0:
            raise TimeoutError("Délai dépassé en attendant la fin du pipeline.")
        sleep(min(POLL_INTERVAL, remaining))


def verify_case(
    client: httpx.Client, path: str, authorization: Mapping[str, str]
) -> float:
    started = time.perf_counter()
    result = _json_response(
        client.post(path + "/verifications", headers=dict(authorization)), 201
    )
    elapsed = max(0.0, time.perf_counter() - started)
    if result.get("ledger_reachable") is not True or len(result.get("items", [])) != 7:
        raise ValueError("Vérification incomplète ou registre injoignable.")
    return elapsed


def read_case_batch(
    client: httpx.Client,
    path: str,
    authorization: Mapping[str, str],
    count: int,
) -> list[float]:
    timings = []
    for _ in range(count):
        started = time.perf_counter()
        response = client.get(path, headers=dict(authorization))
        _json_response(response, 200)
        timings.append(max(0.0, time.perf_counter() - started))
    return timings


def measure_reads(
    base_url: httpx.URL,
    tls: ssl.SSLContext,
    path: str,
    authorizations: Sequence[Mapping[str, str]],
) -> list[float]:
    if len(authorizations) != READERS:
        raise ValueError(f"Le banc doit utiliser exactement {READERS} lecteurs.")

    def worker(authorization: Mapping[str, str]) -> list[float]:
        with httpx.Client(
            base_url=base_url,
            verify=tls,
            timeout=35,
            trust_env=False,
        ) as client:
            return read_case_batch(client, path, authorization, READS_PER_READER)

    with concurrent.futures.ThreadPoolExecutor(max_workers=READERS) as pool:
        batches = list(pool.map(worker, authorizations))
    return [duration for batch in batches for duration in batch]


def _metric(samples: Sequence[float], budget: float) -> dict[str, Any]:
    summary = summarize(samples)
    return {
        **summary,
        "sample_count": len(samples),
        "budget_seconds": budget,
        "within_budget": summary["p95_seconds"] <= budget,
    }


def run_benchmark(config: BenchConfig) -> dict[str, Any]:
    pairs = fold10_pairs(config.data_dir)
    tls = ssl.create_default_context(
        cafile=str(config.ca_file) if config.ca_file.is_file() else None
    )
    pipeline_samples: list[float] = []
    with httpx.Client(
        base_url=config.base_url,
        verify=tls,
        timeout=35,
        trust_env=False,
    ) as client:
        operator = authenticate(client, config.environment, "operator")
        auditor = authenticate(client, config.environment, "auditor")
        read_authorizations = [
            authenticate_credentials(client, email, password, str(index))
            for index, (email, password) in enumerate(
                config.reader_credentials, start=1
            )
        ]
        case_refs = []
        for _, pair in pairs:
            case_ref, elapsed = create_and_wait(client, operator, pair)
            case_refs.append(case_ref)
            pipeline_samples.append(elapsed)

        first_case = case_refs[0]
        verification_samples = [
            verify_case(
                client,
                f"/api/v1/cases/{first_case.removeprefix('CASE-')}",
                auditor,
            )
            for _ in range(VERIFICATION_COUNT)
        ]
        read_samples = measure_reads(
            config.base_url,
            tls,
            f"/api/v1/cases/{first_case.removeprefix('CASE-')}",
            read_authorizations,
        )

    vectors = coverify.load_case_vectors(config.board_case)
    demo_samples = []
    with LedgerClient.from_environment("verifier") as ledger:
        for _ in range(DEMO_COUNT):
            started = time.perf_counter()
            with coverify.board_client(config.board_port) as client:
                result = demo_step.run_demo_step(
                    vectors,
                    ledger,
                    client,
                    "prediction",
                    "II",
                    started_at=started,
                )
            if not result["identical"]:
                raise ValueError("L'étape matérielle a produit un écart.")
            demo_samples.append(result["elapsed_seconds"])

    return {
        "measurements": {
            "pipeline": _metric(pipeline_samples, BUDGETS_SECONDS["pipeline"]),
            "verification": _metric(
                verification_samples, BUDGETS_SECONDS["verification"]
            ),
            "case_read": _metric(read_samples, BUDGETS_SECONDS["case_read"]),
            "demo_step": _metric(demo_samples, BUDGETS_SECONDS["demo_step"]),
        },
        "conditions": {
            "pipeline_cases": PIPELINE_COUNT,
            "fold": 10,
            "verifications": VERIFICATION_COUNT,
            "readers": READERS,
            "reads_per_reader": READS_PER_READER,
            "demo_steps": DEMO_COUNT,
            "percentile_method": "nearest-rank",
        },
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env-file", type=Path, default=ROOT / ".env")
    parser.add_argument("--data-dir", type=Path)
    parser.add_argument("--base-url")
    parser.add_argument("--ca-file", type=Path)
    parser.add_argument("--board-case")
    parser.add_argument("--port")
    args = parser.parse_args(argv)
    try:
        config = load_config(
            args.env_file,
            data_dir=args.data_dir,
            base_url=args.base_url,
            ca_file=args.ca_file,
            board_case=args.board_case,
            board_port=args.port,
        )
        result = run_benchmark(config)
    except coverify.BoardUnreachable as error:
        print(str(error), file=sys.stderr)
        return 2
    except (
        FileNotFoundError,
        httpx.HTTPError,
        OSError,
        TimeoutError,
        ValueError,
    ) as error:
        print(str(error), file=sys.stderr)
        return 1
    print(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True))
    return (
        0
        if all(metric["within_budget"] for metric in result["measurements"].values())
        else 1
    )


if __name__ == "__main__":
    raise SystemExit(main())
