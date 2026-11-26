import { Activity, AlertTriangle, Cookie, Globe } from "lucide-react";
import { Link } from "react-router-dom";
import StatCard from "../components/dashboard/StatCard";
import { readScanHistory } from "../services/scanResultStorage";

export default function Dashboard() {
  const history = readScanHistory();
  const latest = history[0];
  const scans = history.map((entry) => entry.response);
  const findings = scans.flatMap((scan) => scan.compliance_assessment?.findings ?? []);
  const recommendations = scans.flatMap((scan) => scan.compliance_assessment?.recommendations ?? []);
  const risks = Object.fromEntries(["critical", "high", "medium", "low"].map((risk) => [risk, findings.filter((item) => item.risk_level === risk && ["potential_issue", "non_compliant"].includes(item.status)).length]));
  const regulations = ["GDPR", "CCPA/CPRA", "DPDP Act 2023"];
  const latestCompliance = latest?.response.compliance_assessment;
  const trackerEstimate = scans.reduce((total, scan) => total + scan.cookies.filter((cookie) => ["Analytics", "Advertising / Marketing"].includes(cookie.classification?.category ?? "")).length, 0);

  if (history.length === 0) return <div className="p-6 lg:p-8 space-y-6">
    <div><h2 className="text-xl font-semibold text-white">Privacy Assessment Dashboard</h2><p className="mt-1 text-sm text-slate-400">Statistics appear after a real scan completes. No demo data is shown.</p></div>
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center"><p className="text-slate-300">No completed scans in this browser session.</p><Link to="/scan" className="mt-4 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-500">Run your first scan</Link></div>
  </div>;

  return <div className="space-y-7 p-6 lg:p-8">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold text-white">Privacy Assessment Dashboard</h2><p className="mt-1 text-sm text-slate-400">Based on {history.length} scan{history.length === 1 ? "" : "s"} saved in this session. Historical comparisons use these records only.</p></div><Link to="/scan" className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-500">New scan</Link></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard title="Completed scans" value={String(history.length)} description="This browser session" icon={Globe} color="text-emerald-400" />
      <StatCard title="Cookies observed" value={String(scans.reduce((sum, scan) => sum + scan.cookie_count, 0))} description="Across saved scans" icon={Cookie} color="text-blue-400" />
      <StatCard title="Potential tracker cookies" value={String(trackerEstimate)} description="Rule-based name estimates" icon={Activity} color="text-purple-400" />
      <StatCard title="Potential findings" value={String(findings.filter((item) => item.status === "potential_issue" || item.status === "non_compliant").length)} description="Inconclusive findings excluded" icon={AlertTriangle} color="text-amber-400" />
    </div>
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <h3 className="font-semibold text-white">Latest scan</h3><p className="mt-2 text-sm text-slate-300">{latest?.response.title || "Untitled"} · {latest?.response.website}</p><p className="mt-1 text-xs text-slate-500">Completed {new Date(latest!.completed_at).toLocaleString()}</p>
      <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-400"><span>{latest?.response.network_request_count} requests</span><span>{latest?.response.third_party_domain_count} external domains</span><span>{latest?.response.privacy_policy_analysis?.extraction.status ?? "Policy analysis unavailable"}</span></div>
      <Link to="/scan/results" className="mt-4 inline-block text-sm text-blue-400 hover:text-blue-300">Open latest scan results →</Link>
    </section>
    <section className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5"><h3 className="font-semibold text-white">Latest framework summaries</h3><div className="mt-4 space-y-3">{regulations.map((name) => { const summary = latestCompliance?.framework_summaries[name]; const score = latestCompliance?.scores[name]?.score; return <div key={name} className="rounded-lg border border-slate-800 bg-slate-950 p-3"><div className="flex justify-between"><span className="text-sm text-slate-200">{name}</span><span className="text-sm text-slate-300">{score === undefined || score === null ? "Score unavailable" : `${score}% indicator`}</span></div><p className="mt-1 text-xs text-slate-500">{summary ? `${summary.potential_issue} potential · ${summary.inconclusive} inconclusive` : "Assessment unavailable"}</p></div>; })}</div></div>
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5"><h3 className="font-semibold text-white">Risk distribution</h3><div className="mt-4 space-y-3">{Object.entries(risks).map(([risk, count]) => <div key={risk}><div className="mb-1 flex justify-between text-xs text-slate-400"><span className="capitalize">{risk}</span><span>{count}</span></div><div className="h-2 overflow-hidden rounded bg-slate-800"><div className="h-full rounded bg-amber-500" style={{ width: `${findings.length ? count / findings.length * 100 : 0}%` }} /></div></div>)}</div><p className="mt-3 text-xs text-slate-500">Only potential/non-compliant findings counted. Inconclusive items are excluded.</p></div>
    </section>
    <section className="grid gap-5 lg:grid-cols-3">
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5"><h3 className="font-semibold text-white">Consent verification</h3><p className="mt-3 text-sm text-slate-300">Latest run: {latest?.response.consent_verification?.status ?? "Unavailable"}</p><p className="mt-1 text-xs text-slate-500">Three isolated experiments; request domains do not prove tracking.</p></div>
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5"><h3 className="font-semibold text-white">Policy analysis</h3><p className="mt-3 text-sm text-slate-300">Latest extraction: {latest?.response.privacy_policy_analysis?.extraction.status ?? "Unavailable"}</p><p className="mt-1 text-xs text-slate-500">Topics identified: {latest?.response.privacy_policy_analysis?.summary.identified ?? "Unavailable"}</p></div>
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5"><h3 className="font-semibold text-white">Recommendations</h3><p className="mt-3 text-sm text-slate-300">{latestCompliance?.recommendations.length ?? "Unavailable"} from latest scan</p><p className="mt-1 text-xs text-slate-500">{recommendations.length} across saved scans</p></div>
    </section>
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5"><h3 className="font-semibold text-white">Recent scan activity</h3><ul className="mt-3 divide-y divide-slate-800">{history.slice(0, 10).map((entry, index) => <li key={`${entry.completed_at}-${index}`} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="break-all text-slate-300">{entry.response.website}</span><span className="text-xs text-slate-500">{new Date(entry.completed_at).toLocaleString()} · {entry.response.cookie_count} cookies · {entry.response.third_party_domain_count} domains</span></li>)}</ul></section>
    <p className="text-xs text-slate-500">Indicators summarize automated observations; they are not legal conclusions. Data is held in sessionStorage only.</p>
  </div>;
}
