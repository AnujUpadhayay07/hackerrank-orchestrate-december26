import { useEffect, useMemo, useState } from "react";
import {
  Search, RefreshCw, FileSearch, ChevronDown, ChevronUp,
  Database, CheckCircle2, AlertCircle, Filter
} from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";

const number = (v) => new Intl.NumberFormat("en-IN").format(Number(v) || 0);

const sourceTypes = [
  "case", "scope", "ad-limit", "delivery",
  "outcome-report", "secondary-report", "ab-test", "video-segment"
];

function Metric({ label, value, detail }) {
  return <div className="ab-metric">
    <span>{label}</span>
    <strong>{value}</strong>
    <small>{detail}</small>
  </div>;
}

function formatValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function EvidenceViewer() {
  const [references, setReferences] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalCases, setTotalCases] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [caseFilter, setCaseFilter] = useState("");
  const [selected, setSelected] = useState(null);
  const [page, setPage] = useState(0);
  const pageSize = 100;

  async function loadEvidence() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(page * pageSize),
        ...(typeFilter !== "all" ? { source_type: typeFilter } : {}),
        ...(caseFilter.trim() ? { case_id: caseFilter.trim() } : ""),
        ...(search.trim() ? { search: search.trim() } : {})
      });

      const response = await fetch(
        `${API}/api/evidence?${params}`
      );
      if (!response.ok) throw new Error("Evidence records could not be loaded.");

      const data = await response.json();
      setReferences(Array.isArray(data.references) ? data.references : []);
      setTotal(Number(data.total_references) || 0);
      setTotalCases(Number(data.total_cases) || 0);
      setSelected(null);
    } catch (err) {
      setError(err.message || "Unable to connect to backend.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvidence();
  }, [page, typeFilter, caseFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(0);
      loadEvidence();
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const resolvedCount = useMemo(
    () => references.filter((item) => item.resolved).length,
    [references]
  );

  const typeCounts = useMemo(() => {
    const counts = {};
    references.forEach((item) => {
      counts[item.source_type] = (counts[item.source_type] || 0) + 1;
    });
    return counts;
  }, [references]);

  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="campaign-page">
      <div className="eyebrow">CAMPAIGN INTELLIGENCE / EVIDENCE VIEWER</div>

      <div className="ab-heading">
        <div>
          <h1>Evidence Viewer</h1>
          <p>Inspect source records behind campaign decisions and agent recommendations.</p>
        </div>
        <button className="secondary-button" onClick={loadEvidence} disabled={loading}>
          <RefreshCw size={14} className={loading ? "campaign-spin" : ""}/> Refresh
        </button>
      </div>

      {error && <div className="campaign-error">{error}</div>}

      <div className="ab-summary">
        <Metric label="EVIDENCE REFERENCES" value={number(total)} detail="Matching source references"/>
        <Metric label="CASES" value={number(totalCases)} detail="Generated request cases"/>
        <Metric label="LOADED RECORDS" value={number(references.length)} detail={`Page ${page + 1} of ${pages}`}/>
        <Metric label="RESOLVED" value={number(resolvedCount)} detail="On current page"/>
      </div>

      <section className="campaign-section">
        <div className="ab-heading">
          <div>
            <h2>Source Records</h2>
            <p>References are resolved against the original dataset and SQLite records.</p>
          </div>
        </div>

        <div className="campaign-toolbar">
          <div className="campaign-search">
            <Search size={15}/>
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
              placeholder="Search source ID, case, record fields..."
            />
          </div>

          <div className="campaign-filter">
            <Filter size={14}/>
            <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(0); }}>
              <option value="all">All source types</option>
              {sourceTypes.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          <div className="campaign-search">
            <input
              value={caseFilter}
              onChange={(e) => { setCaseFilter(e.target.value); setPage(0); }}
              placeholder="Filter by case ID..."
            />
          </div>
        </div>

        <div className="evidence-type-label">COUNTS ON THIS PAGE</div>
        <div className="evidence-type-summary">
          {sourceTypes.map((type) => (
            <button
              key={type}
              className={`evidence-type-chip ${typeFilter === type ? "active" : ""}`}
              onClick={() => { setTypeFilter(typeFilter === type ? "all" : type); setPage(0); }}
            >
              {type} <strong>{number(typeCounts[type] || 0)}</strong>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="campaign-empty">Loading source records...</div>
        ) : references.length === 0 ? (
          <div className="campaign-empty">
            <FileSearch size={25}/>
            <strong>No matching evidence found</strong>
            <span>Try changing the search or filters.</span>
          </div>
        ) : (
          <div className="evidence-list">
            {references.map((item, index) => {
              const key = `${item.case_id}-${item.source_id}-${index}`;
              const open = selected === key;
              return (
                <div className="evidence-record" key={key}>
                  <button
                    className="evidence-record-header"
                    onClick={() => setSelected(open ? null : key)}
                  >
                    <div className="evidence-record-main">
                      <span className="evidence-source-icon"><Database size={16}/></span>
                      <div>
                        <strong>{item.source_id}</strong>
                        <span>{item.case_id} · {item.source_type}</span>
                        <p>{item.detail}</p>
                      </div>
                    </div>
                    <div className="evidence-record-status">
                      {item.resolved ? (
                        <span className="evidence-resolved"><CheckCircle2 size={14}/> Resolved</span>
                      ) : (
                        <span className="evidence-unresolved"><AlertCircle size={14}/> Unresolved</span>
                      )}
                      {open ? <ChevronUp size={17}/> : <ChevronDown size={17}/>}
                    </div>
                  </button>

                  {open && (
                    <div className="evidence-record-body">
                      {!item.resolved ? (
                        <p>Original source record was not found.</p>
                      ) : item.records.map((record, recordIndex) => (
                        <div className="evidence-source-record" key={recordIndex}>
                          <div className="evidence-source-record-title">
                            Original source record {recordIndex + 1}
                          </div>
                          {Object.entries(record).map(([field, value]) => (
                            <div className="evidence-field" key={field}>
                              <span>{field.replaceAll("_", " ")}</span>
                              <strong>{formatValue(value)}</strong>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="evidence-pagination">
          <span>Showing {total ? number(page * pageSize + 1) : 0}–{number(Math.min((page + 1) * pageSize, total))} of {number(total)}</span>
          <div>
            <button className="secondary-button" disabled={page === 0 || loading} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <span>Page {page + 1} / {pages}</span>
            <button className="secondary-button" disabled={page + 1 >= pages || loading} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      </section>
    </div>
  );
}

