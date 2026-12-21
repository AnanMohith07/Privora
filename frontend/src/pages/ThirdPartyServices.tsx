import { useCallback, useEffect, useMemo, useState } from "react";
import { getScan, getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanRecord } from "../services/scanApi";
import type { ScanResponse } from "../types/scan";
import "../styles/third-party-services.css";

interface ServiceObservation {
  domain: string;
  website: string;
  count: number;
  latest: string;
  resourceTypes: Map<string, number>;
  analysisName: string | null;
  analysisCategory: string | null;
}

function hostname(value: string) {
  try { return new URL(value).hostname.toLowerCase().replace(/\.$/, ""); }
  catch { return value.trim().toLowerCase(); }
}

function scanTime(scan: ScanRecord) {
  const time = Date.parse(scan.completed_at || scan.created_at);
  return Number.isFinite(time) ? time : 0;
}

function displayDate(value: string) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toLocaleDateString() : "Unavailable";
}

function serviceMap(result: ScanResponse | null, scan: ScanRecord, target: Map<string, ServiceObservation>) {
  if (!result) return;
  const website = hostname(scan.website_url);
  const analyses = new Map((result.third_party_domain_analysis ?? []).filter((item) => item.domain).map((item) => [item.domain!.toLowerCase(), item]));
  const requestCounts = new Map<string, Map<string, number>>();
  for (const request of result.third_party_requests ?? []) {
    const domain = request.domain.toLowerCase();
    const types = requestCounts.get(domain) ?? new Map<string, number>();
    const type = request.resource_type || "Unspecified";
    types.set(type, (types.get(type) ?? 0) + 1);
    requestCounts.set(domain, types);
  }
  const domains = new Set([...(result.third_party_domains ?? []).map((domain) => domain.toLowerCase()), ...requestCounts.keys()]);
  for (const domain of domains) {
    if (!domain) continue;
    const key = `${website}\u0000${domain}`;
    const analysis = analyses.get(domain);
    const previous = target.get(key);
    const types = requestCounts.get(domain) ?? new Map();
    if (previous) {
      previous.count += Math.max(1, [...types.values()].reduce((sum, count) => sum + count, 0));
      for (const [type, count] of types) previous.resourceTypes.set(type, (previous.resourceTypes.get(type) ?? 0) + count);
      if (scanTime(scan) >= Date.parse(previous.latest)) {
        previous.latest = scan.completed_at || scan.created_at;
        previous.analysisName = analysis?.service_name ?? previous.analysisName;
        previous.analysisCategory = analysis?.category ?? previous.analysisCategory;
      }
    } else target.set(key, {
      domain, website,
      count: Math.max(1, [...types.values()].reduce((sum, count) => sum + count, 0)),
      latest: scan.completed_at || scan.created_at,
      resourceTypes: types,
      analysisName: analysis?.service_name ?? null,
      analysisCategory: analysis?.category ?? null,
    });
  }
}

export default function ThirdPartyServices() {
  const [records, setRecords] = useState<ScanRecord[]>([]);
  const [observations, setObservations] = useState<ServiceObservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [websiteFilter, setWebsiteFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [sort, setSort] = useState("count");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const scans = await getScans();
      setRecords(scans);
      const eligible = scans.filter((scan) => scan.status === "completed" && scan.has_result);
      const details = await Promise.allSettled(eligible.map((scan) => getScan(scan.id)));
      const grouped = new Map<string, ServiceObservation>();
      details.forEach((detail, index) => {
        if (detail.status === "fulfilled") serviceMap(detail.value.result_data, eligible[index], grouped);
      });
      setObservations([...grouped.values()]);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load saved external observations."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void load();
    window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, load);
    return () => window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, load);
  }, [load]);

  const websites = useMemo(() => [...new Set(observations.map((item) => item.website))].sort(), [observations]);
  const resourceTypes = useMemo(() => [...new Set(observations.flatMap((item) => [...item.resourceTypes.keys()]))].sort(), [observations]);
  const filtered = useMemo(() => observations.filter((item) => {
    const query = search.trim().toLowerCase();
    return (!query || [item.domain, item.website, item.analysisName ?? ""].some((text) => text.toLowerCase().includes(query)))
      && (!websiteFilter || item.website === websiteFilter)
      && (!typeFilter || item.resourceTypes.has(typeFilter));
  }).sort((a, b) => sort === "latest" ? Date.parse(b.latest) - Date.parse(a.latest) || a.domain.localeCompare(b.domain) : b.count - a.count || a.domain.localeCompare(b.domain)), [observations, search, sort, typeFilter, websiteFilter]);
  const totalObservations = observations.reduce((sum, item) => sum + item.count, 0);
  const websiteCount = new Set(observations.map((item) => item.website)).size;
  const hasAnySavedResults = records.some((record) => record.status === "completed" && record.has_result);

  return <main className="third-party-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="third-party-intro"><p className="third-party-eyebrow">External services / Inventory</p><h2 className="third-party-title">Third-party services.</h2><p className="third-party-description">External domains and request types observed during saved website assessments. These are historical scan observations, not current network activity.</p></header>
    {error && <div className="third-party-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()}>Retry</button></div>}
    {loading ? <p className="third-party-state" role="status">Loading saved external observations…</p> : error && records.length === 0 ? <p className="third-party-state">External service inventory is unavailable until scan records load.</p> : observations.length === 0 ? <section className="third-party-empty"><h3>{hasAnySavedResults ? "No external domains observed" : "No saved scan results"}</h3><p>{hasAnySavedResults ? "Completed saved assessments did not include external domain observations." : "Completed scans with stored results will appear here when external domains were observed."}</p></section> : <>
      <section className="third-party-summary" aria-label="External observation summary"><div><span>Observed domains by website</span><strong>{observations.length}</strong></div><div><span>Websites with observations</span><strong>{websiteCount}</strong></div><div><span>Request observations</span><strong>{totalObservations}</strong></div></section>
      <section className="third-party-inventory" aria-labelledby="external-inventory-heading"><div className="third-party-section-head"><div><p className="third-party-eyebrow">Saved scan observations</p><h3 id="external-inventory-heading">External domains</h3></div><span>{filtered.length} entries shown</span></div>
        <div className="third-party-filters"><label><span>Search</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Domain or identified provider" /></label><label><span>Website</span><select value={websiteFilter} onChange={(event) => setWebsiteFilter(event.target.value)}><option value="">All websites</option>{websites.map((site) => <option key={site} value={site}>{site}</option>)}</select></label>{resourceTypes.length > 0 && <label><span>Resource type</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="">All resource types</option>{resourceTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>}<label><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="count">Observation count</option><option value="latest">Latest observed</option></select></label><button type="button" onClick={() => { setSearch(""); setWebsiteFilter(""); setTypeFilter(""); setSort("count"); }}>Reset filters</button></div>
        {filtered.length === 0 ? <p className="third-party-state">No external domains match these filters.</p> : <><div className="third-party-table-wrap"><table className="third-party-table"><thead><tr><th>External domain</th><th>Website</th><th>Identified service</th><th>Resource types</th><th>Observations</th><th>Latest observed</th></tr></thead><tbody>{filtered.map((item) => <tr key={`${item.website}\u0000${item.domain}`}><td><strong>{item.domain}</strong></td><td>{item.website}</td><td>{item.analysisName ?? "Not identified"}{item.analysisCategory && <small>{item.analysisCategory} · rule-based identification</small>}</td><td>{item.resourceTypes.size ? [...item.resourceTypes].map(([type, count]) => `${type} (${count})`).join(", ") : "Unavailable"}</td><td>{item.count}</td><td>{displayDate(item.latest)}</td></tr>)}</tbody></table></div><div className="third-party-mobile-list">{filtered.map((item) => <article key={`${item.website}\u0000${item.domain}`}><div className="third-party-mobile-title"><strong>{item.domain}</strong><span>{item.count} observations</span></div><dl><div><dt>Website</dt><dd>{item.website}</dd></div><div><dt>Identified service</dt><dd>{item.analysisName ?? "Not identified"}</dd></div><div><dt>Resource types</dt><dd>{item.resourceTypes.size ? [...item.resourceTypes].map(([type, count]) => `${type} (${count})`).join(", ") : "Unavailable"}</dd></div><div><dt>Latest observed</dt><dd>{displayDate(item.latest)}</dd></div></dl></article>)}</div></>}
      </section><p className="third-party-footnote">Domains are grouped by assessed website and hostname. Request counts are summed across saved completed scans; a domain-only result without request detail is counted once for that scan. Provider labels appear only when an existing rule-based analysis supplied them. A request does not establish tracking or purpose.</p>
    </>}
  </main>;
}
