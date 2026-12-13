import { useEffect, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Clock3, Database, History, RefreshCw } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";
const PAGE_SIZE = 20;

function date(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

function money(value) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number.isFinite(amount) ? amount : 0);
}

export default function RunHistory() {
  const [runs, setRuns] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");

  async function load(nextOffset = offset) {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/agent/history?limit=${PAGE_SIZE}&offset=${nextOffset}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load run history.");
      setRuns(Array.isArray(data.runs) ? data.runs : []);
      setTotal(Number(data.total) || 0);
      setOffset(nextOffset);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function selectRun(run) {
    setSelected(run);
    setResults([]);
    if (run.status !== "completed") return;
    setDetailLoading(true);
    try {
      const response = await fetch(`${API}/api/agent/results/${run.run_id}?limit=10&offset=0`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load run results.");
      setResults(Array.isArray(data.results) ? data.results : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => { load(0); }, []);

  return (
    <main className="monitor-page">
      <div className="page-heading">
        <div><div className="eyebrow">EXECUTION MONITORING</div><h1>Run History</h1><p className="page-subtitle">Previous agent executions, saved summaries and generated case results.</p></div>
        <button className="secondary-button" onClick={() => load(offset)} disabled={loading}><RefreshCw size={14} />Refresh history</button>
      </div>

      <div className="data-notice"><span className="notice-mark">i</span>Execution records and results are stored locally in SQLite and remain available after backend restarts.<span className="notice-label">PERSISTENT STORAGE</span></div>
      {error && <div className="monitor-alert"><AlertCircle size={17} />{error}</div>}

      <section className="panel monitor-panel">
        <div className="panel-header"><div><div className="panel-title">Agent executions</div><div className="panel-description">{total} saved runs</div></div><span className="evaluation-total">{runs.length} on this page</span></div>
        {loading ? <div className="monitor-empty">Loading saved executions...</div> : (
          <div className="table-scroll">
            <table className="runs-table">
              <thead><tr><th>RUN ID</th><th>STATUS</th><th>CREATED</th><th>COMPLETED</th><th>CASES</th><th>ALLOCATIONS</th><th>DETAILS</th></tr></thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.run_id}>
                    <td className="run-id">{run.run_id.slice(0, 8)}…</td>
                    <td><span className={`verdict-pill ${run.status === "completed" ? "pass" : run.status === "failed" ? "fail" : "review"}`}>{run.status}</span></td>
                    <td>{date(run.created_at)}</td><td>{date(run.completed_at)}</td>
                    <td>{run.summary?.processed_cases ?? "—"}</td>
                    <td>{run.summary?.allocation_records ?? "—"}</td>
                    <td><button className="text-button" onClick={() => selectRun(run)}>View run</button></td>
                  </tr>
                ))}
                {!runs.length && <tr><td colSpan="7">No saved executions yet. Start an agent run to create the first history record.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div className="monitor-pagination">
          <span>{total ? `${offset + 1}–${Math.min(offset + runs.length, total)} of ${total}` : "0 records"}</span>
          <div>
            <button className="secondary-button" disabled={offset === 0 || loading} onClick={() => load(Math.max(0, offset - PAGE_SIZE))}><ChevronLeft size={14} />Previous</button>
            <button className="secondary-button" disabled={offset + PAGE_SIZE >= total || loading} onClick={() => load(offset + PAGE_SIZE)}>Next<ChevronRight size={14} /></button>
          </div>
        </div>
      </section>

      {selected && (
        <section className="panel monitor-panel">
          <div className="panel-header"><div><div className="panel-title">Execution details</div><div className="panel-description">{selected.run_id}</div></div><span className={`verdict-pill ${selected.status === "completed" ? "pass" : selected.status === "failed" ? "fail" : "review"}`}>{selected.status}</span></div>
          <div className="evaluation-meta">
            <div><span>Created</span><strong>{date(selected.created_at)}</strong></div>
            <div><span>Started</span><strong>{date(selected.started_at)}</strong></div>
            <div><span>Completed</span><strong>{date(selected.completed_at)}</strong></div>
            <div><span>Return code</span><strong>{selected.return_code ?? "—"}</strong></div>
            <div><span>Processed cases</span><strong>{selected.summary?.processed_cases ?? "—"}</strong></div>
            <div><span>Evidence references</span><strong>{selected.summary?.evidence_references ?? "—"}</strong></div>
            <div><span>Creative recommendations</span><strong>{selected.summary?.creative_recommendations ?? "—"}</strong></div>
            <div><span>Comparisons</span><strong>{selected.summary?.comparisons ?? "—"}</strong></div>
            <div><span>Unallocated budget</span><strong>{money(selected.summary?.unallocated_budget_usd)}</strong></div>
          </div>
          {selected.error && <div className="monitor-alert"><AlertCircle size={16} />{selected.error}</div>}
          {selected.status === "completed" && (
            <>
              <div className="panel-title history-results-title"><Database size={15} />First 10 saved case results</div>
              {detailLoading ? <p>Loading saved results...</p> : (
                <div className="table-scroll">
                  <table className="runs-table"><thead><tr><th>CASE ID</th><th>ALLOCATIONS</th><th>EVIDENCE</th><th>CREATIVE RECOMMENDATIONS</th><th>UNALLOCATED</th></tr></thead>
                    <tbody>{results.map((row) => (
                      <tr key={row.case_id}><td className="run-id">{row.case_id}</td><td>{row.allocations_json?.length ?? 0}</td><td>{row.evidence_refs_json?.length ?? 0}</td><td>{row.creative_recommendations_json?.length ?? 0}</td><td>{money(row.unallocated_budget_usd)}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
