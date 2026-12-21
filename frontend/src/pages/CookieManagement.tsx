import { useCallback, useEffect, useMemo, useState } from "react";
import { getScan, getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanRecord } from "../services/scanApi";
import type { CookieCategory, CookieObservation } from "../types/scan";
import "../styles/cookie-management.css";

interface CookieEntry {
  cookie: CookieObservation;
  website: string;
  observations: number;
  latest: string;
}

function host(value: string) {
  try { return new URL(value).hostname.toLowerCase().replace(/\.$/, ""); }
  catch { return value.trim().toLowerCase(); }
}

function expiry(value: number) {
  if (value === -1) return "Session";
  if (!Number.isFinite(value) || value <= 0) return "Unavailable";
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? "Unavailable" : date.toLocaleDateString();
}

function identity(website: string, cookie: CookieObservation) {
  return [website, cookie.name, cookie.domain, cookie.path ?? "", cookie.first_party === undefined ? "?" : String(cookie.first_party)].join("\u0000");
}

export default function CookieManagement() {
  const [records, setRecords] = useState<ScanRecord[]>([]);
  const [entries, setEntries] = useState<CookieEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [websiteFilter, setWebsiteFilter] = useState("");
  const [partyFilter, setPartyFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const scans = await getScans();
      setRecords(scans);
      const eligible = scans.filter((scan) => scan.status === "completed" && scan.has_result);
      const details = await Promise.allSettled(eligible.map((scan) => getScan(scan.id)));
      const grouped = new Map<string, CookieEntry>();
      details.forEach((result, index) => {
        if (result.status !== "fulfilled" || !result.value.result_data) return;
        const scan = eligible[index];
        const website = host(scan.website_url);
        const observedAt = scan.completed_at ?? scan.created_at;
        for (const cookie of result.value.result_data.cookies ?? []) {
          const key = identity(website, cookie);
          const existing = grouped.get(key);
          if (existing) {
            existing.observations += 1;
            if (Date.parse(observedAt) > Date.parse(existing.latest)) {
              existing.latest = observedAt;
              existing.cookie = cookie;
            }
          } else grouped.set(key, { cookie, website, observations: 1, latest: observedAt });
        }
      });
      setEntries([...grouped.values()].sort((a, b) => a.website.localeCompare(b.website) || a.cookie.name.localeCompare(b.cookie.name)));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load saved cookie observations.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void load();
    window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, load);
    return () => window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, load);
  }, [load]);

  const websites = useMemo(() => [...new Set(entries.map((entry) => entry.website))].sort(), [entries]);
  const categories = useMemo(() => [...new Set(entries.map((entry) => entry.cookie.classification?.category).filter((value): value is CookieCategory => Boolean(value)))].sort(), [entries]);
  const hasPartyData = entries.some((entry) => entry.cookie.first_party !== undefined);
  const filtered = entries.filter((entry) => {
    const query = search.trim().toLowerCase();
    return (!query || [entry.cookie.name, entry.cookie.domain, entry.website].some((value) => value.toLowerCase().includes(query)))
      && (!websiteFilter || entry.website === websiteFilter)
      && (!partyFilter || (partyFilter === "first" ? entry.cookie.first_party === true : entry.cookie.first_party === false))
      && (!categoryFilter || entry.cookie.classification?.category === categoryFilter);
  });
  const observedWebsites = new Set(entries.map((entry) => entry.website)).size;
  const totalObservations = entries.reduce((sum, entry) => sum + entry.observations, 0);
  const reset = () => { setSearch(""); setWebsiteFilter(""); setPartyFilter(""); setCategoryFilter(""); };

  return <main className="cookie-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="cookie-intro"><p className="cookie-eyebrow">Cookie intelligence / Inventory</p><h2 className="cookie-title">Cookie inventory.</h2><p className="cookie-description">A consolidated view of cookie attributes observed during saved website assessments. These records describe scan observations, not current browser activity.</p></header>
    {error && <div className="cookie-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()}>Retry</button></div>}
    {loading ? <p className="cookie-state" role="status">Loading saved cookie observations…</p> : error && records.length === 0 ? <p className="cookie-state">Cookie inventory is unavailable until scan records load.</p> : entries.length === 0 ? <section className="cookie-empty"><h3>No saved cookie observations</h3><p>Completed scans with stored result details will appear here when cookie observations were available.</p></section> : <>
      <section className="cookie-summary" aria-label="Cookie inventory summary"><div><span>Websites with observations</span><strong>{observedWebsites}</strong></div><div><span>Unique cookie records</span><strong>{entries.length}</strong></div><div><span>Total observations</span><strong>{totalObservations}</strong></div></section>
      <section className="cookie-inventory" aria-labelledby="cookie-inventory-heading"><div className="cookie-section-head"><div><p className="cookie-eyebrow">Saved scan observations</p><h3 id="cookie-inventory-heading">Observed cookies</h3></div><span>{filtered.length} records shown</span></div>
        <div className="cookie-filters"><label><span>Search</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, domain or website" /></label><label><span>Website</span><select value={websiteFilter} onChange={(event) => setWebsiteFilter(event.target.value)}><option value="">All websites</option>{websites.map((website) => <option key={website} value={website}>{website}</option>)}</select></label>{hasPartyData && <label><span>Origin</span><select value={partyFilter} onChange={(event) => setPartyFilter(event.target.value)}><option value="">All origins</option><option value="first">First party</option><option value="third">Third party</option></select></label>}{categories.length > 0 && <label><span>Rule-based category</span><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>}<button type="button" onClick={reset}>Reset filters</button></div>
        {filtered.length === 0 ? <p className="cookie-state">No cookie records match these filters.</p> : <><div className="cookie-table-wrap"><table className="cookie-table"><thead><tr><th>Cookie</th><th>Domain / origin</th><th>Website</th><th>Category</th><th>Security attributes</th><th>SameSite</th><th>Expiry</th><th>Observed</th></tr></thead><tbody>{filtered.map((entry) => <tr key={identity(entry.website, entry.cookie)}><td><strong>{entry.cookie.name || "Name unavailable"}</strong><small>{entry.cookie.path ? `Path ${entry.cookie.path}` : "Path unavailable"}</small></td><td>{entry.cookie.domain || "Unavailable"}<small>{entry.cookie.first_party === undefined ? "Origin unavailable" : entry.cookie.first_party ? "First party" : "Third party"}</small></td><td>{entry.website}</td><td>{entry.cookie.classification?.category ?? "Unavailable"}<small>{entry.cookie.classification ? "Rule-based estimate" : "Not classified"}</small></td><td>Secure {entry.cookie.secure ? "Yes" : "No"} · HttpOnly {entry.cookie.httpOnly ? "Yes" : "No"}</td><td>{entry.cookie.sameSite || "Unspecified"}</td><td>{expiry(entry.cookie.expires)}</td><td>{entry.observations} scans</td></tr>)}</tbody></table></div><div className="cookie-mobile-list">{filtered.map((entry) => <article key={identity(entry.website, entry.cookie)}><div className="cookie-mobile-title"><strong>{entry.cookie.name || "Name unavailable"}</strong><span>{entry.observations} observations</span></div><dl><div><dt>Domain</dt><dd>{entry.cookie.domain || "Unavailable"}</dd></div><div><dt>Website</dt><dd>{entry.website}</dd></div><div><dt>Category</dt><dd>{entry.cookie.classification?.category ?? "Unavailable"}</dd></div><div><dt>Origin</dt><dd>{entry.cookie.first_party === undefined ? "Unavailable" : entry.cookie.first_party ? "First party" : "Third party"}</dd></div><div><dt>Secure / HttpOnly</dt><dd>{entry.cookie.secure ? "Yes" : "No"} / {entry.cookie.httpOnly ? "Yes" : "No"}</dd></div><div><dt>SameSite / expiry</dt><dd>{entry.cookie.sameSite || "Unspecified"} / {expiry(entry.cookie.expires)}</dd></div></dl></article>)}</div></>}
      </section><p className="cookie-footnote">Repeated observations are grouped by website hostname, cookie name, domain, path and first-party value. The latest saved observation supplies the displayed attributes.</p>
    </>}
  </main>;
}
