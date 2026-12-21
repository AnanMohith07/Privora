import { useCallback, useEffect, useMemo, useState } from "react";
import { getScan, getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanDetail, type ScanRecord } from "../services/scanApi";
import type { PrivacyPolicyAnalysis, PrivacyPolicyTopic } from "../types/scan";
import "../styles/privacy-policy-analyzer.css";

function label(value: string) { return value.replaceAll("_", " "); }

export default function PrivacyPolicyAnalyzer() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<ScanDetail | null>(null);
  const [selectedTopic, setSelectedTopic] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState("");

  const loadScans = useCallback(async () => {
    setLoadingList(true);
    try {
      const records = await getScans();
      const available = records.filter((scan) => scan.status === "completed" && scan.has_result).sort((a, b) => Date.parse(b.completed_at ?? b.created_at) - Date.parse(a.completed_at ?? a.created_at));
      setScans(available);
      setSelectedId((current) => current && available.some((scan) => scan.id === current) ? current : available[0]?.id ?? "");
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load saved scans."); }
    finally { setLoadingList(false); }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) { setDetail(null); return; }
    setLoadingDetail(true);
    try { setDetail(await getScan(id)); setError(""); }
    catch (cause) { setDetail(null); setError(cause instanceof Error ? cause.message : "Could not load saved scan details."); }
    finally { setLoadingDetail(false); }
  }, []);

  useEffect(() => {
    void loadScans();
    window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans);
    return () => window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans);
  }, [loadScans]);

  useEffect(() => { void loadDetail(selectedId); }, [loadDetail, selectedId]);

  const analysis: PrivacyPolicyAnalysis | undefined = detail?.result_data?.privacy_policy_analysis;
  const recommendations = detail?.result_data?.compliance_assessment?.recommendations ?? [];
  const topics = analysis?.topics ?? [];
  const topic: PrivacyPolicyTopic | undefined = topics.find((item) => item.topic === selectedTopic) ?? topics[0];
  const policyUrl = analysis?.extraction.policy_url;
  const selectedRecord = useMemo(() => scans.find((scan) => scan.id === selectedId), [scans, selectedId]);

  return <main className="policy-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="policy-intro"><p className="policy-eyebrow">Policy intelligence / Analysis</p><h2 className="policy-title">Privacy policy analysis.</h2><p className="policy-description">Examine policy disclosures and potential gaps identified during saved website assessments. Findings are automated indicators for review, not legal advice or a compliance determination.</p></header>
    {error && <div className="policy-error" role="alert"><span>{error}</span><button type="button" onClick={() => { void loadScans(); if (selectedId) void loadDetail(selectedId); }}>Retry</button></div>}
    <section className="policy-workspace mt-7">
      <aside className="policy-selector"><label htmlFor="policy-scan-selector">Website assessment</label><select id="policy-scan-selector" value={selectedId} onChange={(event) => { setSelectedId(event.target.value); setSelectedTopic(""); }} disabled={loadingList || scans.length === 0}><option value="">{loadingList ? "Loading assessments…" : scans.length ? "Select an assessment" : "No saved assessments"}</option>{scans.map((scan) => <option key={scan.id} value={scan.id}>{scan.website_url} · {new Date(scan.completed_at ?? scan.created_at).toLocaleDateString()}</option>)}</select><p>Select a completed saved scan. This page displays its existing policy analysis without starting a new scan.</p></aside>
      {loadingDetail ? <p className="policy-state" role="status">Loading saved policy analysis…</p> : !selectedRecord ? <section className="policy-empty"><h3>No saved assessments available</h3><p>Run a website scan to create policy observations that can be reviewed here.</p></section> : !detail?.result_data ? <section className="policy-empty"><h3>Saved result unavailable</h3><p>The selected scan does not have accessible result details.</p></section> : !analysis ? <section className="policy-empty"><h3>Policy analysis unavailable</h3><p>This saved result does not include policy extraction and topic analysis. Older scan results may not contain these fields.</p>{detail.result_data.privacy_policy_links.length > 0 && <div className="policy-links"><h4>Policy links detected during this scan</h4>{detail.result_data.privacy_policy_links.map((url) => <a key={url} href={url} target="_blank" rel="noreferrer">{url}</a>)}</div>}</section> : <>
        <section className="policy-document" aria-labelledby="policy-findings-heading"><div className="policy-document-meta"><div><p className="policy-eyebrow">Saved extraction</p><h3 id="policy-findings-heading">{analysis.extraction.title || "Policy document"}</h3></div><span data-status={analysis.extraction.status}>{label(analysis.extraction.status)}</span></div>
          {policyUrl ? <a className="policy-url" href={policyUrl} target="_blank" rel="noreferrer">{policyUrl}</a> : <p className="policy-url">Policy URL unavailable</p>}
          <p className="policy-scan-meta">Website {detail.website_url} · Scan {new Date(detail.completed_at ?? detail.created_at).toLocaleString()}</p>
          {analysis.extraction.text_excerpt && <blockquote className="policy-excerpt">{analysis.extraction.text_excerpt}</blockquote>}
          <div className="policy-analysis-label"><h4>Topic indicators</h4><p>Contextual text matches only. “Not identified” means no matching language was found in the extracted text; it does not prove the disclosure is absent.</p></div>
          <ul className="policy-topic-list">{topics.map((item) => <li key={item.topic}><button type="button" aria-pressed={(topic?.topic ?? "") === item.topic} onClick={() => setSelectedTopic(item.topic)}><span>{label(item.topic)}</span><em data-status={item.status}>{label(item.status)}</em></button></li>)}</ul>
          {topics.length === 0 && <p className="policy-state">No topic indicators were included in this saved analysis.</p>}
          {analysis.sections && analysis.sections.length > 0 && <section className="policy-subsection"><h4>Detected policy sections</h4>{analysis.sections.map((section, index) => <article key={`${section.title}-${index}`}><strong>{section.title}</strong>{section.evidence.map((evidence, evidenceIndex) => <p key={evidenceIndex}>{evidence}</p>)}</article>)}</section>}
          {analysis.disclosures && analysis.disclosures.length > 0 && <section className="policy-subsection"><h4>Disclosure indicators</h4>{analysis.disclosures.map((disclosure) => <article key={disclosure.name}><div className="policy-disclosure-head"><strong>{label(disclosure.name)}</strong><span data-status={disclosure.status}>{label(disclosure.status)} · {disclosure.confidence} confidence</span></div>{disclosure.section && <small>Section: {disclosure.section}</small>}{disclosure.value && <p>{Array.isArray(disclosure.value) ? disclosure.value.join(", ") : disclosure.value}</p>}{disclosure.evidence.map((evidence, index) => <p key={index}>{evidence}</p>)}</article>)}</section>}
        </section>
        <aside className="policy-support"><section className="policy-detail-panel"><p className="policy-eyebrow">Selected indicator</p>{topic ? <><h3>{label(topic.topic)}</h3><span className="policy-status" data-status={topic.status}>{label(topic.status)}</span><p>{topic.explanation}</p>{topic.section && <small>Section: {topic.section}</small>}{topic.confidence && <small>Confidence: {topic.confidence}</small>}{topic.evidence.length > 0 && <div className="policy-evidence"><h4>Matched text evidence</h4>{topic.evidence.map((evidence, index) => <blockquote key={index}>{evidence}</blockquote>)}</div>}</> : <p>No topic detail is available.</p>}</section>
          {analysis.quality_findings && analysis.quality_findings.length > 0 && <section className="policy-support-section"><h3>Wording for review</h3>{analysis.quality_findings.map((finding, index) => <article key={`${finding.kind}-${index}`}><strong>{label(finding.topic)}</strong><p>{finding.explanation}</p>{finding.section && <small>Section: {finding.section}</small>}{finding.evidence.map((evidence, evidenceIndex) => <blockquote key={evidenceIndex}>{evidence}</blockquote>)}<small>{finding.confidence} confidence</small></article>)}</section>}
          {recommendations.length > 0 && <section className="policy-support-section"><h3>Existing assessment recommendations</h3>{recommendations.map((recommendation) => <article key={recommendation.id}><strong>{recommendation.title}</strong><p>{recommendation.description}</p><small>{recommendation.framework} · {recommendation.provisions.join(", ")}</small><p>{recommendation.corrective_action}</p></article>)}</section>}
          {analysis.completeness && <section className="policy-support-section"><h3>Text coverage indicator</h3><p>{analysis.completeness.identified} identified · {analysis.completeness.vague} vague · {analysis.completeness.not_identified} not identified{analysis.completeness.coverage === null ? "" : ` · ${analysis.completeness.coverage}%`}</p><small>{analysis.completeness.note}</small></section>}
          {[...analysis.extraction.limitations, ...analysis.limitations].length > 0 && <section className="policy-support-section"><h3>Limitations</h3><ul>{[...analysis.extraction.limitations, ...analysis.limitations].map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
        </aside>
      </>}
    </section>
  </main>;
}
