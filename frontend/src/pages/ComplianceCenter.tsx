import { useCallback, useEffect, useMemo, useState } from "react";
import { getScan, getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanDetail, type ScanRecord } from "../services/scanApi";
import type { RegulatoryAssessmentFinding } from "../types/scan";
import "../styles/compliance-center.css";

function host(url: string) { try { return new URL(url).hostname.toLowerCase().replace(/\.$/, ""); } catch { return url.trim().toLowerCase(); } }
function timestamp(scan: ScanRecord) { const time = Date.parse(scan.completed_at || scan.created_at); return Number.isFinite(time) ? time : 0; }
function label(value: string) { return value.replaceAll("_", " "); }

export default function ComplianceCenter() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [details, setDetails] = useState<Map<string, ScanDetail>>(new Map());
  const [selectedId, setSelectedId] = useState("");
  const [framework, setFramework] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedRuleId, setSelectedRuleId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await getScans();
      const completed = all.filter((scan) => scan.status === "completed" && scan.has_result).sort((a, b) => timestamp(b) - timestamp(a));
      const fetched = await Promise.allSettled(completed.map((scan) => getScan(scan.id)));
      const loaded = new Map(fetched.flatMap((item) => item.status === "fulfilled" ? [[item.value.id, item.value] as const] : []));
      setScans(completed);
      setDetails(loaded);
      setSelectedId((current) => current && completed.some((scan) => scan.id === current) ? current : completed[0]?.id ?? "");
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load saved compliance assessments."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, load); return () => window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, load); }, [load]);

  const latestByWebsite = useMemo(() => {
    const result = new Map<string, ScanRecord>();
    for (const scan of scans) { const key = host(scan.website_url); if (!result.has(key)) result.set(key, scan); }
    return [...result.values()];
  }, [scans]);
  const selected = details.get(selectedId);
  const assessment = selected?.result_data?.compliance_assessment;
  const availableFrameworks = useMemo(() => [...new Set(scans.flatMap((scan) => Object.keys(details.get(scan.id)?.result_data?.compliance_assessment?.scores ?? {})))].sort(), [details, scans]);
  const filteredWebsites = latestByWebsite.filter((scan) => {
    const data = details.get(scan.id)?.result_data?.compliance_assessment;
    const query = search.trim().toLowerCase();
    return (!query || host(scan.website_url).includes(query)) && (!framework || Boolean(data?.scores[framework] || data?.findings.some((item) => item.framework === framework)));
  });
  const findings = useMemo(() => (assessment?.findings ?? []).filter((finding) => (!framework || finding.framework === framework) && (!status || finding.status === status) && (!search || [finding.rule_id, finding.reference, finding.requirement].some((value) => value.toLowerCase().includes(search.toLowerCase())))), [assessment, framework, search, status]);
  const selectedRule = findings.find((finding) => finding.rule_id === selectedRuleId) ?? findings[0];
  const recommendation = selectedRule ? assessment?.recommendations.find((item) => item.related_finding_ids.includes(selectedRule.rule_id)) : undefined;
  const reset = () => { setFramework(""); setStatus(""); setSearch(""); };

  return <main className="compliance-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="compliance-intro"><p className="compliance-eyebrow">Regulatory intelligence / Compliance</p><h2 className="compliance-title">Compliance center.</h2><p className="compliance-description">Review automated regulatory assessment evidence from saved website scans across the frameworks represented in each result. These indicative assessments are not legal advice, legal certification, or complete framework coverage.</p></header>
    {error && <div className="compliance-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()}>Retry</button></div>}
    {loading ? <p className="compliance-state" role="status">Loading saved compliance assessments…</p> : latestByWebsite.length === 0 ? <section className="compliance-empty"><h3>No completed saved assessments</h3><p>Completed scans with stored compliance assessment details will appear here.</p></section> : <>
      <section className="compliance-overview" aria-labelledby="compliance-websites-heading"><div className="compliance-section-head"><div><p className="compliance-eyebrow">Latest completed scan per hostname</p><h3 id="compliance-websites-heading">Website assessments</h3></div><span>{filteredWebsites.length} websites shown</span></div>
        <div className="compliance-selectors"><label><span>Website assessment</span><select value={selectedId} onChange={(event) => { setSelectedId(event.target.value); setSelectedRuleId(""); }}><option value="">Select a website</option>{latestByWebsite.map((scan) => <option key={scan.id} value={scan.id}>{host(scan.website_url)} · {new Date(timestamp(scan)).toLocaleDateString()}</option>)}</select></label><label><span>Search website or rule</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Hostname, rule ID or requirement" /></label><label><span>Framework</span><select value={framework} onChange={(event) => setFramework(event.target.value)}><option value="">All available frameworks</option>{availableFrameworks.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label><span>Assessment status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{[...new Set((assessment?.findings ?? []).map((item) => item.status))].sort().map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label><button type="button" onClick={reset}>Reset filters</button></div>
        {filteredWebsites.length === 0 ? <p className="compliance-state">No websites match the selected filters.</p> : <div className="compliance-table-wrap"><table className="compliance-table"><thead><tr><th>Website</th><th>Assessment date</th><th>Overall score</th><th>Risk</th><th>Evaluated rules</th><th>Frameworks</th><th>Assessment</th></tr></thead><tbody>{filteredWebsites.map((scan) => { const data = details.get(scan.id)?.result_data?.compliance_assessment; const overall = data?.scoring_assessment?.overall; return <tr key={scan.id} className={scan.id === selectedId ? "is-selected" : ""}><td><button type="button" className="compliance-select-row" onClick={() => { setSelectedId(scan.id); setSelectedRuleId(""); }}>{host(scan.website_url)}</button></td><td>{new Date(timestamp(scan)).toLocaleDateString()}</td><td>{overall?.compliance_score == null ? "Unavailable" : `${overall.compliance_score}%`}</td><td>{overall?.risk_level ?? "Unavailable"}</td><td>{data?.scores ? Object.values(data.scores).reduce((sum, item) => sum + item.assessed_requirements, 0) : "Unavailable"}</td><td>{data ? Object.keys(data.scores).join(", ") || "Unavailable" : "Unavailable"}</td><td>{data ? "Available" : "Unavailable"}</td></tr>; })}</tbody></table></div>}
      </section>
      {!selected ? <p className="compliance-state">Select an assessment to inspect its saved rule details.</p> : !assessment ? <section className="compliance-empty"><h3>Compliance assessment unavailable</h3><p>This saved scan does not include the assessment structure required for framework and rule exploration.</p><a href={`/scan/results/${selected.id}`}>Open full scan results</a></section> : <>
        <section className="compliance-score-summary"><div><span>Assessment scope</span><strong>{assessment.assessment_scope || "Unavailable"}</strong></div><div><span>Scoring method</span><strong>{assessment.scoring_method || "Unavailable"}</strong></div><div><span>Framework summaries</span><strong>{Object.keys(assessment.framework_summaries).length || "Unavailable"}</strong></div></section>
        <section className="compliance-frameworks" aria-label="Framework scores">{Object.entries(assessment.scores).filter(([name]) => !framework || name === framework).map(([name, score]) => <article key={name}><p>{name}</p><strong>{score.score === null ? "N/A" : `${score.score}%`}</strong><small>{score.assessed_requirements} scored requirements · {score.excluded_inconclusive ?? 0} inconclusive excluded · {score.excluded_unknown_applicability ?? 0} unknown applicability excluded</small><span>{score.calculation}</span></article>)}</section>
        <div className="compliance-explorer"><section className="compliance-rules"><div className="compliance-section-head"><div><p className="compliance-eyebrow">Saved assessment evidence</p><h3>Rule findings</h3></div><span>{findings.length} findings</span></div>{findings.length === 0 ? <p className="compliance-state">No rule findings are available for this selection.</p> : <ul>{findings.map((finding) => <li key={finding.rule_id}><button type="button" aria-pressed={selectedRule?.rule_id === finding.rule_id} onClick={() => setSelectedRuleId(finding.rule_id)}><span><strong>{finding.rule_id}</strong><small>{finding.framework} · {finding.reference}</small></span><em data-status={finding.status}>{label(finding.status)}</em></button></li>)}</ul>}</section>
          <aside className="compliance-rule-detail">{selectedRule ? <RuleDetail finding={selectedRule} recommendation={recommendation} /> : <p className="compliance-state">Select a finding to inspect its evidence and recommendation.</p>}</aside>
        </div>
        {assessment.limitations.length > 0 && <section className="compliance-limitations"><h3>Assessment limitations</h3><ul>{assessment.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
      </>}
    </>}
  </main>;
}

function RuleDetail({ finding, recommendation }: { finding: RegulatoryAssessmentFinding; recommendation?: { title: string; description: string; corrective_action: string; provisions: string[]; source: string } }) {
  return <><p className="compliance-eyebrow">Selected rule</p><h3>{finding.requirement || finding.rule_id}</h3><dl><div><dt>Identifier</dt><dd>{finding.rule_id}</dd></div><div><dt>Framework / provision</dt><dd>{finding.framework} · {finding.reference || "Unavailable"}</dd></div><div><dt>Assessment status</dt><dd data-status={finding.status}>{label(finding.status)}</dd></div><div><dt>Applicability</dt><dd>{label(finding.applicability)}</dd></div><div><dt>Risk / confidence</dt><dd>{finding.risk_level} · {finding.confidence}</dd></div><div><dt>Evidence kind</dt><dd>{finding.evidence_kind || "Unavailable"}</dd></div></dl>{finding.explanation && <section><h4>Evaluation explanation</h4><p>{finding.explanation}</p></section>}{finding.evidence.length > 0 && <section><h4>Collected evidence</h4><ul>{finding.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}{finding.missing_evidence.length > 0 && <section><h4>Missing evidence</h4><ul>{finding.missing_evidence.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}{finding.recommended_action && <section><h4>Suggested review</h4><p>{finding.recommended_action}</p></section>}{recommendation && <section className="compliance-recommendation"><h4>{recommendation.title}</h4><p>{recommendation.description}</p><p><strong>Action:</strong> {recommendation.corrective_action}</p>{recommendation.provisions.length > 0 && <p>Provisions: {recommendation.provisions.join(", ")}</p>}{recommendation.source && <p>Source: {recommendation.source}</p>}</section>}</>;
}
