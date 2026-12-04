import { Link, useLocation, useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";

import ComplianceSection from "../components/results/ComplianceSection";
import ConsentSection from "../components/results/ConsentSection";
import CookieSection from "../components/results/CookieSection";
import PrivacyPolicySection from "../components/results/PrivacyPolicySection";
import ScanOverview from "../components/results/ScanOverview";
import ThirdPartySection from "../components/results/ThirdPartySection";
import { openScanPdfReport } from "../services/pdfReport";
import { getScan, type ScanDetail } from "../services/scanApi";
import {
  isScanResponse,
  readScanHistory,
  readStoredScanResponse,
} from "../services/scanResultStorage";

export default function ScanResults() {
  const [activeSection, setActiveSection] = useState("overview");
  const location = useLocation();
  const { scanId } = useParams();
  const [savedScan, setSavedScan] = useState<ScanDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(scanId));
  const [error, setError] = useState("");
  useEffect(() => {
    if (!scanId) return;
    let active = true;
    void getScan(scanId).then((scan) => { if (active) { setSavedScan(scan); setError(""); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load saved scan."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [scanId]);
  const matchingSavedScan = savedScan?.id === scanId ? savedScan : null;
  const result = matchingSavedScan?.result_data ?? (isScanResponse(location.state)
    ? location.state
    : readStoredScanResponse());
  const historyEntry = result
    ? readScanHistory().find((entry) => entry.response.website === result.website)
    : undefined;

  const assessment = result?.compliance_assessment;
  const findings = assessment?.findings;
  const findingList = useMemo(() => findings ?? [], [findings]);
  const counts = useMemo(() => ({
    critical: findingList.filter((item) => item.risk_level === "critical").length,
    high: findingList.filter((item) => item.risk_level === "high").length,
    medium: findingList.filter((item) => item.risk_level === "medium").length,
    low: findingList.filter((item) => item.risk_level === "low").length,
  }), [findingList]);
  const score = assessment?.scores?.overall?.score;
  const riskLevel = assessment?.scoring_assessment?.overall?.risk_level ?? "Insufficient data";
  const recommendations = assessment?.recommendations ?? [];
  const sections = [
    { id: "overview", label: "Overview" },
    { id: "cookies", label: "Cookie Details", count: result?.cookies.length ?? 0 },
    { id: "trackers", label: "Tracker Analysis", count: result?.third_party_domains.length ?? 0 },
    { id: "consent", label: "Consent Mechanism Observations" },
    { id: "policy", label: "Privacy Policy Analysis" },
    { id: "compliance", label: "Compliance Assessment", count: findingList.length },
    { id: "recommendations", label: "Recommendations", count: recommendations.length },
  ];

  if (scanId && (loading || !matchingSavedScan) && !error) return <div role="status" className="p-8 text-sm text-slate-400">Loading saved scan…</div>;
  if (error) return <div className="space-y-4 p-6 lg:p-8"><p role="alert" className="text-sm text-red-300">{error}</p><Link to="/history" className="text-sm text-blue-400">Back to Scan History</Link></div>;
  if (!result) {
    return (
      <div className="p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
        <div>
          <h2 className="text-2xl font-semibold text-white">
            Scan Results Unavailable
          </h2>
          <p className="text-slate-400 mt-2">
            {matchingSavedScan?.status === "failed" ? "This scan failed and has no saved result data." : "No saved scan result data is available."}
          </p>
        </div>
        <Link
          to={scanId ? "/history" : "/scan"}
          className="inline-flex items-center rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700"
        >
          Go to New Scan
        </Link>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <Link
        to={scanId ? "/history" : "/scan"}
        className="inline-block mt-4 text-sm text-blue-400 hover:text-blue-300"
      >
        ← Back to New Scan
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
       <div>
        <h2 className="text-2xl font-semibold text-white">
          Browser Scan Observations
        </h2>
        <p className="text-slate-400 mt-2">
          These are browser observations, not a regulatory compliance assessment.
        </p>
       </div>
       <button type="button" onClick={() => openScanPdfReport(result, matchingSavedScan ? { completed_at: matchingSavedScan.completed_at ?? matchingSavedScan.created_at, response: result } : historyEntry)} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800">Print / Save PDF report</button>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-5"><p className="text-sm text-slate-400">Overall score</p><p className="mt-2 text-3xl font-semibold text-white">{score == null ? "N/A" : `${score}%`}</p></div>
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-5"><p className="text-sm text-slate-400">Risk level</p><p className="mt-2 break-words text-2xl font-semibold leading-tight text-white">{riskLevel}</p></div>
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-5"><p className="text-sm text-slate-400">Total findings</p><p className="mt-2 text-3xl font-semibold text-white">{findingList.length}</p></div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5"><h3 className="text-base font-semibold text-white">Severity Breakdown</h3><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{Object.entries(counts).map(([severity, count]) => { const color = { critical: "text-red-300", high: "text-orange-300", medium: "text-amber-300", low: "text-blue-300" }[severity]; return <div key={severity} className="rounded-lg border border-slate-800 bg-slate-950 p-4"><p className={`text-sm font-medium capitalize ${color}`}>{severity}</p><p className="mt-1 text-2xl font-semibold text-white">{count}</p></div>; })}</div></div>     <div className="rounded-xl border border-slate-800 bg-slate-900 p-4"><p className="text-sm font-medium text-white">Scan summary</p><p className="mt-1 text-sm leading-6 text-slate-300">Observed {result.cookie_count} cookies, {result.third_party_domain_count} external domains and {result.network_request_count} network requests. Assessment contains {findingList.length} findings and {recommendations.length} recommendations. Automated indicators do not establish legal compliance.</p></div>
      <nav aria-label="Scan result categories" className="flex gap-2 overflow-x-auto border-b border-slate-800 pb-3">{sections.map(section => <button key={section.id} type="button" onClick={() => setActiveSection(section.id)} aria-current={activeSection === section.id ? "page" : undefined} className={`shrink-0 rounded-lg px-3 py-2 text-sm ${activeSection === section.id ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-slate-800"}`}>{section.label}{section.count !== undefined && <span className="ml-2 rounded-full bg-slate-950/50 px-2 py-0.5 text-xs">{section.count}</span>}</button>)}</nav>
      <section key={activeSection} className="space-y-6">
       {activeSection === "overview" && <ScanOverview scan={result} />}
       {activeSection === "cookies" && <CookieSection scan={result} />}
       {activeSection === "trackers" && <ThirdPartySection scan={result} />}
       {activeSection === "consent" && <ConsentSection scan={result} />}
       {activeSection === "policy" && <PrivacyPolicySection scan={result} />}
       {activeSection === "compliance" && <ComplianceSection scan={result} />}
       {activeSection === "recommendations" && <div className="space-y-3">{recommendations.length ? recommendations.map(item => <article key={item.id} className="rounded-xl border border-slate-800 bg-slate-900 p-5"><div className="flex flex-wrap justify-between gap-2"><h3 className="text-lg font-semibold text-white">{item.title}</h3><span className="text-sm text-amber-300">{item.priority} priority · {item.risk_level} risk</span></div><p className="mt-2 text-slate-300">{item.description}</p><p className="mt-3 text-sm text-white">Action: {item.corrective_action}</p><details className="mt-3 text-sm text-slate-400"><summary className="cursor-pointer">Implementation details</summary><p className="mt-2">{item.implementation_guidance}</p><p className="mt-1">{item.framework} · {item.provisions.join(", ")} · Related findings: {item.related_finding_ids.join(", ")}</p><p className="mt-1">{item.source}</p></details></article>) : <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 text-slate-400">No recommendations were generated for this scan.</div>}</div>}
      </section>
      <p className="text-xs text-slate-500">
        This scan reports observed browser behavior only. It does not determine
        whether the website complies with GDPR, CCPA/CPRA, or DPDP.
      </p>
    </div>
  );
}

