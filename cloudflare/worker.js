const TABLES = [
  "ab_tests",
  "ad_limits",
  "ads",
  "case_scopes",
  "delivery_report",
  "outcome_reports",
  "secondary_reports",
  "video_segment_metrics"
];

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders }
  });
}

async function rows(db, table) {
  const result = await db.prepare(`SELECT * FROM ${table}`).all();
  return result.results || [];
}

function groupBy(items, key) {
  const map = new Map();
  for (const item of items) {
    const value = String(item[key] ?? "");
    if (!map.has(value)) map.set(value, []);
    map.get(value).push(item);
  }
  return map;
}

function safeParse(value, fallback = []) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function getExperiments(db) {
  const [tests, deliveries, ads, outcomes, secondary] = await Promise.all([
    rows(db, "ab_tests"),
    rows(db, "delivery_report"),
    rows(db, "ads"),
    rows(db, "outcome_reports"),
    rows(db, "secondary_reports")
  ]);

  const deliveryMap = new Map(deliveries.map(x => [String(x.delivery_id), x]));
  const adMap = new Map(ads.map(x => [String(x.ad_id), x]));
  const outcomeMap = groupBy(outcomes, "delivery_id");
  const secondaryMap = groupBy(secondary, "delivery_id");

  const comparisons = new Map();

  for (const test of tests) {
    const comparisonId = String(test.comparison_id);

    if (!comparisons.has(comparisonId)) {
      comparisons.set(comparisonId, {
        comparison_id: test.comparison_id,
        arms: []
      });
    }

    const delivery = deliveryMap.get(String(test.delivery_id)) || null;

    comparisons.get(comparisonId).arms.push({
      arm_id: test.arm_id,
      delivery_id: test.delivery_id,
      assignment_method: test.assignment_method,
      changed_element: test.changed_element,
      held_fixed: test.held_fixed,
      reported_on: test.reported_on,
      delivery,
      ad_catalog: delivery
        ? adMap.get(String(delivery.ad_id)) || null
        : null,
      outcomes: outcomeMap.get(String(test.delivery_id)) || [],
      secondary_metrics:
        secondaryMap.get(String(test.delivery_id)) || []
    });
  }

  const experiments = [...comparisons.values()].sort((a, b) =>
    String(a.comparison_id).localeCompare(String(b.comparison_id))
  );

  return {
    total_experiments: experiments.length,
    total_arms: tests.length,
    experiments
  };
}

async function getCreatives(db) {
  const [ads, deliveries, segments, outputRows] = await Promise.all([
    rows(db, "ads"),
    rows(db, "delivery_report"),
    rows(db, "video_segment_metrics"),
    rows(db, "agent_outputs")
  ]);

  const deliveryMap = groupBy(deliveries, "ad_id");
  const segmentMap = groupBy(segments, "delivery_id");

  const creativeList = ads.map(ad => {
    const adDeliveries = deliveryMap.get(String(ad.ad_id)) || [];

    const impressions = adDeliveries.reduce(
      (sum, x) => sum + number(x.impressions), 0
    );
    const clicks = adDeliveries.reduce(
      (sum, x) => sum + number(x.clicks), 0
    );

    return {
      ...ad,
      delivery_count: adDeliveries.length,
      impressions,
      clicks,
      ctr: impressions > 0 ? clicks * 100 / impressions : null,
      interactions: adDeliveries.reduce(
        (sum, x) => sum + number(x.interactions), 0
      ),
      spend_usd: Number(adDeliveries.reduce(
        (sum, x) => sum + number(x.spend_usd), 0
      ).toFixed(2)),
      deliveries: adDeliveries.map(delivery => ({
        ...delivery,
        video_segments:
          segmentMap.get(String(delivery.delivery_id)) || []
      }))
    };
  });

  const recommendations = [];

  for (const output of outputRows) {
    const items = safeParse(output.creative_recommendations_json, []);
    if (Array.isArray(items)) {
      for (const item of items) {
        recommendations.push({
          ...item,
          case_id: output.case_id
        });
      }
    }
  }

  return {
    total_ads: creativeList.length,
    total_deliveries: deliveries.length,
    total_recommendations: recommendations.length,
    ads: creativeList,
    recommendations
  };
}

async function getEvidence(db, url) {
  const [outputRows, scopes, limits, outcomes, secondary, tests,
    deliveries, segments, cases, ads] = await Promise.all([
    rows(db, "agent_outputs"),
    rows(db, "case_scopes"),
    rows(db, "ad_limits"),
    rows(db, "outcome_reports"),
    rows(db, "secondary_reports"),
    rows(db, "ab_tests"),
    rows(db, "delivery_report"),
    rows(db, "video_segment_metrics"),
    rows(db, "marketing_requests"),
    rows(db, "ads")
  ]);

  const sourceMaps = {
    "scope": groupBy(scopes, "scope_id"),
    "ad-limit": groupBy(limits, "limit_id"),
    "outcome-report": groupBy(outcomes, "report_id"),
    "secondary-report": groupBy(secondary, "report_id"),
    "ab-test": groupBy(tests, "comparison_id"),
    "delivery": groupBy(deliveries, "delivery_id"),
    "video-segment": groupBy(segments, "segment_report_id")
  };

  const caseMap = new Map(cases.map(x => [String(x.case_id), x]));
  const adMap = new Map(ads.map(x => [String(x.ad_id), x]));
  const deliveryMap = new Map(deliveries.map(x => [String(x.delivery_id), x]));

  const caseFilter = url.searchParams.get("case_id");
  const sourceFilter = url.searchParams.get("source_type");
  const search = (url.searchParams.get("search") || "").toLowerCase();

  const limit = Math.min(
    Math.max(number(url.searchParams.get("limit") || 100), 1),
    500
  );
  const offset = Math.max(number(url.searchParams.get("offset") || 0), 0);

  const references = [];

  for (const output of outputRows) {
    if (caseFilter && String(output.case_id) !== caseFilter) continue;

    const refs = safeParse(output.evidence_refs_json, []);
    if (!Array.isArray(refs)) continue;

    for (const ref of refs) {
      const sourceId = typeof ref === "string"
        ? ref
        : ref?.source_id;

      if (!sourceId) continue;

      const separator = sourceId.lastIndexOf("_");
      if (separator < 0) continue;

      const kind = sourceId.slice(0, separator);
      const recordId = sourceId;

      if (sourceFilter && kind !== sourceFilter) continue;

      let resolved = [];

      if (kind === "case") {
        const record = caseMap.get(recordId);
        if (record) resolved = [record];
      } else {
        resolved = sourceMaps[kind]?.get(recordId) || [];
      }

      const enriched = resolved.map(record => {
        if (kind === "delivery") {
          return {
            ...record,
            ad_catalog: adMap.get(String(record.ad_id)) || null
          };
        }

        if (kind === "video-segment") {
          return {
            ...record,
            delivery:
              deliveryMap.get(String(record.delivery_id)) || null
          };
        }

        return record;
      });

      const entry = {
        case_id: output.case_id,
        source_id: sourceId,
        source_type: kind,
        detail: typeof ref === "object" ? ref.detail || null : null,
        resolved: enriched.length > 0,
        records: enriched
      };

      if (search && !JSON.stringify(entry).toLowerCase().includes(search)) {
        continue;
      }

      references.push(entry);
    }
  }

  references.sort((a, b) =>
    String(a.case_id).localeCompare(String(b.case_id)) ||
    String(a.source_id).localeCompare(String(b.source_id))
  );

  return {
    total_cases: outputRows.length,
    total_references: references.length,
    limit,
    offset,
    references: references.slice(offset, offset + limit)
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    if (path === "/health" && request.method === "GET") {
      return json({
        status: "healthy",
        service: "HackerRank Orchestrate API",
        database: "Cloudflare D1"
      });
    }

    try {
      if (path === "/api/source-stats" && request.method === "GET") {
        const stats = {};
        let total = 0;

        for (const table of TABLES) {
          const result = await env.DB
            .prepare(`SELECT COUNT(*) AS total FROM ${table}`)
            .first();

          stats[table] = result.total;
          total += result.total;
        }

        return json({
          total_rows: total,
          total_tables: TABLES.length,
          tables: stats
        });
      }

      if (path === "/api/experiments" && request.method === "GET") {
        return json(await getExperiments(env.DB));
      }

      if (path === "/api/creatives" && request.method === "GET") {
        return json(await getCreatives(env.DB));
      }

      if (path === "/api/evidence" && request.method === "GET") {
        return json(await getEvidence(env.DB, url));
      }

      return json({ error: "Not found" }, 404);
    } catch (error) {
      return json({
        error: "Internal server error",
        detail: error.message
      }, 500);
    }
  }
};

