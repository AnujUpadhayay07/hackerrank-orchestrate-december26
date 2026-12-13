import { useEffect, useMemo, useState } from "react";
import {
  Search, RefreshCw, Palette, Image, Video,
  ChevronDown, ChevronUp, Eye, MousePointerClick,
  DollarSign, Lightbulb
} from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";

const money = (v) => new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 2
}).format(Number(v) || 0);

const number = (v) => new Intl.NumberFormat("en-IN").format(Number(v) || 0);

function Metric({ label, value, detail }) {
  return <div className="ab-metric">
    <span>{label}</span><strong>{value}</strong><small>{detail}</small>
  </div>;
}

function mediaType(path) {
  const ext = String(path || "").split(".").pop().toLowerCase();
  if (["mp4", "mov", "webm"].includes(ext)) return "video";
  if (["jpg", "jpeg", "png", "webp"].includes(ext)) return "image";
  return "other";
}

export default function CreativeAnalysis() {
  const [ads, setAds] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selected, setSelected] = useState(null);

  async function loadCreatives() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/creatives`);
      if (!response.ok) throw new Error("Creative data could not be loaded.");
      const data = await response.json();
      setAds(Array.isArray(data.ads) ? data.ads : []);
      setRecommendations(Array.isArray(data.recommendations) ? data.recommendations : []);
    } catch (err) {
      setError(err.message || "Unable to connect to backend.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadCreatives(); }, []);

  const filtered = useMemo(() => ads.filter((ad) => {
    const text = [
      ad.ad_id, ad.campaign_id, ad.brand, ad.ad_copy, ad.cta
    ].join(" ").toLowerCase();
    return text.includes(search.toLowerCase()) &&
      (typeFilter === "all" || mediaType(ad.media_path) === typeFilter);
  }), [ads, search, typeFilter]);

  const totals = useMemo(() => ads.reduce((a, ad) => ({
    impressions: a.impressions + (Number(ad.impressions) || 0),
    clicks: a.clicks + (Number(ad.clicks) || 0),
    spend: a.spend + (Number(ad.spend_usd) || 0),
    deliveries: a.deliveries + (Number(ad.delivery_count) || 0)
  }), { impressions: 0, clicks: 0, spend: 0, deliveries: 0 }), [ads]);

  return (
    <div className="campaign-page">
      <div className="eyebrow">CAMPAIGN INTELLIGENCE / CREATIVE ANALYSIS</div>
      <div className="ab-heading">
        <div>
          <h1>Creative Analysis</h1>
          <p>Review served ad creatives, delivery performance and video segment evidence.</p>
        </div>
        <button className="secondary-button" onClick={loadCreatives} disabled={loading}>
          <RefreshCw size={14} className={loading ? "campaign-spin" : ""}/> Refresh
        </button>
      </div>

      {error && <div className="campaign-error">{error}</div>}

      <div className="ab-summary">
        <Metric label="CREATIVES" value={number(ads.length)} detail="Ads in catalog"/>
        <Metric label="DELIVERIES" value={number(totals.deliveries)} detail="Matched delivery records"/>
        <Metric label="IMPRESSIONS" value={number(totals.impressions)} detail="Reported impressions"/>
        <Metric label="CLICKS" value={number(totals.clicks)} detail={`CTR ${totals.impressions ? (totals.clicks / totals.impressions * 100).toFixed(2) : "—"}%`}/>
        <Metric label="TOTAL SPEND" value={money(totals.spend)} detail="Reported delivery spend"/>
        <Metric label="RECOMMENDATIONS" value={number(recommendations.length)} detail="Agent-proposed creative tests"/>
      </div>

      <section className="campaign-section">
        <div className="ab-heading">
          <div>
            <h2>Creative Library</h2>
            <p>Ad catalog joined with its actual delivery records.</p>
          </div>
        </div>

        <div className="campaign-toolbar">
          <div className="campaign-search">
            <Search size={16}/>
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search brand, ad, campaign or copy..."/>
          </div>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">All media types</option>
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="other">Other / unavailable</option>
          </select>
          <span>{filtered.length} of {ads.length} creatives</span>
        </div>

        <div className="creative-list">
          {loading ? <p className="campaign-empty">Loading creative data...</p> :
           filtered.length === 0 ? <p className="campaign-empty">No matching creatives found.</p> :
           filtered.map((ad) => {
            const open = selected === ad.ad_id;
            const type = mediaType(ad.media_path);
            return <article className="creative-card" key={ad.ad_id}>
              <div className="creative-card-main">
                <div className="creative-type-icon">
                  {type === "video" ? <Video size={20}/> : <Image size={20}/>}
                </div>
                <div className="creative-info">
                  <div className="creative-title-line">
                    <strong>{ad.brand || "Unbranded creative"}</strong>
                    <span>{ad.ad_id}</span>
                    <span>{type.toUpperCase()}</span>
                  </div>
                  <p>{ad.ad_copy || "No ad copy reported."}</p>
                  <small>{ad.campaign_id || "Campaign unavailable"} · CTA: {ad.cta || "Not reported"}</small>
                </div>
                <div className="creative-performance">
                  <div><small>IMPRESSIONS</small><strong>{number(ad.impressions)}</strong></div>
                  <div><small>CLICKS</small><strong>{number(ad.clicks)}</strong></div>
                  <div><small>CTR</small><strong>{ad.ctr == null ? "—" : `${ad.ctr}%`}</strong></div>
                  <div><small>SPEND</small><strong>{money(ad.spend_usd)}</strong></div>
                </div>
                <button className="creative-expand" onClick={() => setSelected(open ? null : ad.ad_id)}
                  aria-label={open ? "Collapse details" : "Expand details"}>
                  {open ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}
                </button>
              </div>

              {open && <div className="creative-details">
                <div className="creative-meta">
                  <span>Media: {ad.media_path || "Not provided"}</span>
                  <span>Source: {ad.ad_source || "Not reported"}</span>
                  <span>Interactions: {number(ad.interactions)}</span>
                  <span>Delivery records: {number(ad.delivery_count)}</span>
                </div>
                <h3>Delivery records & video segments</h3>
                {(ad.deliveries || []).length === 0 ? <p>No delivery records found.</p> :
                  ad.deliveries.map((delivery) => <div className="creative-delivery" key={delivery.delivery_id}>
                    <strong>{delivery.delivery_id}</strong>
                    <span>{delivery.delivery_date || "Date unavailable"}</span>
                    <span>{number(delivery.impressions)} impressions</span>
                    <span>{number(delivery.clicks)} clicks</span>
                    <span>{money(delivery.spend_usd)} spend</span>
                    {(delivery.video_segments || []).length > 0 &&
                      <div className="creative-segments">
                        {delivery.video_segments.map((segment) => <div key={segment.segment_report_id}>
                          <b>{segment.segment_report_id}</b>
                          <span>{(Number(segment.segment_start_ms) / 1000).toFixed(1)}s–{(Number(segment.segment_end_ms) / 1000).toFixed(1)}s</span>
                          <span>{number(segment.playbacks_at_start)} starts</span>
                          <span>{number(segment.playbacks_at_end)} ends</span>
                          <span>{number(segment.cta_clicks)} CTA clicks</span>
                        </div>)}
                      </div>}
                  </div>)}
              </div>}
            </article>;
          })}
        </div>
      </section>

      <section className="campaign-section">
        <div className="ab-heading">
          <div>
            <h2><Lightbulb size={19}/> Agent Creative Recommendations</h2>
            <p>Suggestions generated from the agent output. These are proposals, not proven performance improvements.</p>
          </div>
          <span>{recommendations.length} recommendations</span>
        </div>
        {recommendations.length === 0 ? <p className="campaign-empty">No recommendations in the current output.</p> :
          <div className="creative-recommendations">
            {recommendations.map((item, index) => <article key={`${item.case_id}-${item.source_id}-${index}`}>
              <div><strong>{item.element || "Creative test"}</strong><span>{item.ad_variant_id || "Ad unavailable"} · {item.case_id}</span></div>
              <p>{item.proposed_change || "No proposed change provided."}</p>
              <small>{item.reason || "No reason reported."}</small>
              <small>Reference: {item.reference || "Not provided"} · Source: {item.source_id || "Not provided"}</small>
            </article>)}
          </div>}
      </section>
    </div>
  );
}
