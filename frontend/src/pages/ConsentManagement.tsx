import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getScan, getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanDetail, type ScanRecord } from "../services/scanApi";
import "../styles/consent-management.css";

function host(url: string) {
  try { return new URL(url).hostname.toLowerCase().replace(/\.$/, ""); }
  catch { return url.trim().toLowerCase(); }
}
function time(scan: ScanRecord) {
  const value = Date.parse(scan.completed_at || scan.created_at);
  return Number.isFinite(value) ? value : 0;
}
function displayDate(scan: ScanRecord) { return time(scan) ? new Date(time(scan)).toLocaleString() : "Date unavailable"; }
function label(value: string) { return value.replaceAll("_", " "); }

export default function ConsentManagement() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<ScanDetail | null>(null);
  const [details, setDetails] = useState<Map<string, ScanDetail>>(new Map());
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [mechanismFilter, setMechanismFilter] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("");

  const loadScans = useCallback(async () => {
    setLoadingList(true);
    try {
      const records = await getScans();
      const completed = records.filter((scan) => scan.status === "completed" && scan.has_result).sort((a, b) => time(b) - time(a));
      setScans(completed);
      const fetched = await Promise.allSettled(completed.map((scan) => getScan(scan.id)));
      setDetails(new Map(fetched.flatMap((item) => item.status === "fulfilled" ? [[item.value.id, item.value] as const] : [])));
      setSelectedId((current) => current && completed.some((scan) => scan.id === current) ? current : completed[0]?.id ?? "");
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load saved assessments."); }
    finally { setLoadingList(false); }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) { setDetail(null); return; }
    setLoadingDetail(true);
    try { const loaded = await getScan(id); setDetail(loaded); setDetails((current) => new Map(current).set(loaded.id, loaded)); setError(""); }
    catch (cause) { setDetail(null); setError(cause instanceof Error ? cause.message : "Could not load consent observations."); }
    finally { setLoadingDetail(false); }
  }, []);

  useEffect(() => {
    void loadScans();
    window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans);
    return () => window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans);
  }, [loadScans]);
  useEffect(() => { void loadDetail(selectedId); }, [loadDetail, selectedId]);

  const latestByWebsite = useMemo(() => {
    const map = new Map<string, ScanRecord>();
    for (const scan of scans) {
      const key = host(scan.website_url);
      if (!map.has(key)) map.set(key, scan);
    }
    return [...map.values()];
  }, [scans]);

  const summaries = useMemo(() => latestByWebsite.map((scan) => {
    const result = details.get(scan.id)?.result_data;
    return { scan, website: host(scan.website_url), mechanism: result?.consent_analysis?.interface_detected ?? "unavailable", verification: result?.consent_verification?.status ?? "unavailable" };
  }).filter((item) => {
    const query = search.trim().toLowerCase();
    return (!query || item.website.includes(query)) && (!mechanismFilter || item.mechanism === mechanismFilter) && (!verificationFilter || item.verification === verificationFilter);
  }), [details, latestByWebsite, mechanismFilter, search, verificationFilter]);

  const selectedScan = scans.find((scan) => scan.id === selectedId);
  const consent = detail?.result_data?.consent_analysis;
  const verification = detail?.result_data?.consent_verification;
  const detectedCount = latestByWebsite.filter((scan) => details.get(scan.id)?.result_data?.consent_analysis?.interface_detected === "detected").length;
  const verifiedCount = latestByWebsite.filter((scan) => details.get(scan.id)?.result_data?.consent_verification?.status === "completed").length;
  const reset = () => { setSearch(""); setMechanismFilter(""); setVerificationFilter(""); };

  return <main className="consent-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="consent-intro"><p className="consent-eyebrow">Consent intelligence / Observations</p><h2 className="consent-title">Consent management.</h2><p className="consent-description">Review consent interfaces and isolated interaction observations recorded in saved website assessments. This is scan history, not continuous monitoring or a determination of valid consent.</p></header>
    {error && <div className="consent-error" role="alert"><span>{error}</span><button type="button" onClick={() => { void loadScans(); if (selectedId) void loadDetail(selectedId); }}>Retry</button></div>}
    {loadingList ? <p className="consent-state" role="status">Loading saved consent observations…</p> : scans.length === 0 ? <section className="consent-empty"><h3>No completed saved assessments</h3><p>Consent observations will appear after completed scans with stored result details.</p></section> : <>
      <section className="consent-summary" aria-label="Latest consent observations summary"><div><span>Websites assessed</span><strong>{latestByWebsite.length}</strong></div><div><span>Mechanism detected</span><strong>{detectedCount}</strong></div><div><span>Verification completed</span><strong>{verifiedCount}</strong></div></section>
      <section className="consent-overview" aria-labelledby="consent-websites-heading"><div className="consent-section-head"><div><p className="consent-eyebrow">Latest completed assessment per host</p><h3 id="consent-websites-heading">Website consent overview</h3></div><span>{summaries.length} websites shown</span></div>
        <div className="consent-filters"><label><span>Search website</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hostname" /></label><label><span>Mechanism</span><select value={mechanismFilter} onChange={(event) => setMechanismFilter(event.target.value)}><option value="">All statuses</option><option value="detected">Detected</option><option value="not_detected">Not detected</option><option value="uncertain">Uncertain</option><option value="unavailable">Unavailable</option></select></label><label><span>Verification</span><select value={verificationFilter} onChange={(event) => setVerificationFilter(event.target.value)}><option value="">All verification statuses</option><option value="completed">Completed</option><option value="partial">Partial</option><option value="unavailable">Unavailable</option></select></label><button type="button" onClick={reset}>Reset filters</button></div>
        {summaries.length === 0 ? <p className="consent-state">No websites match these filters.</p> : <div className="consent-table-wrap"><table className="consent-table"><thead><tr><th>Website</th><th>Latest assessment</th><th>Mechanism</th><th>Accept / reject</th><th>Preferences</th><th>Verification</th><th>Result</th></tr></thead><tbody>{summaries.map(({ scan, website, mechanism, verification: status }) => { const analysis = details.get(scan.id)?.result_data?.consent_analysis; return <tr key={website} className={scan.id === selectedId ? "is-selected" : ""}><td><button className="consent-select-row" type="button" onClick={() => setSelectedId(scan.id)}>{website}</button></td><td>{displayDate(scan)}</td><td><span data-state={mechanism}>{label(mechanism)}</span>{analysis?.interface_type && <small>{analysis.interface_type}</small>}</td><td>{analysis?.accept_option === true ? "Accept detected" : analysis?.accept_option === false ? "Not detected" : "Unavailable"} / {analysis?.reject_option === true ? "Reject detected" : analysis?.reject_option === false ? "Not detected" : "Unavailable"}</td><td>{analysis?.preferences_option === true ? "Detected" : analysis?.preferences_option === false ? "Not detected" : "Unavailable"}</td><td>{label(status)}</td><td><Link to={`/scan/results/${scan.id}`}>Open scan</Link></td></tr>; })}</tbody></table></div>}
      </section>
      {loadingDetail ? <p className="consent-state" role="status">Loading selected assessment…</p> : selectedScan && <section className="consent-detail" aria-labelledby="consent-detail-heading"><div className="consent-detail-head"><div><p className="consent-eyebrow">Saved scan evidence</p><h3 id="consent-detail-heading">{host(selectedScan.website_url)}</h3><span>{displayDate(selectedScan)} · Scan ID {selectedScan.id}</span></div><Link to={`/scan/results/${selectedScan.id}`}>Open full scan results</Link></div>
        {!consent ? <p className="consent-state">Consent mechanism analysis is unavailable in this saved result.</p> : <div className="consent-detail-grid"><section className="consent-evidence"><h4>Visible mechanism and controls</h4><p><strong>Interface detection:</strong> {label(consent.interface_detected)}{consent.interface_type ? ` · ${consent.interface_type}` : ""}</p><dl><div><dt>Accept option</dt><dd>{consent.accept_option === null ? "Unavailable" : consent.accept_option ? "Detected" : "Not detected"}</dd></div><div><dt>Reject option</dt><dd>{consent.reject_option === null ? "Unavailable" : consent.reject_option ? "Detected" : "Not detected"}</dd></div><div><dt>Preferences</dt><dd>{consent.preferences_option === null ? "Unavailable" : consent.preferences_option ? "Detected" : "Not detected"}</dd></div><div><dt>Settings link</dt><dd>{consent.settings_link === null ? "Unavailable" : consent.settings_link ? "Detected" : "Not detected"}</dd></div></dl>
          {consent.detected_controls.length > 0 && <div className="consent-subsection"><h5>Detected controls</h5>{consent.detected_controls.map((control, index) => <article key={`${control.kind}-${index}`}><strong>{label(control.kind)} · {control.label || "Label unavailable"}</strong><small>Role: {control.role ?? "Unavailable"} · Link: {control.href ?? "Unavailable"}</small>{control.evidence.map((evidence, evidenceIndex) => <p key={evidenceIndex}>{evidence}</p>)}</article>)}</div>}
          {consent.evidence.length > 0 && <div className="consent-subsection"><h5>Scanner evidence</h5>{consent.evidence.map((item, index) => <blockquote key={index}>{item}</blockquote>)}</div>}
          {consent.limitations.length > 0 && <div className="consent-subsection"><h5>Detection limitations</h5><ul>{consent.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        </section>
        <section className="consent-evidence"><h4>Interaction verification</h4>{!verification ? <p>Verification unavailable for this saved result.</p> : <><p><strong>Run status:</strong> {verification.status}. Experiments use isolated browser contexts and are limited to observable changes.</p><div className="consent-experiments">{(["baseline", "accepted", "rejected"] as const).map((name) => { const experiment = verification.experiments[name]; return <article key={name}><h5>{name}</h5><p>{experiment.status} · {label(experiment.choice_result)}</p>{experiment.control_label && <p>Control observed: {experiment.control_label}</p>}<p>{experiment.cookies.length} cookie keys · {experiment.third_party_domains.length} external domains</p>{experiment.limitation && <small>{experiment.limitation}</small>}</article>; })}</div>{verification.findings.length > 0 && <div className="consent-subsection"><h5>Observed behavior findings</h5>{verification.findings.map((finding, index) => <article key={`${finding.behavior}-${index}`}><strong>{label(finding.behavior)}{finding.choice ? ` · ${label(finding.choice)}` : ""}</strong>{finding.evidence.map((evidence, evidenceIndex) => <p key={evidenceIndex}>{evidence}</p>)}</article>)}</div>}{verification.limitations.length > 0 && <div className="consent-subsection"><h5>Verification limitations</h5><ul>{verification.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}</>}</section></div>}
        <p className="consent-caveat">A detected interface or control does not establish that a choice was stored, respected across all requests, or legally valid. Verification results are limited to the recorded isolated experiments.</p>
      </section>}
    </>}
  </main>;
}
