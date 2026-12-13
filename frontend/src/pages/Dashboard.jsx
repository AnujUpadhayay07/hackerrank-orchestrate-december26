import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Papa from "papaparse";
import {
  ArrowUpRight, Play, Database, Wallet,
  FileSearch, Palette, CircleHelp
} from "lucide-react";

const numberFormat = new Intl.NumberFormat("en-IN");

const formatNumber = (value) => numberFormat.format(value || 0);

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value || 0);

function parseArray(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function objectiveLabel(name) {
  const labels = {
    cost_per_outcome: "Cost per outcome",
    max_confirmed_outcomes: "Max confirmed outcomes",
    net_value: "Net value",
  };
  return labels[name] || "Unclassified";
}

function buildSummary(rows) {
  const summary = {
    cases: rows.length,
    allocations: 0,
    evidence: 0,
    creatives: 0,
    creativeCases: 0,
    comparisonCases: 0,
    casesWithAllocations: 0,
    casesWithoutAllocations: 0,
    unallocatedBudget: 0,
    objectives: {
      cost_per_outcome: 0,
      max_confirmed_outcomes: 0,
      net_value: 0,
    },
  };

  rows.forEach((row) => {
    const allocations = parseArray(row.allocations_json);
    const metrics = parseArray(row.decision_metrics_json);
    const evidence = parseArray(row.evidence_refs_json);
    const creatives = parseArray(row.creative_recommendations_json);
    const comparisons = parseArray(row.comparisons_json);

    summary.allocations += allocations.length;
    summary.evidence += evidence.length;
    summary.creatives += creatives.length;
    summary.creativeCases += creatives.length > 0 ? 1 : 0;
    summary.comparisonCases += comparisons.length > 0 ? 1 : 0;
    summary.unallocatedBudget += Number(row.unallocated_budget_usd) || 0;

    if (allocations.length > 0) {
      summary.casesWithAllocations += 1;
    } else {
      summary.casesWithoutAllocations += 1;
    }

    const metricMap = new Map();

    metrics.forEach((metric) => {
      const key = `${metric.ad_variant_id}|${metric.scope?.scope_id || ""}`;
      metricMap.set(key, metric.primary?.name);
    });

    allocations.forEach((allocation) => {
      const key = `${allocation.ad_variant_id}|${allocation.scope?.scope_id || ""}`;
      const objective = metricMap.get(key);

      if (Object.prototype.hasOwnProperty.call(summary.objectives, objective)) {
        summary.objectives[objective] += 1;
      }
    });
  });

  return summary;
}

function MetricCard({ label, value, note, icon: Icon }) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <span className="metric-icon"><Icon size={17} /></span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-note">{note}</div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadDataset() {
      try {
        const response = await fetch("/data/output.csv");

        if (!response.ok) {
          throw new Error("Could not load public/data/output.csv");
        }

        const csvText = await response.text();

        Papa.parse(csvText, {
          header: true,
          skipEmptyLines: true,
          complete: (result) => {
            if (!active) return;

            if (result.errors.length > 0) {
              setError("The CSV contains parsing errors. Please verify output.csv.");
              setLoading(false);
              return;
            }

            const validRows = result.data.filter((row) => row.case_id);

            if (validRows.length === 0) {
              setError("No valid campaign cases were found in the CSV.");
              setLoading(false);
              return;
            }

            setSummary(buildSummary(validRows));
            setLoading(false);
          },
          error: () => {
            if (active) {
              setError("Unable to parse the campaign dataset.");
              setLoading(false);
            }
          },
        });
      } catch (err) {
        if (active) {
          setError(err.message || "Unable to load the dataset.");
          setLoading(false);
        }
      }
    }

    loadDataset();

    return () => {
      active = false;
    };
  }, []);

  const objectiveRows = summary
    ? [
        { key: "cost_per_outcome", label: "Cost per outcome", color: "green-dot" },
        { key: "max_confirmed_outcomes", label: "Max confirmed outcomes", color: "blue-dot" },
        { key: "net_value", label: "Net value", color: "grey-dot" },
      ]
    : [];

  const maxObjective = summary
    ? Math.max(...Object.values(summary.objectives), 1)
    : 1;

  return (
    <div className="dashboard">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            DATASET OVERVIEW <span className="eyebrow-line" />
          </div>
          <h1>Campaign overview</h1>
          <p className="page-subtitle">
            An overview of the campaign decisions generated in your dataset.
          </p>
        </div>

        <button className="primary-button" onClick={() => navigate("/run-agent")}>
          <Play size={15} fill="currentColor" />
          Run agent
          <ArrowUpRight size={15} />
        </button>
      </div>

      <div className="data-notice">
        <span className="notice-mark"><Database size={14} /></span>
        <span>Metrics are calculated directly from the local output.csv dataset.</span>
        <span className="notice-label">LOCAL CSV DATA</span>
      </div>

      {loading && <div className="panel" style={{ padding: 28 }}>Loading campaign dataset...</div>}

      {error && (
        <div className="panel" style={{ padding: 24 }}>
          <strong>Dataset unavailable</strong>
          <p className="page-subtitle">{error}</p>
          <p className="metric-note">Expected file: frontend/public/data/output.csv</p>
        </div>
      )}

      {summary && (
        <>
          <section className="metrics-grid">
            <MetricCard
              label="Campaign cases"
              value={formatNumber(summary.cases)}
              note="Valid records in CSV"
              icon={Database}
            />
            <MetricCard
              label="Budget allocations"
              value={formatNumber(summary.allocations)}
              note="Allocation records in CSV"
              icon={Wallet}
            />
            <MetricCard
              label="Evidence references"
              value={formatNumber(summary.evidence)}
              note="References across campaign cases"
              icon={FileSearch}
            />
            <MetricCard
              label="Creative recommendations"
              value={formatNumber(summary.creatives)}
              note={`${formatNumber(summary.creativeCases)} cases with recommendations`}
              icon={Palette}
            />
          </section>

          <section className="dashboard-grid">
            <div className="panel objectives-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-title">Allocation by objective</div>
                  <div className="panel-description">
                    Objectives matched against allocation decision metrics
                  </div>
                </div>
              </div>

              <div className="objective-total">
                <strong>{formatNumber(summary.allocations)}</strong>
                <span>Total allocation records</span>
              </div>

              {objectiveRows.map((item) => {
                const count = summary.objectives[item.key];
                const percentage = summary.allocations
                  ? (count / summary.allocations) * 100
                  : 0;

                return (
                  <div key={item.key}>
                    <div className="objective-row">
                      <div className="objective-label">
                        <span className={`objective-dot ${item.color}`} />
                        {item.label}
                      </div>
                      <strong>{formatNumber(count)}</strong>
                    </div>
                    <div className={`objective-track ${item.key === "max_confirmed_outcomes" ? "blue-track" : item.key === "net_value" ? "grey-track" : ""}`}>
                      <span style={{ width: `${(count / maxObjective) * 100}%` }} />
                    </div>
                    <div className="metric-note" style={{ marginBottom: 12 }}>
                      {percentage.toFixed(1)}% of all allocation records
                    </div>
                  </div>
                );
              })}

              <div className="chart-footnote">
                <CircleHelp size={13} />
                Allocations are classified by matching ad and scope to their primary decision metric.
              </div>
            </div>

            <div className="panel objectives-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-title">Dataset coverage</div>
                  <div className="panel-description">
                    Actual record coverage in output.csv
                  </div>
                </div>
              </div>

              <div className="objective-total">
                <strong>{formatNumber(summary.cases)}</strong>
                <span>Total campaign cases</span>
              </div>

              <div className="objective-row">
                <span>Cases with allocations</span>
                <strong>{formatNumber(summary.casesWithAllocations)}</strong>
              </div>
              <div className="objective-row">
                <span>Cases without allocations</span>
                <strong>{formatNumber(summary.casesWithoutAllocations)}</strong>
              </div>
              <div className="objective-row">
                <span>Cases with comparisons</span>
                <strong>{formatNumber(summary.comparisonCases)}</strong>
              </div>
              <div className="objective-row">
                <span>Cases with creative recommendations</span>
                <strong>{formatNumber(summary.creativeCases)}</strong>
              </div>

              <div className="objective-insight">
                <span>$</span>
                <p>
                  Total unallocated budget in dataset:{" "}
                  <strong>{formatCurrency(summary.unallocatedBudget)}</strong>
                </p>
              </div>
            </div>
          </section>

          <section className="panel runs-panel">
            <div className="panel-header">
              <div>
                <div className="panel-title">Dataset records</div>
                <div className="panel-description">
                  Summary of the loaded source file, not agent execution history
                </div>
              </div>
            </div>
            <div className="table-scroll">
              <table className="runs-table">
                <thead>
                  <tr>
                    <th>DATA FIELD</th>
                    <th>RECORD COUNT / VALUE</th>
                    <th>SOURCE</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Campaign cases</td>
                    <td>{formatNumber(summary.cases)}</td>
                    <td className="time-cell">output.csv</td>
                  </tr>
                  <tr>
                    <td>Allocation records</td>
                    <td>{formatNumber(summary.allocations)}</td>
                    <td className="time-cell">allocations_json</td>
                  </tr>
                  <tr>
                    <td>Evidence references</td>
                    <td>{formatNumber(summary.evidence)}</td>
                    <td className="time-cell">evidence_refs_json</td>
                  </tr>
                  <tr>
                    <td>Comparison cases</td>
                    <td>{formatNumber(summary.comparisonCases)}</td>
                    <td className="time-cell">comparisons_json</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <div className="dashboard-bottom-note">
        Built for transparent campaign decisions.{" "}
        <span>Every allocation should have a reason.</span>
      </div>
    </div>
  );
}
