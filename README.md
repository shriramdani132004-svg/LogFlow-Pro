# LogFlow Pro

**Application log analytics, ETL and explainable anomaly detection**

[Open live reviewer demo](https://logflow-observability.humanebull64.chatgpt.site) · [Architecture](docs/architecture.md) · [Original pipeline documentation](docs/original-readme.md) · [Verification](docs/pro-verification.md)

LogFlow ingests and validates pipe-delimited application logs, removes duplicate records, loads structured events into PostgreSQL, computes SQL analytics, and detects anomalous events with Isolation Forest. The new observability dashboard is a separate interactive showcase that generates synthetic request traffic each second and performs genuine browser-side inference from a fitted model.

## What the reviewer can explore

- Live events ingested, P95 latency, server error rate, and anomaly count calculated from simulated request records.
- Rolling throughput and latency charts, six-service health, log exploration, event details, filtering and CSV export.
- A simulated payments incident that changes the generated telemetry.
- Model lab: 48 isolation trees trained on 1,800 reproducible synthetic baseline requests, serialized and evaluated in JavaScript. Scores checked against Python scikit-learn.
- Local-only FastAPI ETL workbench that calls the **original Python parser, validator, deduplicator and batch Isolation Forest implementation**, with valid/malformed/duplicate counts and scored rows.

## Architecture

```text
Synthetic reviewer demo ── exported sklearn trees ── browser inference

Raw log batch ── parser ── validation ── pandas deduplication
                                      └── PostgreSQL batch loading
                                            ├── 13 SQL analyses
                                            ├── Isolation Forest + rule signals
                                            └── operational & quality reports

Local FastAPI workbench ── original parser/validation/ML ── in-memory results
```

## Quick start (Windows)

### Option 1: reviewer demo without infrastructure

Open the public link above or start the bundled demo:

```cmd
cd browser-demo
npm start
```

Open http://localhost:4173 (requires Python 3; npm is only the command launcher).

### Option 2: Python local ETL workbench

From the project root:

```cmd
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.workbench:app --host 127.0.0.1 --port 8000
```

- Dashboard: http://localhost:8000
- Local ETL workbench: http://localhost:8000/workbench
- API docs: http://localhost:8000/docs

Choose **Load sample batch**, then **Run original ETL**. No PostgreSQL is required for this in-memory mode. Keep the API local and avoid sensitive production logs.

### Option 3: PostgreSQL and full batch pipeline with Docker Desktop

```cmd
powershell -NoProfile -ExecutionPolicy Bypass -File setup-local.ps1
```

The script creates an ignored .env containing a random local database password and starts PostgreSQL and the workbench. Once running:

```cmd
docker compose exec app python run.py generate --records 1000
docker compose exec app python run.py process
docker compose exec app python run.py db-init
docker compose exec app python run.py db-load
docker compose exec app python run.py analyze
docker compose exec app python run.py detect
docker compose exec app python run.py report
```

Stop with `docker compose down`. The original Streamlit dashboard and manual setup are described in [original README](docs/original-readme.md).

## Verification

- 335 existing Python tests passed against a fresh PostgreSQL 16 database.
- 3 new FastAPI workbench tests passed.
- 4 browser model tests passed, including score parity against scikit-learn.
- Real batch pipeline: 1,000 generated logs, 1,000 initial inserts, zero inserts and 1,000 recognized duplicates on the repeated load. SQL analytics, Isolation Forest and report generation completed.
- Interactive browser checks: live dashboard, incident simulation, pause, service filter, log details, and model lab.

See [verification notes](docs/pro-verification.md). Docker and the remote GitHub Actions run are not verified in the local test environment.

## Model transparency

The **public browser demo** and original **Python batch model** are separate fitted models. The public model uses synthetic data and three numeric features (log latency, HTTP status family, severity); the original Python model uses the broader configured feature set on PostgreSQL or the local batch. Neither is a production threat detection service. The 5% contamination parameter is not an accuracy metric, and no accuracy claim is made. Local workbench requests are processed in memory and do not persist records. Use the original CLI for database loading.

## Repository layout

- `app/` — original Python pipeline, plus local FastAPI endpoint
- `sql/` — PostgreSQL schema and analytics
- `dashboard.py` — original Streamlit dashboard
- `dashboard_v2/` — local ETL workbench and reproducible model export
- `browser-demo/` — standalone dashboard, model, and tests
- `tests/` — original and new Python tests
- `docs/` — architecture, pipeline documentation and verification
