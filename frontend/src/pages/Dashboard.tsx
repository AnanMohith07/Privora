import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, Gauge, Globe, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import StatCard from "../components/dashboard/StatCard";
import { getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanRecord } from "../services/scanApi";

export default function Dashboard() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadScans = useCallback(async () => {
    try {
      const records = await getScans();
      setScans(records);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load dashboard scan data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void getScans().then((records) => { if (active) { setScans(records); setError(""); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load dashboard scan data."); })
      .finally(() => { if (active) setLoading(false); });
    window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans);
    return () => { active = false; window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans); };
  }, [loadScans]);

  const stats = useMemo(() => {
    const successful = scans.filter((scan) => scan.status === "completed");
    const failed = scans.filter((scan) => scan.status === "failed");
    const scored = successful.filter((scan) => scan.compliance_score !== null);
    const average = scored.length
      ? scored.reduce((sum, scan) => sum + (scan.compliance_score ?? 0), 0) / scored.length
      : null;
    const highRiskSites = new Set(
      successful
        .filter((scan) => ["critical", "high"].includes(scan.risk_level.toLowerCase()))
        .map((scan) => scan.website_url),
    );
    return { successful: successful.length, failed: failed.length, average, highRisk: highRiskSites.size };
  }, [scans]);

  const recentScans = scans.slice(0, 10);

  return <div className="space-y-7 p-6 lg:p-8">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold text-white">Privacy Assessment Dashboard</h2><p className="mt-1 text-sm text-slate-400">Statistics use scan records saved to your account.</p></div><Link to="/scan" className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-500">New scan</Link></div>

    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-300"><span>{error}</span><button type="button" onClick={() => void loadScans()} className="rounded border border-red-800 px-3 py-1.5 hover:bg-red-900/40">Retry</button></div>}

    {loading ? <p role="status" className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">Loading your scan statistics…</p> : error && scans.length === 0 ? <p className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">Dashboard data is unavailable until the scan records load.</p> : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="Total scans" value={String(scans.length)} description="Saved to your account" icon={Globe} color="text-blue-400" />
        <StatCard title="Successful scans" value={String(stats.successful)} description="Completed successfully" icon={CheckCircle2} color="text-emerald-400" />
        <StatCard title="Failed scans" value={String(stats.failed)} description="Scan attempts that failed" icon={XCircle} color="text-red-400" />
        <StatCard title="Average compliance score" value={stats.average === null ? "N/A" : `${stats.average.toFixed(1)}%`} description="Completed scans with a score" icon={Gauge} color="text-purple-400" />
        <StatCard title="High-risk websites" value={String(stats.highRisk)} description="Unique sites rated high or critical" icon={AlertTriangle} color="text-amber-400" />
      </div>

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-white">Recent Scans</h3><p className="mt-1 text-xs text-slate-500">Latest saved scan records</p></div><Link to="/history" className="text-sm text-blue-400 hover:text-blue-300">View all</Link></div>
        {recentScans.length === 0 ? <div className="py-10 text-center"><Clock3 className="mx-auto text-slate-600" size={28} /><p className="mt-3 text-sm text-slate-300">No scans saved yet.</p><Link to="/scan" className="mt-4 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-500">Run your first scan</Link></div> : <div className="mt-4 divide-y divide-slate-800">{recentScans.map((scan) => <div key={scan.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="break-all text-sm text-slate-200">{scan.website_url}</p><p className="mt-1 text-xs text-slate-500">{new Date(scan.completed_at ?? scan.created_at).toLocaleString()}</p></div><div className="flex flex-wrap items-center gap-4 text-sm"><span className={`rounded-full px-2.5 py-1 text-xs ${scan.status === "completed" ? "bg-emerald-950 text-emerald-300" : scan.status === "failed" ? "bg-red-950 text-red-300" : "bg-amber-950 text-amber-300"}`}>{scan.status}</span><span className="text-slate-300">Score: {scan.compliance_score === null ? "N/A" : `${scan.compliance_score}%`}</span><span className="capitalize text-slate-400">Risk: {scan.risk_level}</span><Link to={`/scan/results/${scan.id}`} className="text-blue-400 hover:text-blue-300">Details</Link></div></div>)}</div>}
      </section>
      <p className="text-xs text-slate-500">Scores and risk levels summarize automated indicators. They are not legal conclusions.</p>
    </>}
  </div>;
}
