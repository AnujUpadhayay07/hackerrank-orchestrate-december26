import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";
import { Search, RefreshCw, Target, Wallet, CheckCircle2, CircleDashed, ChevronDown, ChevronUp } from "lucide-react";

const numberFormat = new Intl.NumberFormat("en-IN");
const moneyFormat = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 2,
});

const money = (value) => moneyFormat.format(Number(value) || 0);
const number = (value) => numberFormat.format(Number(value) || 0);

function parseArray(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const objectiveNames = {
  net_value: "Net value",
  cost_per_outcome: "Cost per outcome",
  max_confirmed_outcomes: "Max confirmed outcomes",
};

export default function CampaignAnalysis() {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [objective, setObjective] = useState("all");
  const [selected, setSelected] = useState(null);

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [requestsResponse, outputResponse] = await Promise.all([
        fetch("/data/marketing_requests.csv"),
        fetch("/data/output.csv"),
      ]);

      if (!requestsResponse.ok || !outputResponse.ok) {
        throw new Error("Campaign data files could not be loaded.");
      }

      const [requestsText, outputText] = await Promise.all([
        requestsResponse.text(),
        outputResponse.text(),
      ]);

      const requests = Papa.parse(requestsText, {
        header: true, skipEmptyLines: true,
      }).data;

      const outputs = Papa.parse(outputText, {
        header: true, skipEmptyLines: true,
      }).data;

      const outputMap = new Map(outputs.map((row) => [row.case_id, row]));
      const grouped = new Map();

      requests.forEach((request) => {
        const campaignId = request.campaign_id;
        if (!campaignId) return;

        if (!grouped.has(campaignId)) {
          grouped.set(campaignId, {
            id: campaignId,
            cases: [],
            objectives: {},
            allocatedCases: 0,
            allocationCount: 0,
            allocatedBudget: 0,
            unallocatedBudget: 0,
            confirmedOutcomes: 0,
            evidenceCount: 0,
            creativeCount: 0,
          });
        }

        const campaign = grouped.get(campaignId);
        const output = outputMap.get(request.case_id);
        const allocations = parseArray(output?.allocations_json);
        const metrics = parseArray(output?.decision_metrics_json);
        const evidence = parseArray(output?.evidence_refs_json);
        const creatives = parseArray(output?.creative_recommendations_json);

        campaign.cases.push({
          ...request,
          output,
          allocations,
          metrics,
          evidence,
          creatives,
        });

        campaign.objectives[request.objective] =
          (campaign.objectives[request.objective] || 0) + 1;

        if (output) {
          campaign.unallocatedBudget += Number(output.unallocated_budget_usd) || 0;
          campaign.allocationCount += allocations.length;
          campaign.allocatedBudget += allocations.reduce(
            (sum, item) => sum + (Number(item.allocation_usd) || 0), 0
          );
          if (allocations.length) campaign.allocatedCases += 1;

          campaign.confirmedOutcomes += metrics.reduce(
            (sum, item) => sum + (Number(item.qualifying_outcomes) || 0), 0
          );
          campaign.evidenceCount += evidence.length;
          campaign.creativeCount += creatives.length;
        }
      });

      setCampaigns(
        [...grouped.values()].sort((a, b) => b.cases.length - a.cases.length)
      );
    } catch (err) {
      setError(err.message || "Unable to load campaign data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const filtered = useMemo(() => campaigns.filter((campaign) => {
    const matchesSearch = campaign.id.toLowerCase().includes(search.toLowerCase());
    const matchesObjective =
      objective === "all" || Object.keys(campaign.objectives).includes(objective);
    return matchesSearch && matchesObjective;
  }), [campaigns, search, objective]);

  const totals = useMemo(() => filtered.reduce((sum, campaign) => ({
    campaigns: sum.campaigns + 1,
    cases: sum.cases + campaign.cases.length,
    allocatedCases: sum.allocatedCases + campaign.allocatedCases,
    allocatedBudget: sum.allocatedBudget + campaign.allocatedBudget,
    unallocatedBudget: sum.unallocatedBudget + campaign.unallocatedBudget,
  }), {
    campaigns: 0, cases: 0, allocatedCases: 0,
    allocatedBudget: 0, unallocatedBudget: 0,
  }), [filtered]);

  return (
    <main className="campaign-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> CAMPAIGN INTELLIGENCE</div>
          <h1>Campaign Analysis</h1>
          <p className="page-subtitle">
            Explore campaign requests and the agent's recorded allocation decisions.
          </p>
        </div>
        <button className="secondary-button" onClick={loadData} disabled={loading}>
          <RefreshCw size={14} className={loading ? "campaign-spin" : ""} />
          Refresh data
        </button>
      </div>

      <div className="data-notice">
        <span className="notice-mark">i</span>
        Joined original marketing requests with generated agent output using case ID.
        <span className="notice-label">LOCAL DATA</span>
      </div>

      {error && <div className="campaign-error">{error}</div>}

      {loading ? (
        <div className="campaign-empty">Loading campaign records...</div>
      ) : (
        <>
          <section className="metrics-grid campaign-metrics">
            <article className="metric-card">
              <div className="metric-top">Campaigns <span className="metric-icon"><Target size={15}/></span></div>
              <div className="metric-value">{number(totals.campaigns)}</div>
              <div className="metric-note">Campaign IDs in filtered requests</div>
            </article>
            <article className="metric-card">
              <div className="metric-top">Total requests <span className="metric-icon blue">CR</span></div>
              <div className="metric-value">{number(totals.cases)}</div>
              <div className="metric-note">Original marketing requests</div>
            </article>
            <article className="metric-card">
              <div className="metric-top">Allocated budget <span className="metric-icon green"><Wallet size={15}/></span></div>
              <div className="metric-value">{money(totals.allocatedBudget)}</div>
              <div className="metric-note">Sum of recorded allocations</div>
            </article>
            <article className="metric-card">
              <div className="metric-top">Allocated cases <span className="metric-icon"><CheckCircle2 size={15}/></span></div>
              <div className="metric-value">{number(totals.allocatedCases)}</div>
              <div className="metric-note">Requests with at least one allocation</div>
            </article>
          </section>

          <section className="panel campaign-controls">
            <div className="campaign-search">
              <Search size={15}/>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search campaign ID..."
              />
            </div>
            <select value={objective} onChange={(event) => setObjective(event.target.value)}>
              <option value="all">All objectives</option>
              <option value="net_value">Net value</option>
              <option value="cost_per_outcome">Cost per outcome</option>
              <option value="max_confirmed_outcomes">Max confirmed outcomes</option>
            </select>
            <span className="campaign-result-count">{filtered.length} campaigns</span>
          </section>

          <section className="panel campaign-table-panel">
            <div className="panel-header">
              <div>
                <div className="panel-title">Campaign performance overview</div>
                <div className="panel-description">
                  Aggregated from available request and agent output records.
                </div>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="campaign-empty">No campaigns match this filter.</div>
            ) : (
              <div className="table-scroll">
                <table className="runs-table campaign-table">
                  <thead>
                    <tr>
                      <th>CAMPAIGN</th>
                      <th>REQUESTS</th>
                      <th>ALLOCATED CASES</th>
                      <th>ALLOCATIONS</th>
                      <th>ALLOCATED BUDGET</th>
                      <th>UNALLOCATED BUDGET</th>
                      <th>OBJECTIVES</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((campaign) => (
                      <>
                        <tr key={campaign.id}>
                          <td className="run-id">{campaign.id}</td>
                          <td>{number(campaign.cases.length)}</td>
                          <td>{number(campaign.allocatedCases)}</td>
                          <td>{number(campaign.allocationCount)}</td>
                          <td>{money(campaign.allocatedBudget)}</td>
                          <td>{money(campaign.unallocatedBudget)}</td>
                          <td>
                            {Object.entries(campaign.objectives)
                              .map(([key, count]) => `${objectiveNames[key] || key}: ${count}`)
                              .join(" · ")}
                          </td>
                          <td>
                            <button
                              className="campaign-expand"
                              onClick={() => setSelected(selected === campaign.id ? null : campaign.id)}
                              aria-label="Toggle campaign details"
                            >
                              {selected === campaign.id ? <ChevronUp size={15}/> : <ChevronDown size={15}/>}
                            </button>
                          </td>
                        </tr>
                        {selected === campaign.id && (
                          <tr key={`${campaign.id}-details`}>
                            <td colSpan="8">
                              <div className="campaign-detail">
                                <div className="campaign-detail-stats">
                                  <span>Confirmed outcomes: <strong>{number(campaign.confirmedOutcomes)}</strong></span>
                                  <span>Evidence references: <strong>{number(campaign.evidenceCount)}</strong></span>
                                  <span>Creative recommendations: <strong>{number(campaign.creativeCount)}</strong></span>
                                </div>
                                <div className="campaign-case-list">
                                  {campaign.cases.map((item) => (
                                    <details key={item.case_id}>
                                      <summary>
                                        <span>{item.case_id}</span>
                                        <span>{objectiveNames[item.objective] || item.objective}</span>
                                        <span>{money(item.budget_usd)} request budget</span>
                                        <span className={item.allocations.length ? "campaign-allocated" : "campaign-unallocated"}>
                                          {item.allocations.length ? "Allocated" : "No allocation"}
                                        </span>
                                      </summary>
                                      <p>{item.question}</p>
                                      <div className="campaign-allocation-list">
                                        {item.allocations.length ? item.allocations.map((allocation, index) => (
                                          <span key={`${item.case_id}-${index}`}>
                                            {allocation.ad_variant_id} · {allocation.scope?.scope_id || "Scope unavailable"} · {money(allocation.allocation_usd)}
                                          </span>
                                        )) : <span>No allocation recorded in output.</span>}
                                      </div>
                                    </details>
                                  ))}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <p className="dashboard-bottom-note">
            <CircleDashed size={12} style={{verticalAlign:"middle"}} /> Figures are calculated from the loaded CSV records. Missing output matches are not counted as agent decisions.
          </p>
        </>
      )}
    </main>
  );
}
