import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanRecord } from "../services/scanApi";
import "../styles/analytics.css";

function hostname(url: string) {
  try { return new URL(url).hostname.toLowerCase().replace(/\.$/, ""); }
  catch { return url.trim().toLowerCase(); }
}

function timestamp(scan: ScanRecord) {
  const value = Date.parse(scan.completed_at || scan.created_at);
  return Number.isFinite(value) ? value : 0;
}

function dateLabel(value: number) {
  return value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Date unavailable";
}

type Range = "30" | "90" | "all";

export default function Analytics() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [range, setRange] = useState<Range>("90");

  const load = useCallback(async () => {
    try { setScans(await getScans()); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load analytics."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    void getScans().then((records) => { if (active) { setScans(records); setError(""); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load analytics."); })
      .finally(() => { if (active) setLoading(false); });
    window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, load);
    return () => { active = false; window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, load); };
  }, [load]);

  const filtered = useMemo(() => {
    const cutoff = range === "all" ? 0 : Date.now() - Number(range) * 86400000;
    return scans.filter((scan) => { const time = timestamp(scan); return time > 0 && (!cutoff || time >= cutoff); });
  }, [range, scans]);

  const metrics = useMemo(() => {
    const completed = filtered.filter((scan) => scan.status === "completed");
    const scored = completed.filter((scan) => scan.compliance_score !== null && Number.isFinite(scan.compliance_score));
    const average = scored.length ? scored.reduce((sum, scan) => sum + (scan.compliance_score ?? 0), 0) / scored.length : null;
    const websites = new Set(completed.map((scan) => hostname(scan.website_url)).filter(Boolean));
    const highRisk = completed.filter((scan) => ["high", "critical"].includes(scan.risk_level.toLowerCase())).length;
    return { completed: completed.length, failed: filtered.filter((scan) => scan.status === "failed").length, average, websites: websites.size, highRisk };
  }, [filtered]);

  const activity = useMemo(() => {
    const today = new Date();
    const startOfWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
    const firstWeek = range === "30" ? new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29) : range === "90" ? new Date(today.getFullYear(), today.getMonth(), today.getDate() - 89) : filtered.length ? new Date(Math.min(...filtered.map(timestamp))) : today;
    const weekCount = Math.max(1, Math.min(52, Math.ceil((startOfWeek.getTime() - firstWeek.getTime()) / (7 * 86400000)) + 1));
    const buckets = Array.from({ length: weekCount }, (_, index) => {
      const date = new Date(startOfWeek.getTime() - (weekCount - 1 - index) * 7 * 86400000);
      return { label: date.toLocaleDateString(undefined, { month: "short", day: "numeric" }), completed: 0, failed: 0 };
    });
    for (const scan of filtered) {
      const daysFromStart = Math.floor((timestamp(scan) - firstWeek.getTime()) / 86400000);
      const bucket = Math.floor(daysFromStart / 7);
      if (bucket < 0 || bucket >= buckets.length) continue;
      if (scan.status === "completed") buckets[bucket].completed++;
      else if (scan.status === "failed") buckets[bucket].failed++;
    }
    return buckets;
  }, [filtered, range]);

  const websites = useMemo(() => {
    const groups = new Map<string, ScanRecord[]>();
    for (const scan of filtered) {
      const key = hostname(scan.website_url);
      if (key) groups.set(key, [...(groups.get(key) ?? []), scan]);
    }
    return [...groups.entries()].map(([name, records]) => {
      const ordered = [...records].sort((a, b) => timestamp(b) - timestamp(a));
      const scored = ordered.find((scan) => scan.status === "completed" && scan.compliance_score !== null);
      return { name, count: records.length, latest: ordered[0], score: scored?.compliance_score ?? null, risk: scored?.risk_level ?? "Unavailable" };
    }).sort((a, b) => timestamp(b.latest) - timestamp(a.latest));
  }, [filtered]);

  const maxActivity = Math.max(1, ...activity.map((item) => item.completed + item.failed));
  const latest = [...filtered].sort((a, b) => timestamp(b) - timestamp(a))[0];
  const lowest = websites.filter((site) => site.score !== null).sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];

  return <div className="analytics-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <section className="analytics-intro grid gap-6 border-b pb-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <div className="max-w-3xl"><p className="analytics-eyebrow">Privacy intelligence / Analytics</p><h2 className="analytics-title mt-3">Understand your privacy posture.</h2><p className="analytics-description mt-3">Explore assessment activity, score coverage and differences across the websites in your saved scan history.</p></div>
      <label className="analytics-range"><span>Assessment period</span><select value={range} onChange={(event) => setRange(event.target.value as Range)}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All records</option></select></label>
    </section>
    {error && <div role="alert" className="analytics-error mt-6"><span>{error}</span><button type="button" onClick={() => void load()}>Retry</button></div>}
    {loading ? <p className="analytics-empty mt-8" role="status">Loading saved assessments…</p> : error && scans.length === 0 ? <p className="analytics-empty mt-8">Analytics are unavailable until scan records load.</p> : <>
      <section className="analytics-metrics mt-7" aria-label="Assessment metrics">
        <div><span>Completed assessments</span><strong>{metrics.completed}</strong><small>Completed records in selected period</small></div>
        <div><span>Failed scans</span><strong data-tone="risk">{metrics.failed}</strong><small>Failed records in selected period</small></div>
        <div><span>Average score</span><strong>{metrics.average === null ? "N/A" : `${metrics.average.toFixed(1)}%`}</strong><small>Across {filtered.filter((s) => s.status === "completed" && s.compliance_score !== null).length} completed scored records</small></div>
        <div><span>Websites assessed</span><strong>{metrics.websites}</strong><small>Distinct hosts with completed assessments</small></div>
        <div><span>High-risk assessments</span><strong data-tone={metrics.highRisk ? "risk" : "neutral"}>{metrics.highRisk}</strong><small>Completed records rated high or critical</small></div>
      </section>

      <div className="analytics-main-layout mt-10">
        <section className="analytics-trend" aria-labelledby="activity-heading">
          <div className="analytics-section-head"><div><p className="analytics-eyebrow">Saved records</p><h3 id="activity-heading">Assessment activity</h3></div><span>Weekly totals</span></div>
          {filtered.length ? <><div className="analytics-chart" role="img" aria-label="Weekly completed and failed scan counts"><div className="analytics-chart__grid" />{activity.map((item) => <div className="analytics-chart__column" key={item.label}><div className="analytics-chart__bars"><span className="analytics-bar analytics-bar--complete" style={{ height: `${Math.max(item.completed ? 5 : 0, item.completed / maxActivity * 100)}%` }} title={`${item.completed} completed`} /><span className="analytics-bar analytics-bar--failed" style={{ height: `${Math.max(item.failed ? 5 : 0, item.failed / maxActivity * 100)}%` }} title={`${item.failed} failed`} /></div><span>{item.label}</span></div>)}</div><div className="analytics-legend"><span><i data-tone="success" />Completed</span><span><i data-tone="risk" />Failed</span></div></> : <p className="analytics-empty">No records fall within this period.</p>}
          <p className="analytics-caption">Counts include saved completed and failed records with valid timestamps. Each bar represents a seven-day interval.</p>
        </section>
        <aside className="analytics-insights" aria-labelledby="insights-heading"><p className="analytics-eyebrow">Record observations</p><h3 id="insights-heading">At a glance</h3><dl>
          <div><dt>Most recently assessed</dt><dd>{latest ? <><strong>{hostname(latest.website_url)}</strong><span>{dateLabel(timestamp(latest))} · {latest.status}</span></> : "Unavailable"}</dd></div>
          <div><dt>Lowest available website score</dt><dd>{lowest ? <><strong>{lowest.name}</strong><span>{lowest.score}% · latest scored completed record</span></> : "No completed scores available"}</dd></div>
          <div><dt>Record status distribution</dt><dd><strong>{metrics.completed} completed · {metrics.failed} failed</strong><span>Other statuses: {filtered.filter((scan) => !["completed", "failed"].includes(scan.status)).length}</span></dd></div>
        </dl></aside>
      </div>

      <section className="analytics-websites mt-10" aria-labelledby="website-comparison-heading"><div className="analytics-section-head"><div><p className="analytics-eyebrow">Host comparison</p><h3 id="website-comparison-heading">Website assessments</h3></div><Link to="/history">Open scan history <ArrowUpRight size={14} aria-hidden="true" /></Link></div>
        {websites.length ? <div className="analytics-table-wrap"><table className="analytics-table"><thead><tr><th scope="col">Website</th><th scope="col">Assessments</th><th scope="col">Latest status</th><th scope="col">Latest scored result</th><th scope="col">Risk</th><th scope="col">Latest assessment</th></tr></thead><tbody>{websites.map((site) => <tr key={site.name}><td><strong>{site.name}</strong></td><td>{site.count}</td><td><span data-status={site.latest.status}>{site.latest.status}</span></td><td>{site.score === null ? "Unavailable" : `${site.score}%`}</td><td>{site.risk}</td><td>{dateLabel(timestamp(site.latest))}</td></tr>)}</tbody></table></div> : <p className="analytics-empty">No website records are available for this period.</p>}
      </section>
      <p className="analytics-note">Scores and risk labels summarize saved automated assessment indicators. They are not legal conclusions; website comparisons use the latest available scored completed record.</p>
    </>}
  </div>;
}
