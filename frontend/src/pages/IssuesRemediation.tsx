import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getScan, getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanDetail, type ScanRecord } from "../services/scanApi";
import type { RegulatoryAssessmentFinding } from "../types/scan";
import "../styles/issues-remediation.css";

interface IssueRecord { key: string; scan: ScanDetail; finding: RegulatoryAssessmentFinding; category: string; action?: { title: string; description: string; corrective_action: string; source: string; provisions: string[] } }
function hostname(url: string) { try { return new URL(url).hostname.toLowerCase().replace(/\.$/, ""); } catch { return url.trim().toLowerCase(); } }
function scanTime(scan: ScanRecord) { const value = Date.parse(scan.completed_at || scan.created_at); return Number.isFinite(value) ? value : 0; }
function label(value: string) { return value.replaceAll("_", " "); }
const severityRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, undetermined: 4 };

export default function IssuesRemediation() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [details, setDetails] = useState<ScanDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState("");
  const [framework, setFramework] = useState("");
  const [category, setCategory] = useState("");
  const [website, setWebsite] = useState("");
  const [sort, setSort] = useState("severity");
  const [selectedKey, setSelectedKey] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const records = (await getScans()).filter((scan) => scan.status === "completed" && scan.has_result).sort((a, b) => scanTime(b) - scanTime(a));
      const settled = await Promise.allSettled(records.map((scan) => getScan(scan.id)));
      const loaded = settled.flatMap((item) => item.status === "fulfilled" ? [item.value] : []);
      setScans(records);
      setDetails(loaded);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load saved findings."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, load); return () => window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, load); }, [load]);

  const issues = useMemo<IssueRecord[]>(() => details.flatMap((scan) => {
    const assessment = scan.result_data?.compliance_assessment;
    if (!assessment) return [];
    return assessment.findings.filter((finding) => finding.status === "potential_issue" || finding.status === "non_compliant").map((finding) => {
      const recommendation = assessment.recommendations.find((item) => item.related_finding_ids.includes(finding.rule_id));
      return { key: `${scan.id}:${finding.rule_id}`, scan, finding, category: "Regulatory assessment", action: recommendation ? { title: recommendation.title, description: recommendation.description, corrective_action: recommendation.corrective_action, source: recommendation.source, provisions: recommendation.provisions } : undefined };
    });
  }), [details]);
  const websites = useMemo(() => [...new Set(issues.map((item) => hostname(item.scan.website_url)))].sort(), [issues]);
  const frameworks = useMemo(() => [...new Set(issues.map((item) => item.finding.framework))].sort(), [issues]);
  const filtered = useMemo(() => issues.filter((item) => {
    const query = search.trim().toLowerCase();
    return (!query || [item.finding.rule_id, item.finding.reference, item.finding.requirement, hostname(item.scan.website_url), item.finding.explanation].some((value) => value.toLowerCase().includes(query)))
      && (!severity || item.finding.risk_level === severity)
      && (!framework || item.finding.framework === framework)
      && (!category || item.category === category)
      && (!website || hostname(item.scan.website_url) === website);
  }).sort((a, b) => sort === "latest" ? scanTime(b.scan) - scanTime(a.scan) : (severityRank[a.finding.risk_level] ?? 5) - (severityRank[b.finding.risk_level] ?? 5) || scanTime(b.scan) - scanTime(a.scan)), [category, framework, issues, search, severity, sort, website]);
  const selected = filtered.find((item) => item.key === selectedKey) ?? filtered[0];
  const severeCount = issues.filter((item) => ["critical", "high"].includes(item.finding.risk_level)).length;
  const reset = () => { setSearch(""); setSeverity(""); setFramework(""); setCategory(""); setWebsite(""); setSort("severity"); };

  return <main className="issues-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="issues-intro"><p className="issues-eyebrow">Privacy operations / Remediation</p><h2 className="issues-title">Issues &amp; remediation.</h2><p className="issues-description">Review potential issues identified in saved regulatory assessments alongside their evidence and suggested actions. These findings are assessment observations, not a persisted issue register.</p></header>
    {error && <div className="issues-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()}>Retry</button></div>}
    {loading ? <p className="issues-state" role="status">Loading saved findings…</p> : scans.length === 0 ? <section className="issues-empty"><h3>No completed saved assessments</h3><p>Completed scans with regulatory findings will appear here.</p></section> : issues.length === 0 ? <section className="issues-empty"><h3>No potential issues in saved assessments</h3><p>No regulatory findings with potential issue or non-compliant status were returned. Inconclusive findings are not counted as issues.</p></section> : <>
      <section className="issues-summary"><div><span>Finding observations</span><strong>{issues.length}</strong><small>Across saved completed scans; repeated findings retain scan context</small></div><div><span>High / critical risk</span><strong data-tone={severeCount ? "risk" : "neutral"}>{severeCount}</strong><small>Risk level supplied by the assessment</small></div><div><span>Related recommendations</span><strong>{issues.filter((item) => item.action).length}</strong><small>Existing actions linked to a finding</small></div></section>
      <section className="issues-inventory"><div className="issues-section-head"><div><p className="issues-eyebrow">Saved assessment findings</p><h3>Review queue</h3></div><span>{filtered.length} observations shown</span></div>
        <div className="issues-filters"><label><span>Search</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Website, rule or finding" /></label><label><span>Website</span><select value={website} onChange={(event) => setWebsite(event.target.value)}><option value="">All websites</option>{websites.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label><span>Severity</span><select value={severity} onChange={(event) => setSeverity(event.target.value)}><option value="">All risk levels</option>{[...new Set(issues.map((item) => item.finding.risk_level))].sort((a, b) => (severityRank[a] ?? 5) - (severityRank[b] ?? 5)).map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label><label><span>Framework</span><select value={framework} onChange={(event) => setFramework(event.target.value)}><option value="">All frameworks</option>{frameworks.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label><span>Category / source</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All sources</option><option value="Regulatory assessment">Regulatory assessment</option></select></label><label><span>Sort</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="severity">Severity, then latest</option><option value="latest">Latest observation</option></select></label><button type="button" onClick={reset}>Reset filters</button></div>
        {filtered.length === 0 ? <p className="issues-state">No findings match these filters.</p> : <div className="issues-layout"><ul className="issues-list">{filtered.map((item) => <li key={item.key}><button type="button" aria-pressed={selected?.key === item.key} onClick={() => setSelectedKey(item.key)}><span className="issues-list-main"><strong>{item.finding.requirement || item.finding.rule_id}</strong><small>{hostname(item.scan.website_url)} · {item.finding.framework} · {item.finding.rule_id}</small><small>{new Date(scanTime(item.scan)).toLocaleDateString()} · {item.category}</small></span><em data-risk={item.finding.risk_level}>{label(item.finding.risk_level)}</em></button></li>)}</ul>
          {selected ? <aside className="issues-detail"><div className="issues-detail-head"><div><p className="issues-eyebrow">Finding observation</p><h3>{selected.finding.requirement || selected.finding.rule_id}</h3><span>{hostname(selected.scan.website_url)} · {new Date(scanTime(selected.scan)).toLocaleString()}</span></div><Link to={`/scan/results/${selected.scan.id}`}>Open originating scan</Link></div><dl><div><dt>Severity / status</dt><dd data-risk={selected.finding.risk_level}>{label(selected.finding.risk_level)} · {label(selected.finding.status)}</dd></div><div><dt>Framework / provision</dt><dd>{selected.finding.framework} · {selected.finding.reference || "Unavailable"}</dd></div><div><dt>Rule ID</dt><dd>{selected.finding.rule_id}</dd></div><div><dt>Applicability</dt><dd>{label(selected.finding.applicability)}</dd></div><div><dt>Confidence / evidence kind</dt><dd>{selected.finding.confidence} · {selected.finding.evidence_kind || "Unavailable"}</dd></div></dl><section><h4>Evaluation explanation</h4><p>{selected.finding.explanation || "Unavailable"}</p></section>{selected.finding.evidence.length > 0 && <section><h4>Evidence</h4><ul>{selected.finding.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}{selected.finding.missing_evidence.length > 0 && <section><h4>Missing evidence</h4><ul>{selected.finding.missing_evidence.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}{selected.finding.recommended_action && <section><h4>Suggested action</h4><p>{selected.finding.recommended_action}</p></section>}{selected.action && <section className="issues-recommendation"><h4>{selected.action.title}</h4><p>{selected.action.description}</p><p><strong>Corrective action:</strong> {selected.action.corrective_action}</p>{selected.action.provisions.length > 0 && <p>Provisions: {selected.action.provisions.join(", ")}</p>}{selected.action.source && <p>Source: {selected.action.source}</p>}</section>}<p className="issues-no-lifecycle">No remediation status is stored for this finding. Reviewing this item here does not update compliance or mark it resolved.</p></aside> : <p className="issues-state">Select a finding to inspect its details.</p>}</div>}
      </section>
    </>}
  </main>;
}
