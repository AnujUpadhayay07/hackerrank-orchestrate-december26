import { useEffect, useState } from "react";
import { Activity, Database, FileText, RefreshCw, RotateCcw, Server, CheckCircle2, AlertCircle } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";

function readPreference(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === "true";
  } catch {
    return fallback;
  }
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Settings() {
  const [compact, setCompact] = useState(() => readPreference("orchestrate_compact_tables", false));
  const [showPaths, setShowPaths] = useState(() => readPreference("orchestrate_show_paths", false));
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationMessage, setEvaluationMessage] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("orchestrate_compact_tables", String(compact));
      localStorage.setItem("orchestrate_show_paths", String(showPaths));
    } catch {
      setError("Browser storage is unavailable. Preferences may not persist.");
    }
    document.documentElement.dataset.tableDensity = compact ? "compact" : "comfortable";
  }, [compact, showPaths]);

  async function loadInfo() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/settings/info`);
      if (!response.ok) throw new Error(`Backend returned ${response.status}`);
      setInfo(await response.json());
    } catch (err) {
      setError(err.message || "Unable to load system information.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInfo();
  }, []);

  async function runEvaluation() {
    setEvaluating(true);
    setEvaluationMessage("");
    try {
      const response = await fetch(`${API}/api/evaluation/run`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || data.error || "Evaluation failed.");
      setEvaluationMessage("Evaluation completed. The latest report is available in Evaluation.");
      await loadInfo();
    } catch (err) {
      setEvaluationMessage(err.message || "Could not run evaluation.");
    } finally {
      setEvaluating(false);
    }
  }

  function resetPreferences() {
    setCompact(false);
    setShowPaths(false);
  }

  return (
    <div className="settings-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> WORKSPACE CONFIGURATION</div>
          <h1>Settings</h1>
          <p className="page-subtitle">Manage local workspace preferences and inspect system configuration.</p>
        </div>
        <button className="secondary-button" onClick={resetPreferences}>
          <RotateCcw size={14} /> Reset preferences
        </button>
      </div>

      <div className="data-notice">
        <span className="notice-mark">i</span>
        Preferences are stored in this browser. Agent execution and source data remain local.
        <span className="notice-label">LOCAL WORKSPACE</span>
      </div>

      <section className="settings-section">
        <div className="settings-section-heading">
          <div className="settings-section-icon"><Activity size={17} /></div>
          <div><h2>Workspace preferences</h2><p>Adjust how information is displayed in the workspace.</p></div>
        </div>

        <div className="settings-row">
          <div><strong>Compact tables</strong><p>Reduce row spacing to display more records on screen.</p></div>
          <button className={`settings-toggle ${compact ? "enabled" : ""}`} role="switch" aria-checked={compact} onClick={() => setCompact(v => !v)}><span /></button>
        </div>
        <div className="settings-row">
          <div><strong>Show technical file paths</strong><p>Display full local paths for configured data sources.</p></div>
          <button className={`settings-toggle ${showPaths ? "enabled" : ""}`} role="switch" aria-checked={showPaths} onClick={() => setShowPaths(v => !v)}><span /></button>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <div className="settings-section-icon"><Server size={17} /></div>
          <div><h2>System status</h2><p>Live configuration reported by the local backend.</p></div>
          <button className="subtle-button settings-refresh" onClick={loadInfo} disabled={loading}>
            <RefreshCw size={13} className={loading ? "settings-spin" : ""} /> Refresh
          </button>
        </div>

        {error && <div className="settings-error"><AlertCircle size={15} /> {error}</div>}
        {loading && !info ? <p className="settings-muted">Checking local system...</p> : info && (
          <>
            <div className="settings-system-grid">
              <div className="settings-system-card"><span>BACKEND SERVICE</span><strong><i className="settings-status-dot" /> {info.service}</strong></div>
              <div className="settings-system-card"><span>PROCESSING</span><strong>{info.processing}</strong></div>
              <div className="settings-system-card"><span>RUN DATABASE</span><strong>{info.database_exists ? "Available" : "Not created yet"}</strong></div>
            </div>
            <div className="settings-source-list">
              <div className="settings-source-title"><Database size={15} /> Data sources and local files</div>
              {info.sources.map(source => (
                <div className="settings-source-row" key={source.name}>
                  <div className="settings-source-icon"><FileText size={15} /></div>
                  <div className="settings-source-copy">
                    <strong>{source.name}</strong>
                    {showPaths && <code>{source.path}</code>}
                  </div>
                  <span className="settings-source-size">{source.exists ? formatBytes(source.size_bytes) : "Not found"}</span>
                  <span className={`settings-file-status ${source.exists ? "available" : "missing"}`}>
                    {source.exists ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                    {source.exists ? "Available" : "Missing"}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="settings-section settings-evaluation">
        <div className="settings-section-heading">
          <div className="settings-section-icon"><CheckCircle2 size={17} /></div>
          <div><h2>Evaluation controls</h2><p>Run the local evaluator against the current output CSV.</p></div>
        </div>
        <div className="settings-row">
          <div><strong>Run evaluation</strong><p>Recheck allocation constraints and regenerate evaluation reports.</p></div>
          <button className="primary-button" onClick={runEvaluation} disabled={evaluating}>
            <RefreshCw size={14} className={evaluating ? "settings-spin" : ""} />
            {evaluating ? "Running..." : "Run evaluation"}
          </button>
        </div>
        {evaluationMessage && <div className="settings-feedback">{evaluationMessage}</div>}
      </section>
      <p className="settings-footnote">Orchestrate · Local campaign intelligence workspace</p>
    </div>
  );
}
