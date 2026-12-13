import csv
import os
import sqlite3
import json
import subprocess
import sys
import threading
import uuid
import re
from datetime import datetime, timezone
from pathlib import Path

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

ROOT = Path(__file__).resolve().parents[1]
AGENT_SCRIPT = ROOT / "code" / "main.py"
OUTPUT_FILE = ROOT / "output.csv"
DATASET_FILE = ROOT / "dataset" / "marketing_requests.csv"

app = FastAPI(title="Orchestrate Agent API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        *[
            origin.strip()
            for origin in os.getenv("CORS_ORIGINS", "").split(",")
            if origin.strip()
        ],
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


RUN_DB = ROOT / "orchestrate_runs.sqlite3"
EVALUATOR_SCRIPT = ROOT / "code" / "evaluation" / "main.py"
EVALUATION_REPORT = ROOT / "code" / "evaluation" / "evaluation.md"
USAGE_REPORT = ROOT / "code" / "evaluation" / "usage_report.md"

runs = {}
active_run_id = None
run_lock = threading.Lock()


def init_run_db():
    with sqlite3.connect(RUN_DB) as con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS agent_runs (
                run_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                status TEXT NOT NULL,
                payload_json TEXT NOT NULL
            )
        """)
        con.commit()


def persist_run(run):
    payload = json.dumps(run, ensure_ascii=False)
    with sqlite3.connect(RUN_DB) as con:
        con.execute("""
            INSERT OR REPLACE INTO agent_runs
            (run_id, created_at, status, payload_json)
            VALUES (?, ?, ?, ?)
        """, (
            run["run_id"],
            run.get("created_at") or datetime.now(timezone.utc).isoformat(),
            run.get("status", "unknown"),
            payload,
        ))
        con.commit()


def restore_runs():
    global runs
    init_run_db()

    with sqlite3.connect(RUN_DB) as con:
        rows = con.execute(
            "SELECT payload_json FROM agent_runs ORDER BY created_at"
        ).fetchall()

    for (payload,) in rows:
        try:
            run = json.loads(payload)
            if run.get("status") in ("queued", "running"):
                run["status"] = "failed"
                run["error"] = "Backend restarted before this execution finished."
                run["completed_at"] = datetime.now(timezone.utc).isoformat()
                persist_run(run)
            runs[run["run_id"]] = run
        except (ValueError, TypeError, KeyError):
            continue


restore_runs()


def read_evaluation_report():
    if not EVALUATION_REPORT.exists():
        return {
            "available": False,
            "message": "No evaluation report found. Run the evaluator first.",
            "cases": [],
            "usage_report": (
                USAGE_REPORT.read_text(encoding="utf-8")
                if USAGE_REPORT.exists() else ""
            ),
        }

    report = EVALUATION_REPORT.read_text(encoding="utf-8")
    usage = (
        USAGE_REPORT.read_text(encoding="utf-8")
        if USAGE_REPORT.exists() else ""
    )

    def extract(pattern):
        match = re.search(pattern, report)
        return int(match.group(1)) if match else 0

    cases = []
    for line in report.splitlines():
        if not line.startswith("|"):
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) >= 4 and cells[0] not in ("Case ID", "---"):
            if cells[0].startswith("case_"):
                cases.append({
                    "case_id": cells[0],
                    "verdict": cells[1],
                    "checks": cells[2],
                    "details": " | ".join(cells[3:]),
                })

    passed = sum(c["verdict"].startswith("PASS") for c in cases)
    review = sum(c["verdict"] == "REVIEW" for c in cases)
    failed = sum(c["verdict"].startswith("FAIL") for c in cases)

    return {
        "available": True,
        "input_requests": extract(r"- Input requests:\s*(\d+)"),
        "output_rows": extract(r"- Output rows:\s*(\d+)"),
        "sample_matches": (
            re.search(r"- Exact sample matches:\s*([^\n]+)", report).group(1)
            if re.search(r"- Exact sample matches:\s*([^\n]+)", report)
            else "Not reported"
        ),
        "passed": passed,
        "review": review,
        "failed": failed,
        "cases": cases,
        "report": report,
        "usage_report": usage,
    }


def read_results():
    if not OUTPUT_FILE.exists():
        raise RuntimeError("Agent did not generate output.csv")

    required_fields = [
        "case_id",
        "allocations_json",
        "decision_metrics_json",
        "creative_recommendations_json",
        "comparisons_json",
        "evidence_refs_json",
        "unallocated_budget_usd",
        "rationale",
    ]

    results = []
    seen_case_ids = set()

    with OUTPUT_FILE.open("r", encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)

        missing_fields = [
            field for field in required_fields
            if field not in (reader.fieldnames or [])
        ]
        if missing_fields:
            raise RuntimeError(
                "output.csv is missing required columns: "
                + ", ".join(missing_fields)
            )

        for line_number, row in enumerate(reader, start=2):
            case_id = (row.get("case_id") or "").strip()

            if not case_id:
                raise RuntimeError(
                    f"Missing case_id in output.csv row {line_number}"
                )

            if case_id in seen_case_ids:
                raise RuntimeError(
                    f"Duplicate case_id '{case_id}' in output.csv"
                )
            seen_case_ids.add(case_id)

            for field in [
                "allocations_json",
                "decision_metrics_json",
                "creative_recommendations_json",
                "comparisons_json",
                "evidence_refs_json",
            ]:
                raw_value = row.get(field)

                if not raw_value:
                    row[field] = []
                    continue

                try:
                    parsed = json.loads(raw_value)
                except (json.JSONDecodeError, TypeError) as error:
                    raise RuntimeError(
                        f"Invalid JSON in {field}, case {case_id}, "
                        f"row {line_number}: {error}"
                    ) from error

                if not isinstance(parsed, list):
                    raise RuntimeError(
                        f"{field} must contain a JSON array "
                        f"for case {case_id}"
                    )

                row[field] = parsed

            raw_budget = row.get("unallocated_budget_usd")
            try:
                budget = float(raw_budget) if raw_budget else 0.0
            except (ValueError, TypeError) as error:
                raise RuntimeError(
                    f"Invalid unallocated budget for case {case_id}"
                ) from error

            if not __import__("math").isfinite(budget):
                raise RuntimeError(
                    f"Non-finite unallocated budget for case {case_id}"
                )

            row["unallocated_budget_usd"] = budget
            results.append(row)

    return results


def execute_agent(run_id):
    global active_run_id

    run = runs[run_id]
    run["status"] = "running"
    run["started_at"] = datetime.now(timezone.utc).isoformat()
    persist_run(run)

    try:
        process = subprocess.run(
            [sys.executable, str(AGENT_SCRIPT)],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=900,
            check=False,
        )

        run["stdout"] = process.stdout
        run["stderr"] = process.stderr
        run["return_code"] = process.returncode

        if process.returncode != 0:
            raise RuntimeError(
                process.stderr.strip() or "Agent execution failed"
            )

        results = read_results()

        allocations_count = sum(
            len(row["allocations_json"]) for row in results
        )
        evidence_count = sum(
            len(row["evidence_refs_json"]) for row in results
        )
        creative_count = sum(
            len(row["creative_recommendations_json"]) for row in results
        )
        comparison_count = sum(
            len(row["comparisons_json"]) for row in results
        )

        run["results"] = results
        run["summary"] = {
            "processed_cases": len(results),
            "allocation_records": allocations_count,
            "evidence_references": evidence_count,
            "creative_recommendations": creative_count,
            "comparisons": comparison_count,
            "unallocated_budget_usd": round(
                sum(row["unallocated_budget_usd"] for row in results), 2
            ),
        }
        run["status"] = "completed"

    except Exception as error:
        run["status"] = "failed"
        run["error"] = str(error)

    finally:
        run["completed_at"] = datetime.now(timezone.utc).isoformat()
        persist_run(run)

        with run_lock:
            if active_run_id == run_id:
                active_run_id = None


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "Orchestrate Agent API",
    }


@app.post("/api/agent/run", status_code=202)
def start_agent(background_tasks: BackgroundTasks):
    global active_run_id

    if not AGENT_SCRIPT.exists():
        raise HTTPException(500, "Agent script not found")

    if not DATASET_FILE.exists():
        raise HTTPException(500, "Marketing requests dataset not found")

    with run_lock:
        if active_run_id is not None:
            raise HTTPException(
                409,
                "An agent execution is already running",
            )

        run_id = str(uuid.uuid4())

        runs[run_id] = {
            "run_id": run_id,
            "status": "queued",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "results": None,
            "summary": None,
        }

        active_run_id = run_id
        persist_run(runs[run_id])

    background_tasks.add_task(execute_agent, run_id)

    return {
        "run_id": run_id,
        "status": "queued",
        "message": "Agent execution has been queued.",
    }


@app.get("/api/agent/status/{run_id}")
def agent_status(run_id: str):
    run = runs.get(run_id)

    if not run:
        raise HTTPException(404, "Execution not found")

    return {
        "run_id": run["run_id"],
        "status": run["status"],
        "created_at": run["created_at"],
        "started_at": run.get("started_at"),
        "completed_at": run.get("completed_at"),
        "summary": run.get("summary"),
        "error": run.get("error"),
        "stdout": run.get("stdout"),
        "stderr": run.get("stderr"),
        "return_code": run.get("return_code"),
    }


@app.get("/api/agent/results/{run_id}")
def agent_results(
    run_id: str,
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    run = runs.get(run_id)

    if not run:
        raise HTTPException(404, "Execution not found")

    if run["status"] != "completed":
        raise HTTPException(409, "Execution is not completed")

    results = run["results"]

    return {
        "run_id": run_id,
        "total": len(results),
        "limit": limit,
        "offset": offset,
        "results": results[offset:offset + limit],
    }


@app.get("/api/agent/history")
def get_agent_history(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    ordered = sorted(
        runs.values(),
        key=lambda item: item.get("created_at", ""),
        reverse=True,
    )

    records = []
    for run in ordered[offset:offset + limit]:
        records.append({
            "run_id": run["run_id"],
            "status": run.get("status"),
            "created_at": run.get("created_at"),
            "started_at": run.get("started_at"),
            "completed_at": run.get("completed_at"),
            "summary": run.get("summary"),
            "error": run.get("error"),
            "return_code": run.get("return_code"),
        })

    return {
        "total": len(ordered),
        "limit": limit,
        "offset": offset,
        "runs": records,
    }


@app.get("/api/evaluation")
def get_evaluation():
    return read_evaluation_report()


@app.post("/api/evaluation/run")
def run_evaluation():
    if not EVALUATOR_SCRIPT.exists():
        raise HTTPException(500, "Evaluation script not found")

    if not OUTPUT_FILE.exists():
        raise HTTPException(409, "Run the agent before evaluating its output")

    try:
        process = subprocess.run(
            [sys.executable, str(EVALUATOR_SCRIPT)],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=900,
            check=False,
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "Evaluation timed out after 15 minutes")

    if process.returncode != 0:
        raise HTTPException(
            500,
            process.stderr.strip() or "Evaluation failed",
        )

    result = read_evaluation_report()
    result["execution_output"] = process.stdout
    return result




@app.get("/api/settings/info")
def get_settings_info():
    evaluation_dir = ROOT / "code" / "evaluation"
    files = {
        "Dataset": DATASET_FILE,
        "Output CSV": OUTPUT_FILE,
        "Run History Database": RUN_DB,
        "Evaluation Report": evaluation_dir / "evaluation.md",
        "Usage Report": evaluation_dir / "usage_report.md",
    }

    sources = []
    for label, path in files.items():
        exists = path.is_file()
        sources.append({
            "name": label,
            "exists": exists,
            "path": str(path),
            "size_bytes": path.stat().st_size if exists else 0,
        })

    return {
        "service": "Orchestrate Agent API",
        "processing": "Local Python and SQLite",
        "database": str(RUN_DB),
        "database_exists": RUN_DB.is_file(),
        "sources": sources,
    }

@app.get("/api/experiments")
def get_experiments():
    database_dir = ROOT / "dataset"

    def read_table(database, table):
        connection = sqlite3.connect(database_dir / database)
        connection.row_factory = sqlite3.Row
        try:
            return [
                dict(row)
                for row in connection.execute(f"SELECT * FROM {table}").fetchall()
            ]
        finally:
            connection.close()

    tests = read_table("ab_tests.sqlite", "ab_tests")
    deliveries = read_table("delivery_report.sqlite", "delivery_report")
    ads = read_table("ads.sqlite", "ads")
    outcomes = read_table("outcome_reports.sqlite", "outcome_reports")
    secondary = read_table("secondary_reports.sqlite", "secondary_reports")

    delivery_map = {row["delivery_id"]: row for row in deliveries}
    ad_map = {row["ad_id"]: row for row in ads}

    outcome_map = {}
    for row in outcomes:
        outcome_map.setdefault(row["delivery_id"], []).append(row)

    secondary_map = {}
    for row in secondary:
        secondary_map.setdefault(row["delivery_id"], []).append(row)

    comparisons = {}

    for test in tests:
        comparison_id = test["comparison_id"]
        delivery_id = test["delivery_id"]

        if comparison_id not in comparisons:
            comparisons[comparison_id] = {
                "comparison_id": comparison_id,
                "arms": []
            }

        comparisons[comparison_id]["arms"].append({
            "arm_id": test["arm_id"],
            "delivery_id": delivery_id,
            "assignment_method": test["assignment_method"],
            "changed_element": test["changed_element"],
            "held_fixed": test["held_fixed"],
            "reported_on": test["reported_on"],
            "delivery": delivery_map.get(delivery_id),
            "ad_catalog": ad_map.get(
                (delivery_map.get(delivery_id) or {}).get("ad_id")
            ),
            "outcomes": outcome_map.get(delivery_id, []),
            "secondary_metrics": secondary_map.get(delivery_id, [])
        })

    results = sorted(
        comparisons.values(),
        key=lambda item: item["comparison_id"]
    )

    return {
        "total_experiments": len(results),
        "total_arms": len(tests),
        "experiments": results
    }

# CREATIVE ENDPOINT TEST

# CREATIVE ENDPOINT TEST

@app.get("/api/creatives")
def get_creatives():
    database_dir = ROOT / "dataset"

    def read_table(database, table):
        with sqlite3.connect(database_dir / database) as con:
            con.row_factory = sqlite3.Row
            return [dict(r) for r in con.execute(f"SELECT * FROM {table}")]

    try:
        ads = read_table("ads.sqlite", "ads")
        deliveries = read_table("delivery_report.sqlite", "delivery_report")
        segments = read_table("video_segment_metrics.sqlite", "video_segment_metrics")
    except (sqlite3.Error, OSError) as error:
        raise HTTPException(500, str(error))

    delivery_map = {}
    for d in deliveries:
        delivery_map.setdefault(d["ad_id"], []).append(d)

    segment_map = {}
    for s in segments:
        segment_map.setdefault(s["delivery_id"], []).append(s)

    results = []
    for ad in ads:
        rows = delivery_map.get(ad["ad_id"], [])
        impressions = sum(int(r["impressions"] or 0) for r in rows)
        clicks = sum(int(r["clicks"] or 0) for r in rows)

        results.append({
            **ad,
            "delivery_count": len(rows),
            "impressions": impressions,
            "clicks": clicks,
            "ctr": round(clicks * 100 / impressions, 2) if impressions else None,
            "interactions": sum(int(r["interactions"] or 0) for r in rows),
            "spend_usd": round(sum(float(r["spend_usd"] or 0) for r in rows), 2),
            "deliveries": [
                {**r, "video_segments": segment_map.get(r["delivery_id"], [])}
                for r in rows
            ]
        })

    recommendations = []
    if OUTPUT_FILE.exists():
        with OUTPUT_FILE.open("r", encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                try:
                    items = json.loads(row.get("creative_recommendations_json") or "[]")
                except (json.JSONDecodeError, TypeError):
                    items = []
                if isinstance(items, list):
                    recommendations.extend(
                        {**item, "case_id": row.get("case_id")}
                        for item in items if isinstance(item, dict)
                    )

    return {
        "total_ads": len(results),
        "total_deliveries": len(deliveries),
        "total_recommendations": len(recommendations),
        "ads": results,
        "recommendations": recommendations
    }

# EVIDENCE VIEWER ENDPOINT

@app.get("/api/evidence")
def get_evidence(
    case_id: str = "",
    source_type: str = "",
    search: str = "",
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0)
):
    database_dir = ROOT / "dataset"

    database_tables = {
        "scope": ("case_scopes.sqlite", "case_scopes", "scope_id"),
        "ad-limit": ("ad_limits.sqlite", "ad_limits", "limit_id"),
        "outcome-report": ("outcome_reports.sqlite", "outcome_reports", "report_id"),
        "secondary-report": ("secondary_reports.sqlite", "secondary_reports", "report_id"),
        "ab-test": ("ab_tests.sqlite", "ab_tests", "comparison_id"),
        "delivery": ("delivery_report.sqlite", "delivery_report", "delivery_id"),
        "video-segment": ("video_segment_metrics.sqlite", "video_segment_metrics", "segment_report_id"),
    }

    try:
        source_maps = {}

        for kind, (database, table, key) in database_tables.items():
            with sqlite3.connect(database_dir / database) as con:
                con.row_factory = sqlite3.Row
                records = [
                    dict(row)
                    for row in con.execute(f"SELECT * FROM {table}")
                ]

            grouped = {}
            for record in records:
                grouped.setdefault(record[key], []).append(record)

            source_maps[kind] = grouped

        with (database_dir / "marketing_requests.csv").open(
            "r", encoding="utf-8-sig", newline=""
        ) as f:
            cases = {
                row["case_id"]: row
                for row in csv.DictReader(f)
            }

        ads = {}
        with sqlite3.connect(database_dir / "ads.sqlite") as con:
            con.row_factory = sqlite3.Row
            ads = {
                row["ad_id"]: dict(row)
                for row in con.execute("SELECT * FROM ads")
            }

        deliveries = source_maps["delivery"]

        if OUTPUT_FILE.exists():
            with OUTPUT_FILE.open(
                "r", encoding="utf-8-sig", newline=""
            ) as f:
                output_rows = list(csv.DictReader(f))
        else:
            output_rows = []

    except (sqlite3.Error, OSError, KeyError) as error:
        raise HTTPException(500, str(error))

    references = []

    for row in output_rows:
        current_case = row.get("case_id", "")

        if case_id and current_case.lower() != case_id.lower():
            continue

        try:
            refs = json.loads(row.get("evidence_refs_json") or "[]")
        except (json.JSONDecodeError, TypeError):
            refs = []

        for ref in refs:
            source_id = ref.get("source_id", "")
            kind = source_id.rsplit("_", 1)[0]

            if source_type and kind != source_type:
                continue

            record_id = source_id
            records = []

            if kind == "case":
                records = [cases[record_id]] if record_id in cases else []
            elif kind in source_maps:
                records = source_maps[kind].get(record_id, [])

            resolved = []

            for record in records:
                item = dict(record)

                if kind == "delivery":
                    item["ad_catalog"] = ads.get(item.get("ad_id"))

                if kind == "video-segment":
                    delivery_id = item.get("delivery_id")
                    delivery_rows = deliveries.get(delivery_id, [])
                    item["delivery"] = delivery_rows[0] if delivery_rows else None

                resolved.append(item)

            entry = {
                "case_id": current_case,
                "source_id": source_id,
                "source_type": kind,
                "detail": ref.get("detail", ""),
                "resolved": bool(resolved),
                "records": resolved
            }

            searchable = json.dumps(entry, ensure_ascii=False).lower()
            if search and search.lower() not in searchable:
                continue

            references.append(entry)

    references.sort(key=lambda item: (item["case_id"], item["source_id"]))

    return {
        "total_cases": len(output_rows),
        "total_references": len(references),
        "limit": limit,
        "offset": offset,
        "references": references[offset:offset + limit]
    }

