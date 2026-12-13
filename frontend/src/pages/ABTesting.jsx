import { useEffect, useMemo, useState } from "react";
import {
  Search, RefreshCw, FlaskConical, Layers3,
  ChevronDown, ChevronUp, Activity, CheckCircle2, Clock3
} from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";

const money = (value) => new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 2
}).format(Number(value) || 0);

const number = (value) => new Intl.NumberFormat("en-IN").format(Number(value) || 0);

const percent = (value) => `${(Number(value) * 100).toFixed(2)}%`;

function Metric({ label, value, detail }) {
  return (
    <div className="ab-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}

function ReportStatus({ settlesOn }) {
  return settlesOn
    ? <span className="ab-status settled"><CheckCircle2 size={12}/> Settled</span>
    : <span className="ab-status pending"><Clock3 size={12}/> Pending</span>;
}

export default function ABTesting() {
  const [experiments, setExperiments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [armFilter, setArmFilter] = useState("all");
  const [selected, setSelected] = useState(null);

  async function loadExperiments() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API}/api/experiments`);
      if (!response.ok) throw new Error("Experiment data could not be loaded.");

      const data = await response.json();
      setExperiments(Array.isArray(data.experiments) ? data.experiments : []);
    } catch (err) {
      setError(err.message || "Unable to connect to the backend.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExperiments();
  }, []);

  const filtered = useMemo(() => {
    return experiments.filter((experiment) => {
      const text = [
        experiment.comparison_id,
        ...experiment.arms.flatMap((arm) => [
          arm.arm_id, arm.changed_element, arm.held_fixed
        ])
      ].join(" ").toLowerCase();

      const matchesSearch = text.includes(search.toLowerCase());
      const matchesArms = armFilter === "all" ||
        experiment.arms.length === Number(armFilter);

      return matchesSearch && matchesArms;
    });
  }, [experiments, search, armFilter]);

  const totalArms = experiments.reduce((sum, item) => sum + item.arms.length, 0);
  const totalReports = experiments.reduce((sum, item) =>
    sum + item.arms.reduce((armSum, arm) =>
      armSum + arm.outcomes.length + arm.secondary_metrics.length, 0), 0);

  return (
    <div className="campaign-page ab-page">
      <div className="eyebrow">CAMPAIGN INTELLIGENCE / EXPERIMENTS</div>
      <div className="ab-heading">
        <div>
          <h1>A/B Testing</h1>
          <p>Compare experiment arms and review their delivery and outcome evidence.</p>
        </div>
        <button className="secondary-button" onClick={loadExperiments} disabled={loading}>
          <RefreshCw size={14} className={loading ? "campaign-spin" : ""}/> Refresh
        </button>
      </div>

      {error && <div className="campaign-error">{error}</div>}

      <div className="ab-summary">
        <Metric label="EXPERIMENTS" value={number(experiments.length)} detail="Recorded comparisons"/>
        <Metric label="EXPERIMENT ARMS" value={number(totalArms)} detail="Control and treatment arms"/>
        <Metric label="EVIDENCE REPORTS" value={number(totalReports)} detail="Primary and secondary reports"/>
        <Metric label="VISIBLE EXPERIMENTS" value={number(filtered.length)} detail="Current filtered results"/>
      </div>

      <div className="campaign-controls ab-controls">
        <label className="campaign-search">
          <Search size={15}/>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search comparison, arm or changed element..."
          />
        </label>
        <select value={armFilter} onChange={(event) => setArmFilter(event.target.value)}>
          <option value="all">All arm counts</option>
          <option value="2">2 arms</option>
          <option value="3">3 arms</option>
        </select>
        <span className="campaign-result-count">{filtered.length} RESULTS</span>
      </div>

      {loading ? (
        <div className="campaign-empty">Loading experiment evidence...</div>
      ) : !filtered.length ? (
        <div className="campaign-empty">No experiments match the current filters.</div>
      ) : (
        <div className="ab-list">
          {filtered.map((experiment) => {
            const isOpen = selected === experiment.comparison_id;

            return (
              <section className="ab-experiment" key={experiment.comparison_id}>
                <button
                  className="ab-experiment-head"
                  onClick={() => setSelected(isOpen ? null : experiment.comparison_id)}
                >
                  <div className="ab-experiment-id">
                    <span className="ab-icon"><FlaskConical size={17}/></span>
                    <div>
                      <strong>{experiment.comparison_id}</strong>
                      <small>{experiment.arms.length} experiment arms</small>
                    </div>
                  </div>
                  <div className="ab-head-right">
                    <span><Layers3 size={13}/> {experiment.arms.length} ARMS</span>
                    {isOpen ? <ChevronUp size={17}/> : <ChevronDown size={17}/>}
                  </div>
                </button>

                {isOpen && (
                  <div className="ab-experiment-body">
                    <div className="ab-arm-grid">
                      {experiment.arms.map((arm, index) => {
                        const delivery = arm.delivery || {};
                        const impressions = Number(delivery.impressions) || 0;
                        const clicks = Number(delivery.clicks) || 0;
                        const interactions = Number(delivery.interactions) || 0;

                        return (
                          <article className="ab-arm" key={arm.arm_id}>
                            <div className="ab-arm-title">
                              <div>
                                <span className="eyebrow">ARM {index + 1}</span>
                                <h3>{arm.arm_id}</h3>
                              </div>
                              <span className="ab-arm-tag">{index === 0 ? "CONTROL" : "VARIANT"}</span>
                            </div>

                            <p className="ab-description">{arm.changed_element}</p>

                            {arm.ad_catalog && (
                              <div className="ab-served-ad">
                                <div className="ab-served-ad-heading">
                                  <div>
                                    <span className="eyebrow">ACTUAL SERVED CREATIVE</span>
                                    <h4>{arm.ad_catalog.brand || "Brand not available"}</h4>
                                  </div>
                                  <span className="ab-ad-source">
                                    {arm.ad_catalog.ad_source || "Source unavailable"}
                                  </span>
                                </div>

                                <p className="ab-ad-copy">{arm.ad_catalog.ad_copy || "No ad copy recorded."}</p>

                                <div className="ab-ad-details">
                                  <span><small>AD ID</small><strong>{arm.ad_catalog.ad_id || "?"}</strong></span>
                                  <span><small>CAMPAIGN</small><strong>{arm.ad_catalog.campaign_id || "?"}</strong></span>
                                  <span><small>CALL TO ACTION</small><strong>{arm.ad_catalog.cta || "?"}</strong></span>
                                </div>

                                <div className="ab-ad-media">
                                  <small>MEDIA PATH</small>
                                  <code>{arm.ad_catalog.media_path || "Not recorded"}</code>
                                </div>
                              </div>
                            )}

                            {!arm.ad_catalog && (
                              <p className="ab-muted">No matching served ad catalog record for this delivery.</p>
                            )}

                            <div className="ab-delivery-grid">
                              <Metric label="IMPRESSIONS" value={number(impressions)}/>
                              <Metric label="CLICKS" value={number(clicks)} detail="Click-through rate"/>
                              <Metric label="CTR" value={impressions ? percent(clicks / impressions) : "—"}/>
                              <Metric label="INTERACTIONS" value={number(interactions)}/>
                              <Metric label="SPEND" value={money(delivery.spend_usd)}/>
                              <Metric label="DELIVERY DATE" value={delivery.delivery_date || "—"}/>
                            </div>

                            <div className="ab-evidence-section">
                              <h4><Activity size={14}/> Primary outcome reports</h4>
                              {arm.outcomes.filter((report) => report.stage === "outcome").length ? (
                                arm.outcomes.filter((report) => report.stage === "outcome").map((report, i) => (
                                  <div className="ab-report" key={`${report.report_id}-${i}`}>
                                    <div>
                                      <strong>{report.event}</strong>
                                      <small>{number(report.count)} outcomes · Reported {report.reported_on}</small>
                                    </div>
                                    <ReportStatus settlesOn={report.settles_on}/>
                                  </div>
                                ))
                              ) : <p className="ab-muted">No primary outcome reports.</p>}

                              <h4>Secondary metrics</h4>
                              {arm.secondary_metrics.length ? arm.secondary_metrics.map((report, i) => (
                                <div className="ab-report" key={`${report.report_id}-${i}`}>
                                  <div>
                                    <strong>{report.metric}</strong>
                                    <small>
                                      {number(report.numerator)} / {number(report.denominator)}
                                      {report.denominator ? ` · ${percent(report.numerator / report.denominator)}` : ""}
                                      {" · "}{report.window_days}-day window
                                    </small>
                                  </div>
                                  <ReportStatus settlesOn={report.settles_on}/>
                                </div>
                              )) : <p className="ab-muted">No secondary reports.</p>}
                            </div>

                            <div className="ab-fixed">
                              <strong>Held fixed</strong>
                              <p>{arm.held_fixed || "Not provided."}</p>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                    <p className="ab-disclaimer">
                      Evidence is shown as reported. Pending reports are not treated as settled.
                      No statistical significance or experiment winner is inferred by this view.
                    </p>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
