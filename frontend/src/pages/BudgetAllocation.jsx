import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";
import { Search, RefreshCw, Wallet, CheckCircle2, CircleDashed, AlertCircle } from "lucide-react";

const moneyFormat = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 2,
});
const numberFormat = new Intl.NumberFormat("en-IN");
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

export default function BudgetAllocation() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [campaign, setCampaign] = useState("all");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [requestResponse, outputResponse] = await Promise.all([
        fetch("/data/marketing_requests.csv"),
        fetch("/data/output.csv"),
      ]);

      if (!requestResponse.ok || !outputResponse.ok) {
        throw new Error("Allocation data files could not be loaded.");
      }

      const [requestText, outputText] = await Promise.all([
        requestResponse.text(),
        outputResponse.text(),
      ]);

      const requests = Papa.parse(requestText, {
        header: true, skipEmptyLines: true,
      }).data;

      const outputs = Papa.parse(outputText, {
        header: true, skipEmptyLines: true,
      }).data;

      const outputMap = new Map(outputs.map((row) => [row.case_id, row]));
      const joined = requests.map((request) => {
        const output = outputMap.get(request.case_id);
        const allocations = parseArray(output?.allocations_json);

        return {
          ...request,
          output,
          allocations: allocations.map((item, index) => ({
            ...item,
            allocationKey: `${request.case_id}-${index}`,
          })),
          unallocated: Number(output?.unallocated_budget_usd) || 0,
        };
      });

      setRecords(joined);
    } catch (err) {
      setError(err.message || "Unable to load allocation data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const campaigns = useMemo(
    () => [...new Set(records.map((item) => item.campaign_id).filter(Boolean))].sort(),
    [records]
  );

  const allocations = useMemo(() => records.flatMap((record) =>
    record.allocations.map((allocation) => ({
      ...allocation,
      caseId: record.case_id,
      campaignId: record.campaign_id,
      objective: record.objective,
      requestBudget: Number(record.budget_usd) || 0,
    }))
  ), [records]);

  const filtered = useMemo(() => allocations.filter((item) => {
    const query = search.toLowerCase();
    const matchesSearch = [
      item.caseId, item.campaignId, item.ad_variant_id, item.scope?.scope_id,
    ].some((value) => String(value || "").toLowerCase().includes(query));

    const matchesCampaign = campaign === "all" || item.campaignId === campaign;
    const matchesStatus = status === "all" || status === "allocated";
    return matchesSearch && matchesCampaign && matchesStatus;
  }), [allocations, search, campaign, status]);

  const unallocatedRecords = useMemo(() => records.filter((record) => {
    if (record.allocations.length) return false;
    const query = search.toLowerCase();
    const matchesSearch = [
      record.case_id, record.campaign_id, record.objective,
    ].some((value) => String(value || "").toLowerCase().includes(query));
    const matchesCampaign = campaign === "all" || record.campaign_id === campaign;
    return matchesSearch && matchesCampaign;
  }), [records, search, campaign]);

  const totals = useMemo(() => {
    const allocatedBudget = allocations.reduce(
      (sum, item) => sum + (Number(item.allocation_usd) || 0), 0
    );
    const remainingBudget = records.reduce(
      (sum, item) => sum + item.unallocated, 0
    );
    const allocatedCases = records.filter((item) => item.allocations.length > 0).length;

    return {
      requests: records.length,
      allocationCount: allocations.length,
      allocatedBudget,
      remainingBudget,
      allocatedCases,
      unallocatedCases: records.filter((item) => item.output && !item.allocations.length).length,
    };
  }, [records, allocations]);

  return (
    <main className="campaign-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> CAMPAIGN INTELLIGENCE</div>
          <h1>Budget Allocation</h1>
          <p className="page-subtitle">
            Inspect how the agent distributed request budgets across eligible ad variants and scopes.
          </p>
        </div>
        <button className="secondary-button" onClick={loadData} disabled={loading}>
          <RefreshCw size={14} className={loading ? "campaign-spin" : ""} />
          Refresh data
        </button>
      </div>

      <div className="data-notice">
        <span className="notice-mark">i</span>
        Allocation records are read from generated agent output and matched with original requests.
        <span className="notice-label">LOCAL DATA</span>
      </div>

      {error && <div className="campaign-error">{error}</div>}

      {loading ? (
        <div className="campaign-empty">Loading allocation records...</div>
      ) : (
        <>
          <section className="metrics-grid campaign-metrics">
            <article className="metric-card">
              <div className="metric-top">Allocated budget <span className="metric-icon green"><Wallet size={15}/></span></div>
              <div className="metric-value">{money(totals.allocatedBudget)}</div>
              <div className="metric-note">Sum of recorded allocations</div>
            </article>
            <article className="metric-card">
              <div className="metric-top">Remaining budget <span className="metric-icon"><CircleDashed size={15}/></span></div>
              <div className="metric-value">{money(totals.remainingBudget)}</div>
              <div className="metric-note">Unallocated amount across requests</div>
            </article>
            <article className="metric-card">
              <div className="metric-top">Allocation records <span className="metric-icon"><CheckCircle2 size={15}/></span></div>
              <div className="metric-value">{number(totals.allocationCount)}</div>
              <div className="metric-note">Individual recorded placements</div>
            </article>
            <article className="metric-card">
              <div className="metric-top">Unallocated cases <span className="metric-icon blue"><AlertCircle size={15}/></span></div>
              <div className="metric-value">{number(totals.unallocatedCases)}</div>
              <div className="metric-note">Cases with output and no allocation</div>
            </article>
          </section>

          <section className="panel campaign-controls">
            <div className="campaign-search">
              <Search size={15}/>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search case, campaign, ad variant or scope..."
              />
            </div>
            <select value={campaign} onChange={(event) => setCampaign(event.target.value)}>
              <option value="all">All campaigns</option>
              {campaigns.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All records</option>
              <option value="allocated">Allocated only</option>
            </select>
            <span className="campaign-result-count">{filtered.length} allocations</span>
          </section>

          <section className="panel campaign-table-panel">
            <div className="panel-header">
              <div>
                <div className="panel-title">Recorded allocations</div>
                <div className="panel-description">
                  Each row represents an allocation stored in output.csv.
                </div>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="campaign-empty">No allocation records match this filter.</div>
            ) : (
              <div className="table-scroll">
                <table className="runs-table campaign-table">
                  <thead>
                    <tr>
                      <th>CASE ID</th>
                      <th>CAMPAIGN</th>
                      <th>AD VARIANT</th>
                      <th>SCOPE</th>
                      <th>OBJECTIVE</th>
                      <th>ALLOCATION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => (
                      <tr key={item.allocationKey}>
                        <td className="run-id">{item.caseId}</td>
                        <td>{item.campaignId}</td>
                        <td>{item.ad_variant_id || "—"}</td>
                        <td>{item.scope?.scope_id || "—"}</td>
                        <td>{objectiveNames[item.objective] || item.objective}</td>
                        <td><strong>{money(item.allocation_usd)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel campaign-table-panel" style={{marginTop: 18}}>
            <div className="panel-header">
              <div>
                <div className="panel-title">Cases without allocations</div>
                <div className="panel-description">
                  Requests with a matching output record but no recorded allocation. This does not by itself indicate an agent error.
                </div>
              </div>
              <span className="campaign-result-count">{unallocatedRecords.length} cases</span>
            </div>

            {unallocatedRecords.length === 0 ? (
              <div className="campaign-empty">No unallocated cases match this filter.</div>
            ) : (
              <div className="table-scroll">
                <table className="runs-table campaign-table">
                  <thead>
                    <tr>
                      <th>CASE ID</th>
                      <th>CAMPAIGN</th>
                      <th>OBJECTIVE</th>
                      <th>REQUEST BUDGET</th>
                      <th>UNALLOCATED</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unallocatedRecords.map((item) => (
                      <tr key={item.case_id}>
                        <td className="run-id">{item.case_id}</td>
                        <td>{item.campaign_id}</td>
                        <td>{objectiveNames[item.objective] || item.objective}</td>
                        <td>{money(item.budget_usd)}</td>
                        <td>{money(item.unallocated)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="dashboard-bottom-note">
            <CircleDashed size={12} style={{verticalAlign:"middle"}} />
            Totals use generated output records. Remaining budget is the sum of per-request unallocated amounts, not actual campaign spend.
          </p>
        </>
      )}
    </main>
  );
}
