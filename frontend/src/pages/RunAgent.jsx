import { useEffect, useState } from "react";
import { Activity, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Database, Play, RefreshCw, Terminal, XCircle } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";
const PAGE_SIZE = 10;

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatMoney(value) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatLabel(value) {
  return String(value)
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function DetailValue({ value }) {
  if (value === null || value === undefined || value === "") {
    return <span className="run-detail-empty">Not available</span>;
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (Array.isArray(value)) {
    if (!value.length) return <span className="run-detail-empty">No records returned</span>;

    return (
      <div className="run-detail-list">
        {value.map((item, index) => (
          <div className="run-detail-record" key={index}>
            <DetailValue value={item} />
          </div>
        ))}
      </div>
    );
  }

  if (typeof value === "object") {
    const entries = Object.entries(value);

    if (!entries.length) return <span className="run-detail-empty">No details available</span>;

    return (
      <div className="run-detail-fields">
        {entries.map(([key, item]) => (
          <div className="run-detail-field" key={key}>
            <span>{formatLabel(key)}</span>
            <div><DetailValue value={item} /></div>
          </div>
        ))}
      </div>
    );
  }

  return <span className="run-detail-value">{String(value)}</span>;
}

function DataSection({ title, value }) {
  const count = Array.isArray(value) ? value.length : value ? 1 : 0;

  return (
    <div className="run-data-section">
      <div className="run-data-heading">
        <h4>{title}</h4>
        <span>{count} {count === 1 ? "record" : "records"}</span>
      </div>
      <DetailValue value={value} />
    </div>
  );
}

export default function RunAgent() {
  const [apiState, setApiState] = useState("checking");
  const [runId, setRunId] = useState("");
  const [runStatus, setRunStatus] = useState("");
  const [summary, setSummary] = useState(null);
  const [timestamps, setTimestamps] = useState({});
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loadingResults, setLoadingResults] = useState(false);
  const [selectedCase, setSelectedCase] = useState(null);

  useEffect(() => {
    let cancelled = false;

    fetch(`${API}/health`)
      .then((response) => {
        if (!response.ok) throw new Error("Backend is not responding.");
        return response.json();
      })
      .then(() => {
        if (!cancelled) setApiState("online");
      })
      .catch(() => {
        if (!cancelled) setApiState("offline");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function loadResults(id, nextOffset = 0) {
    setLoadingResults(true);
    try {
      const response = await fetch(
        `${API}/api/agent/results/${id}?limit=${PAGE_SIZE}&offset=${nextOffset}`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load execution results.");
      }

      if (!Array.isArray(data.results)) {
        throw new Error("The backend returned an invalid results payload.");
      }

      setResults(data.results);
      setTotal(Number.isFinite(Number(data.total)) ? Number(data.total) : 0);
      setOffset(Number.isFinite(Number(data.offset)) ? Number(data.offset) : 0);
      setSelectedCase(null);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load results.");
    } finally {
      setLoadingResults(false);
    }
  }

  useEffect(() => {
    if (!runId || !["queued", "running"].includes(runStatus)) return undefined;

    let cancelled = false;
    let timer;

    async function pollStatus() {
      try {
        const response = await fetch(`${API}/api/agent/status/${runId}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.detail || "Could not retrieve execution status.");
        }

        if (cancelled) return;

        setRunStatus(data.status);
        setSummary(data.summary || null);
        setError(
          data.status === "failed"
            ? (data.error || "Agent execution failed.")
            : ""
        );
        setTimestamps({
          created_at: data.created_at,
          started_at: data.started_at,
          completed_at: data.completed_at,
        });

        if (data.status === "completed") {
          await loadResults(runId, 0);
          return;
        }

        if (data.status === "failed") return;
      } catch (err) {
        if (!cancelled) setError(err.message || "Status check failed.");
      }

      if (!cancelled) {
        timer = setTimeout(pollStatus, 2000);
      }
    }

    pollStatus();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [runId, runStatus]);

  async function startAgent() {
    setStarting(true);
    setError("");
    setRunId("");
    setRunStatus("");
    setSummary(null);
    setResults([]);
    setTotal(0);
    setOffset(0);
    setSelectedCase(null);
    setTimestamps({});

    try {
      const response = await fetch(`${API}/api/agent/run`, {
        method: "POST",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to start the agent.");
      }

      setRunId(data.run_id);
      setRunStatus(data.status);
    } catch (err) {
      setError(err.message || "Agent execution could not be started.");
    } finally {
      setStarting(false);
    }
  }

  async function changePage(nextOffset) {
    if (!runId || nextOffset < 0 || nextOffset >= total) return;
    await loadResults(runId, nextOffset);
  }

  const isActive = ["queued", "running"].includes(runStatus);
  const hasFinished = runStatus === "completed";
  const statusLabel = runStatus
    ? runStatus.replaceAll("_", " ")
    : "Not started";

  return (
    <main className="run-agent-page">
      <div className="run-page-heading">
        <div>
          <div className="run-eyebrow">EXECUTION CONTROL</div>
          <h1>Run Agent</h1>
          <p>Execute the campaign optimization pipeline against the marketing request dataset.</p>
        </div>
        <div className={`run-api-indicator ${apiState}`}>
          <span />
          {apiState === "online" ? "Backend connected" : apiState === "offline" ? "Backend unavailable" : "Checking backend"}
        </div>
      </div>

      <section className="run-launch-card">
        <div className="run-launch-icon"><Terminal size={21} /></div>
        <div className="run-launch-copy">
          <h2>Campaign optimization pipeline</h2>
          <p>
            One execution processes the complete request dataset and generates
            allocation decisions, evidence references, comparisons and creative recommendations.
          </p>
          <div className="run-launch-meta">
            <span><Database size={14} /> Dataset-driven execution</span>
            <span><Activity size={14} /> Local Python agent</span>
          </div>
        </div>
        <button
          className="run-start-button"
          onClick={startAgent}
          disabled={apiState !== "online" || starting || isActive}
        >
          {starting ? <RefreshCw size={16} className="run-spin" /> : <Play size={16} fill="currentColor" />}
          {starting ? "Starting..." : isActive ? "Execution running" : "Start agent"}
        </button>
      </section>

      {apiState === "offline" && (
        <div className="run-alert error">
          <AlertCircle size={18} />
          <div>
            <strong>Backend connection failed</strong>
            <p>Start the Orchestrate backend on port 8001, then refresh this page.</p>
          </div>
        </div>
      )}

      {error && (
        <div className="run-alert error">
          <AlertCircle size={18} />
          <div><strong>Execution message</strong><p>{error}</p></div>
        </div>
      )}

      <section className="run-status-panel">
        <div className="run-section-heading">
          <div>
            <div className="run-eyebrow">CURRENT EXECUTION</div>
            <h2>Execution status</h2>
          </div>
          <span className={`run-status-pill ${runStatus || "idle"}`}>
            {runStatus === "completed" && <CheckCircle2 size={14} />}
            {runStatus === "failed" && <XCircle size={14} />}
            {isActive && <RefreshCw size={13} className="run-spin" />}
            {statusLabel}
          </span>
        </div>

        {!runId ? (
          <div className="run-empty-state">
            <div className="run-empty-icon"><Play size={20} /></div>
            <h3>No execution started</h3>
            <p>Start the agent to see its live status and generated results here.</p>
          </div>
        ) : (
          <div className="run-execution-info">
            <div className="run-info-item run-id-item">
              <span>Execution ID</span>
              <strong>{runId}</strong>
            </div>
            <div className="run-info-item">
              <span>Created</span>
              <strong>{formatDate(timestamps.created_at)}</strong>
            </div>
            <div className="run-info-item">
              <span>Started</span>
              <strong>{formatDate(timestamps.started_at)}</strong>
            </div>
            <div className="run-info-item">
              <span>Completed</span>
              <strong>{formatDate(timestamps.completed_at)}</strong>
            </div>
            {isActive && (
              <div className="run-active-note">
                <RefreshCw size={15} className="run-spin" />
                Waiting for the agent process to finish. Status refreshes automatically.
              </div>
            )}
          </div>
        )}
      </section>

      {summary && (
        <section className="run-summary-section">
          <div className="run-section-heading">
            <div>
              <div className="run-eyebrow">EXECUTION OUTPUT</div>
              <h2>Run summary</h2>
            </div>
            <span className="run-summary-note">Values returned by the backend</span>
          </div>

          <div className="run-summary-grid">
            <div className="run-metric-card">
              <span>Processed cases</span>
              <strong>{summary.processed_cases ?? "—"}</strong>
            </div>
            <div className="run-metric-card">
              <span>Allocation records</span>
              <strong>{summary.allocation_records ?? "—"}</strong>
            </div>
            <div className="run-metric-card">
              <span>Evidence references</span>
              <strong>{summary.evidence_references ?? "—"}</strong>
            </div>
            <div className="run-metric-card">
              <span>Creative recommendations</span>
              <strong>{summary.creative_recommendations ?? "—"}</strong>
            </div>
            <div className="run-metric-card">
              <span>Comparisons</span>
              <strong>{summary.comparisons ?? "—"}</strong>
            </div>
            <div className="run-metric-card">
              <span>Unallocated budget</span>
              <strong>{formatMoney(summary.unallocated_budget_usd)}</strong>
            </div>
          </div>
        </section>
      )}

      {hasFinished && (
        <section className="run-results-section">
          <div className="run-section-heading">
            <div>
              <div className="run-eyebrow">CASE OUTPUT</div>
              <h2>Processed cases <span className="run-count">{total}</span></h2>
            </div>
            <span className="run-summary-note">Showing {results.length ? offset + 1 : 0}–{Math.min(offset + results.length, total)} of {total}</span>
          </div>

          {loadingResults ? (
            <div className="run-loading"><RefreshCw size={17} className="run-spin" /> Loading case results...</div>
          ) : results.length === 0 ? (
            <div className="run-empty-state compact"><p>No case results were returned.</p></div>
          ) : (
            <>
              <div className="run-table-wrap">
                <table className="run-results-table">
                  <thead>
  <tr>
    <th>Case ID</th>
    <th>Decision</th>
    <th>Primary evidence</th>
    <th>Evidence refs</th>
    <th>Unallocated budget</th>
    <th>Rationale</th>
    <th />
  </tr>
</thead>
<tbody>
  {results.map((item) => {
    const allocations = asArray(item.allocations_json);
    const metrics = asArray(item.decision_metrics_json);
    const evidence = asArray(item.evidence_refs_json);
    const primaryStatuses = [...new Set(
      metrics
        .filter((metric) => metric && typeof metric === "object")
        .map((metric) => metric.primary?.status)
        .filter(Boolean)
    )];

    return (
      <tr key={item.case_id}>
        <td className="run-case-id">{item.case_id}</td>
        <td>
          <span className={`run-status-pill ${allocations.length ? "completed" : "queued"}`}>
            {allocations.length ? "Allocated" : "Review required"}
          </span>
        </td>
        <td>{primaryStatuses.length ? primaryStatuses.join(", ") : "No decision metrics"}</td>
        <td>{evidence.length}</td>
        <td>{formatMoney(item.unallocated_budget_usd)}</td>
        <td className="run-rationale">{item.rationale || "No rationale returned."}</td>
        <td>
          <button
            className="run-view-button"
            onClick={() => setSelectedCase(selectedCase?.case_id === item.case_id ? null : item)}
          >
            {selectedCase?.case_id === item.case_id ? "Close" : "Details"}
          </button>
        </td>
      </tr>
    );
  })}
</tbody>
                </table>
              </div>

              {selectedCase && (
  <div className="run-case-detail">
    <div className="run-case-detail-heading">
      <div>
        <span className="run-eyebrow">CASE INSPECTION</span>
        <h3>{selectedCase.case_id} <span>Execution details</span></h3>
      </div>
      <button onClick={() => setSelectedCase(null)} aria-label="Close case details">
        <XCircle size={18} />
      </button>
    </div>

    <p className="run-case-rationale">
      {selectedCase.rationale || "No rationale returned."}
    </p>

    <div className="run-detail-overview">
      <div>
        <span>Allocation records</span>
        <strong>{asArray(selectedCase.allocations_json).length}</strong>
      </div>
      <div>
        <span>Decision metrics</span>
        <strong>{asArray(selectedCase.decision_metrics_json).length}</strong>
      </div>
      <div>
        <span>Evidence references</span>
        <strong>{asArray(selectedCase.evidence_refs_json).length}</strong>
      </div>
      <div>
        <span>Unallocated budget</span>
        <strong>{formatMoney(selectedCase.unallocated_budget_usd)}</strong>
      </div>
    </div>

    <div className="run-detail-grid">
      <DataSection title="Allocation details" value={selectedCase.allocations_json} />
      <DataSection title="Decision metrics" value={selectedCase.decision_metrics_json} />
      <DataSection title="Evidence references" value={selectedCase.evidence_refs_json} />
      <DataSection title="Creative recommendations" value={selectedCase.creative_recommendations_json} />
      <DataSection title="A/B test comparisons" value={selectedCase.comparisons_json} />
    </div>
  </div>
)}

              <div className="run-pagination">
                <span>Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}</span>
                <div>
                  <button onClick={() => changePage(offset - PAGE_SIZE)} disabled={offset === 0 || loadingResults}>
                    <ChevronLeft size={16} /> Previous
                  </button>
                  <button onClick={() => changePage(offset + PAGE_SIZE)} disabled={offset + PAGE_SIZE >= total || loadingResults}>
                    Next <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </main>
  );
}


