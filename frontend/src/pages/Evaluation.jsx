import { useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, CheckCircle2, ClipboardCheck, RefreshCw, Search, XCircle } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";

function Metric({ label, value, note, tone }) {
  return (
    <div className="metric-card">
      <div className="metric-top"><span>{label}</span><span className={`evaluation-dot ${tone || ""}`} /></div>
      <div className="metric-value">{value ?? "—"}</div>
      <div className="metric-note">{note}</div>
    </div>
  );
}

export default function Evaluation() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/evaluation`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Could not load evaluation.");
      setData(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function runEvaluator() {
    setRunning(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/evaluation/run`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Evaluation failed.");
      setData(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => { load(); }, []);

  const cases = useMemo(() => {
    const rows = Array.isArray(data?.cases) ? data.cases : [];
    return rows.filter((item) => {
      const matchesSearch = `${item.case_id} ${item.details}`.toLowerCase().includes(search.toLowerCase());
      const matchesFilter = filter === "ALL"
        || (filter === "PASS" && item.verdict.startsWith("PASS"))
        || item.verdict === filter;
      return matchesSearch && matchesFilter;
    });
  }, [data, search, filter]);

  return (
    <main className="monitor-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">QUALITY & VALIDATION</div>
          <h1>Evaluation</h1>
          <p className="page-subtitle">Validate generated allocation decisions against the source datasets and evaluation rules.</p>
        </div>
        <button className="primary-button" onClick={runEvaluator} disabled={running}>
          {running ? <RefreshCw size={15} className="run-spin" /> : <Activity size={15} />}
          {running ? "Evaluating..." : "Run evaluation"}
        </button>
      </div>

      <div className="data-notice">
        <span className="notice-mark">i</span>
        PASS means applicable checks passed. REVIEW means no allocation was made and the case requires review; it is not a failed check.
        <span className="notice-label">SOURCE: EVALUATOR REPORT</span>
      </div>

      {error && <div className="monitor-alert"><AlertCircle size={17} />{error}</div>}
      {loading && <div className="panel monitor-empty">Loading evaluation report...</div>}

      {!loading && data?.available && (
        <>
          <div className="metrics-grid">
            <Metric label="Input requests" value={data.input_requests} note="Requests evaluated" />
            <Metric label="PASS" value={data.passed} note="Allocation checks passed" tone="pass" />
            <Metric label="REVIEW" value={data.review} note="No-allocation cases" tone="review" />
            <Metric label="FAILED" value={data.failed} note="Cases with failed checks" tone="fail" />
          </div>

          <section className="panel monitor-panel">
            <div className="panel-header">
              <div><div className="panel-title">Case verdicts</div><div className="panel-description">{data.cases.length} evaluated cases · {data.output_rows} output rows</div></div>
              <span className="evaluation-total">{cases.length} shown</span>
            </div>
            <div className="monitor-controls">
              <div className="monitor-search"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search case ID or details..." /></div>
              <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="ALL">All verdicts</option>
                <option value="PASS">PASS</option>
                <option value="REVIEW">REVIEW</option>
                <option value="FAIL">FAILED</option>
              </select>
            </div>
            <div className="table-scroll">
              <table className="runs-table evaluation-table">
                <thead><tr><th>CASE ID</th><th>VERDICT</th><th>CHECKS</th><th>DETAILS</th></tr></thead>
                <tbody>
                  {cases.map((item) => (
                    <tr key={item.case_id}>
                      <td className="run-id">{item.case_id}</td>
                      <td><span className={`verdict-pill ${item.verdict.startsWith("PASS") ? "pass" : item.verdict === "REVIEW" ? "review" : "fail"}`}>{item.verdict}</span></td>
                      <td>{item.checks}</td><td className="evaluation-detail">{item.details}</td>
                    </tr>
                  ))}
                  {!cases.length && <tr><td colSpan="4">No cases match this filter.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel monitor-panel">
            <div className="panel-header"><div><div className="panel-title">Evaluation scope and usage</div><div className="panel-description">Generated by the local evaluator</div></div></div>
            <div className="evaluation-meta">
              <div><span>Output rows</span><strong>{data.output_rows}</strong></div>
              <div><span>Exact sample matches</span><strong>{data.sample_matches}</strong></div>
              <div><span>Evaluation report</span><strong>evaluation.md</strong></div>
              <div><span>Usage report</span><strong>usage_report.md</strong></div>
            </div>
            <details className="report-details"><summary>View usage report</summary><pre>{data.usage_report || "Usage report not available."}</pre></details>
          </section>
        </>
      )}

      {!loading && !data?.available && (
        <section className="panel monitor-empty">
          <ClipboardCheck size={25} />
          <h3>No evaluation report available</h3>
          <p>{data?.message || "Run the evaluator to generate a report."}</p>
          <button className="primary-button" onClick={runEvaluator} disabled={running}>Run evaluation</button>
        </section>
      )}
    </main>
  );
}
