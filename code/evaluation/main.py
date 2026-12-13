import csv
import json
import math
import sqlite3
from pathlib import Path
from datetime import date, timedelta

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "dataset"
OUTPUT = ROOT / "output.csv"
REQUESTS = DATA / "marketing_requests.csv"
SAMPLE = DATA / "sample_output.csv"
REPORT = Path(__file__).resolve().parent / "evaluation.md"
USAGE = Path(__file__).resolve().parent / "usage_report.md"

EXPECTED = [
    "case_id", "allocations_json", "unallocated_budget_usd",
    "decision_metrics_json", "creative_recommendations_json",
    "comparisons_json", "evidence_refs_json", "rationale"
]
JSON_FIELDS = [
    "allocations_json", "decision_metrics_json",
    "creative_recommendations_json", "comparisons_json",
    "evidence_refs_json"
]

def load_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))

def parse_json(row, field):
    value = json.loads(row[field])
    if not isinstance(value, list):
        raise ValueError(f"{field} must be an array")
    return value

def connect():
    con = sqlite3.connect(":memory:")
    for name in [
        "case_scopes", "ad_limits", "delivery_report",
        "outcome_reports", "secondary_reports", "ads"
    ]:
        con.execute(
            f"ATTACH DATABASE ? AS {name}",
            (str(DATA / f"{name}.sqlite"),)
        )
    return con

def num(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0

def outcome_status(con, delivery_id, event, cutoff):
    rows = con.execute("""
        SELECT report_id, count, settles_on, measurement_definition
        FROM outcome_reports.outcome_reports
        WHERE delivery_id=? AND event=? AND reported_on<=?
        ORDER BY reported_on
    """, (delivery_id, event, cutoff)).fetchall()

    if not rows:
        return None, "unavailable"

    report_id, count, settles, definition = rows[-1]
    definition = (definition or "").lower()

    if "qualification review still open" in definition:
        return None, "pending"

    if settles:
        if settles <= cutoff:
            return num(count), "confirmed"
        return None, "pending"

    final_markers = (
        "final unique qualifying outcomes after reconciliation",
        "signed review replacing the cumulative snapshot",
        "final attributed outcome for the randomized placement pilot",
    )
    if any(x in definition for x in final_markers):
        return num(count), "confirmed"

    return None, "pending"

def secondary_status(con, delivery_id, metric, cutoff):
    rows = con.execute("""
        SELECT numerator, denominator, window_days, reported_on, settles_on
        FROM secondary_reports.secondary_reports
        WHERE delivery_id=? AND metric=? AND reported_on<=?
        ORDER BY reported_on
    """, (delivery_id, metric, cutoff)).fetchall()

    if not rows:
        return None, "unavailable"

    n, d, days, reported, settles = rows[-1]
    if n is None or d is None or num(d) <= 0:
        return None, "unavailable"

    if settles:
        if settles > cutoff:
            return None, "pending"
    else:
        end = date.fromisoformat(reported) + timedelta(days=int(days or 0))
        if end > date.fromisoformat(cutoff):
            return None, "pending"

    return 100 * num(n) / num(d), "confirmed"

def main():
    requests = load_csv(REQUESTS)
    rows = load_csv(OUTPUT)
    samples = {r["case_id"]: r for r in load_csv(SAMPLE)}

    if not rows:
        raise ValueError("output.csv is empty")

    if list(rows[0].keys()) != EXPECTED:
        raise ValueError("Output columns do not match required schema")

    request_map = {r["case_id"]: r for r in requests}
    output_map = {r["case_id"]: r for r in rows}

    if len(output_map) != len(rows):
        raise ValueError("Duplicate case IDs")
    if set(output_map) != set(request_map):
        raise ValueError("Input/output case coverage mismatch")

    con = connect()
    verdicts = []
    passed = failed = review = sample_passed = 0

    for case_id, request in request_map.items():
        row = output_map[case_id]
        checks = []
        errors = []

        def check(condition, message):
            checks.append(message)
            if not condition:
                errors.append(message)

        try:
            parsed = {
                field: parse_json(row, field)
                for field in JSON_FIELDS
            }
            budget = num(request["budget_usd"])
            unallocated = float(row["unallocated_budget_usd"])
            allocations = parsed["allocations_json"]

            check(unallocated >= 0, "Non-negative unallocated budget")
            check(abs(sum(
                num(a.get("allocation_usd")) for a in allocations
            ) + unallocated - budget) <= 0.02,
                "Allocation plus unallocated budget matches request")

            check(bool(row["rationale"].strip()), "Rationale present")

            if case_id in samples:
                exact = all(
                    row.get(k) == samples[case_id].get(k)
                    for k in EXPECTED
                )
                check(exact, "Exact match with supplied worked example")
                sample_passed += int(exact)
            else:
                cutoff = request["as_of"]
                event = request["success_event"]
                metric = request["secondary_metric"]
                operator = request["secondary_operator"]
                limit = num(request["secondary_limit_pct"])

                scopes = con.execute("""
                    SELECT scope_id, eligible, max_spend_usd
                    FROM case_scopes.case_scopes
                    WHERE case_id=?
                """, (case_id,)).fetchall()

                scope_map = {s[0]: s for s in scopes}
                eligible = {
                    s[0] for s in scopes
                    if s[1] == 1 and num(s[2]) > 0
                }

                deliveries = con.execute("""
                    SELECT d.delivery_id, d.scope_id, d.spend_usd, d.ad_id
                    FROM delivery_report.delivery_report d
                    JOIN ads.ads a ON a.ad_id=d.ad_id
                    WHERE a.campaign_id=? AND d.delivery_date<=?
                      AND a.ad_source='campaign'
                """, (request["campaign_id"], cutoff)).fetchall()

                delivery_groups = {}
                for d in deliveries:
                    if d[1] in eligible:
                        delivery_groups.setdefault((d[3], d[1]), []).append(d)

                allocation_total = 0.0
                allocation_checks = True

                for allocation in allocations:
                    ad = allocation.get("ad_variant_id")
                    scope = (allocation.get("scope") or {}).get("scope_id")
                    amount = num(allocation.get("allocation_usd"))
                    allocation_total += amount

                    valid = (
                        amount > 0 and scope in eligible
                        and (ad, scope) in delivery_groups
                    )

                    if not valid:
                        allocation_checks = False
                        continue

                    scope_cap = num(scope_map[scope][2])
                    limit_rows = con.execute("""
                        SELECT max_spend_usd, remaining_capacity
                        FROM ad_limits.ad_limits
                        WHERE scope_id=? AND ad_id=?
                          AND effective_on<=? AND reported_on<=?
                        ORDER BY reported_on
                    """, (scope, ad, cutoff, cutoff)).fetchall()

                    cap = scope_cap
                    if limit_rows:
                        latest = limit_rows[-1]
                        cap = min(cap, num(latest[0]))
                        if latest[1] is not None and num(latest[1]) <= 0:
                            cap = 0

                    if amount > cap + 0.02:
                        allocation_checks = False

                    group = delivery_groups[(ad, scope)]
                    confirmed = 0.0
                    pending = False
                    sec_num = sec_den = 0.0
                    sec_pending = False

                    for delivery in group:
                        value, status = outcome_status(
                            con, delivery[0], event, cutoff
                        )
                        if status == "confirmed":
                            confirmed += num(value)
                        elif status == "pending":
                            pending = True

                        sec_value, sec_state = secondary_status(
                            con, delivery[0], metric, cutoff
                        )
                        if sec_state == "confirmed":
                            # Re-read counts so rates can be weighted.
                            sec = con.execute("""
                                SELECT numerator, denominator
                                FROM secondary_reports.secondary_reports
                                WHERE delivery_id=? AND metric=? AND reported_on<=?
                                ORDER BY reported_on DESC LIMIT 1
                            """, (delivery[0], metric, cutoff)).fetchone()
                            if sec:
                                sec_num += num(sec[0])
                                sec_den += num(sec[1])
                        elif sec_state == "pending":
                            sec_pending = True

                    meets = None
                    if sec_den > 0 and not sec_pending:
                        rate = 100 * sec_num / sec_den
                        meets = rate <= limit if operator == "<=" else rate >= limit

                    if confirmed <= 0 or pending or meets is not True:
                        allocation_checks = False

                check(allocation_checks,
                      "Allocated placements pass source eligibility, cap, settled outcome and secondary-limit checks")

                check(allocation_total <= budget + 0.02,
                      "Allocations do not exceed request budget")

            if errors:
                failed += 1
                status = "FAIL"
            elif not allocations:
                review += 1
                status = "REVIEW"
            else:
                passed += 1
                status = "PASS - ALLOCATION CHECKS"

            verdicts.append(
                (case_id, status, len(checks), "; ".join(errors) or "All applicable checks passed")
            )

        except Exception as exc:
            failed += 1
            verdicts.append((case_id, "FAIL", len(checks), str(exc)))

    con.close()

    with REPORT.open("w", encoding="utf-8") as f:
        f.write("# Evaluation Report\n\n")
        f.write(f"- Input requests: {len(requests)}\n")
        f.write(f"- Output rows: {len(rows)}\n")
        f.write(f"- Exact sample matches: {sample_passed}/{len(samples)}\n")
        f.write(f"- Cases passing all applicable checks: {passed}\n")
        f.write(f"- Cases with one or more failed checks: {failed}\n\n")
        f.write("## Case verdicts\n\n")
        f.write("| Case ID | Verdict | Checks | Details |\n")
        f.write("|---|---|---:|---|\n")
        for case_id, status, count, detail in verdicts:
            f.write(f"| {case_id} | {status} | {count} | {detail} |\n")
        f.write("\n## Scope and limitations\n\n")
        f.write("- The 37 supplied worked examples are checked against sample_output.csv.\n")
        f.write("- Other cases are checked against source eligibility, delivery, outcome, secondary metric and budget/cap records for each allocation.\n")
        f.write("- This evaluator does not independently prove optimal ranking across every possible placement.\n")
        f.write("- A/B comparison findings, creative interpretation and proposed-test pricing/timing require separate semantic review; structural validity is not proof of correctness.\n")
        f.write("- A PASS means the checks listed above passed, not that every challenge requirement has been independently verified.\n")

    with USAGE.open("w", encoding="utf-8") as f:
        f.write("# Usage Report\n\n")
        f.write("- Model providers: None\n")
        f.write("- Models used: None\n")
        f.write("- Model calls: 0\n")
        f.write("- Input tokens: 0\n")
        f.write("- Output tokens: 0\n")
        f.write("- Total tokens: 0\n")
        f.write("- Average tokens per request: 0\n")
        f.write("- Estimated model cost: $0.00\n")
        f.write("- Processing method: Deterministic local Python and SQLite; no model API calls are made by this pipeline.\n")

    print("EVALUATION COMPLETED")
    print("Cases:", len(verdicts))
    print("Allocation checks passed:", passed)
    print("No-allocation cases requiring review:", review)
    print("Failed:", failed)
    print("Sample references:", len(samples), "(no scored-case overlap)")
    print("Report:", REPORT)
    print("Usage:", USAGE)

if __name__ == "__main__":
    main()
