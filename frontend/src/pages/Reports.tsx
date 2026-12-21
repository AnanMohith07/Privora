import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { openScanPdfReport } from "../services/pdfReport";
import { getScan, getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanDetail, type ScanRecord } from "../services/scanApi";
import "../styles/reports.css";

type Range = "all" | "30" | "90";
function hostname(url: string) { try { return new URL(url).hostname.toLowerCase().replace(/\.$/, ""); } catch { return url.trim().toLowerCase(); } }
function scanTimestamp(scan: ScanRecord) { const value = Date.parse(scan.completed_at || scan.created_at); return Number.isFinite(value) ? value : 0; }

export default function Reports() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [details, setDetails] = useState<Map<string, ScanDetail>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState("");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<Range>("all");
  const [framework, setFramework] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const records = (await getScans()).filter((scan) => scan.status === "completed" && scan.has_result).sort((a, b) => scanTimestamp(b) - scanTimestamp(a));
      const responses = await Promise.allSettled(records.map((scan) => getScan(scan.id)));
      const loaded = new Map(responses.flatMap((response) => response.status === "fulfilled" ? [[response.value.id, response.value] as const] : []));
      setScans(records); setDetails(loaded); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load saved assessments."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, load); return () => window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, load); }, [load]);

  const frameworks = useMemo(() => [...new Set([...details.values()].flatMap((detail) => Object.keys(detail.result_data?.compliance_assessment?.scores ?? {})))].sort(), [details]);
  const filtered = useMemo(() => scans.filter((scan) => {
    const query = search.trim().toLowerCase();
    const scoreFrameworks = Object.keys(details.get(scan.id)?.result_data?.compliance_assessment?.scores ?? {});
    const timestamp = scanTimestamp(scan);
    const cutoff = range === "all" ? 0 : Date.now() - Number(range) * 86400000;
    return (!query || hostname(scan.website_url).includes(query)) && (!framework || scoreFrameworks.includes(framework)) && (!cutoff || timestamp >= cutoff);
  }), [details, framework, range, scans, search]);
  async function generate(scan: ScanRecord) {
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) { setError("Allow pop-ups to open the printable PDF report."); return; }
    setOpening(scan.id); setError("");
    try {
      const detail = details.get(scan.id) ?? await getScan(scan.id);
      if (!detail.result_data) throw new Error("This scan has no saved result to report.");
      openScanPdfReport(detail.result_data, { completed_at: detail.completed_at ?? detail.created_at, response: detail.result_data }, reportWindow);
    } catch (cause) { reportWindow.close(); setError(cause instanceof Error ? cause.message : "Could not generate the report."); }
    finally { setOpening(""); }
  }

  const reset = () => { setSearch(""); setRange("all"); setFramework(""); };
  return <main className="reports-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="reports-intro"><p className="reports-eyebrow">Documentation / Reports</p><h2 className="reports-title">Reports &amp; documents.</h2><p className="reports-description">Open assessment results and generate a printable PDF from a saved completed scan. Reports are prepared on demand and are not stored as separate files.</p></header>
    {error && <div className="reports-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()}>Retry records</button></div>}
    {loading ? <p className="reports-state" role="status">Loading saved assessments…</p> : scans.length === 0 ? <section className="reports-empty"><h3>No saved assessment reports</h3><p>Completed scans with saved results can generate a report.</p></section> : <>
      <section className="reports-summary" aria-label="Report inventory summary"><div><span>Completed assessments</span><strong>{scans.length}</strong><small>Saved completed scans with results</small></div><div><span>Scored assessments</span><strong>{scans.filter((scan) => scan.compliance_score !== null).length}</strong><small>Score from saved scan record</small></div><div><span>Frameworks represented</span><strong>{frameworks.length || "N/A"}</strong><small>Across retrieved assessment results</small></div></section>
      <section className="reports-inventory"><div className="reports-section-head"><div><p className="reports-eyebrow">Saved scan results</p><h3>Assessment reports</h3></div><span>{filtered.length} assessments shown</span></div>
        <div className="reports-filters"><label><span>Website hostname</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search website" /></label><label><span>Assessment date</span><select value={range} onChange={(event) => setRange(event.target.value as Range)}><option value="all">Any date</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label><label><span>Framework coverage</span><select value={framework} onChange={(event) => setFramework(event.target.value)}><option value="">Any framework</option>{frameworks.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><button type="button" onClick={reset}>Reset filters</button></div>
        {filtered.length === 0 ? <p className="reports-state">No completed assessments match these filters.</p> : <><div className="reports-table-wrap"><table className="reports-table"><thead><tr><th>Website</th><th>Scan date</th><th>Status</th><th>Score</th><th>Risk</th><th>Framework coverage</th><th>Report</th><th>Assessment</th></tr></thead><tbody>{filtered.map((scan) => { const data = details.get(scan.id)?.result_data?.compliance_assessment; const names = Object.keys(data?.scores ?? {}); return <tr key={scan.id}><td><strong>{hostname(scan.website_url)}</strong></td><td>{scanTimestamp(scan) ? new Date(scanTimestamp(scan)).toLocaleString() : "Unavailable"}</td><td><span className="reports-complete">Completed</span></td><td>{scan.compliance_score === null ? "Unavailable" : `${scan.compliance_score}%`}</td><td>{scan.risk_level || "Unavailable"}</td><td>{names.length ? names.join(", ") : "Unavailable"}</td><td><button type="button" className="reports-generate" disabled={opening === scan.id} onClick={() => void generate(scan)}><ArrowDownToLine size={14} aria-hidden="true" />{opening === scan.id ? "Preparing…" : "Generate PDF"}</button></td><td><Link to={`/scan/results/${scan.id}`}>View results <ArrowUpRight size={13} aria-hidden="true" /></Link></td></tr>; })}</tbody></table></div><div className="reports-mobile-list">{filtered.map((scan) => { const data = details.get(scan.id)?.result_data?.compliance_assessment; return <article key={scan.id}><div className="reports-mobile-title"><strong>{hostname(scan.website_url)}</strong><span>Completed</span></div><p>{scanTimestamp(scan) ? new Date(scanTimestamp(scan)).toLocaleString() : "Date unavailable"}</p><dl><div><dt>Score</dt><dd>{scan.compliance_score === null ? "Unavailable" : `${scan.compliance_score}%`}</dd></div><div><dt>Risk</dt><dd>{scan.risk_level || "Unavailable"}</dd></div><div><dt>Frameworks</dt><dd>{Object.keys(data?.scores ?? {}).join(", ") || "Unavailable"}</dd></div></dl><div className="reports-mobile-actions"><button type="button" className="reports-generate" disabled={opening === scan.id} onClick={() => void generate(scan)}><ArrowDownToLine size={14} aria-hidden="true" />{opening === scan.id ? "Preparing…" : "Generate PDF"}</button><Link to={`/scan/results/${scan.id}`}>View results <ArrowUpRight size={13} aria-hidden="true" /></Link></div></article>; })}</div></>}
      </section><p className="reports-note">PDF content is generated in a printable browser document from the selected saved scan result. No separate report file or download URL is stored.</p>
    </>}
  </main>;
}
