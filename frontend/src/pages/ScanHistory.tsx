import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../services/apiClient";
import { deleteScan, getScans, type ScanRecord } from "../services/scanApi";

const pageSize = 10;

export default function ScanHistory() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getScans().then((records) => { if (active) setScans(records); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load scan history."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const filtered = scans.filter((scan) => scan.website_url.toLowerCase().includes(filter.toLowerCase()));
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);

  async function remove(scan: ScanRecord) {
    if (!window.confirm(`Delete scan for ${scan.website_url}? This also deletes its saved result.`)) return;
    try {
      await deleteScan(scan.id);
      setScans((current) => current.filter((item) => item.id !== scan.id));
      setError("");
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 404 ? "Scan no longer exists or is unavailable." : cause instanceof Error ? cause.message : "Could not delete scan.");
    }
  }

  return <div className="space-y-6 p-6 lg:p-8">
    <div><h2 className="text-2xl font-semibold text-white">Scan History</h2><p className="mt-2 text-sm text-slate-400">Saved scans for your account.</p></div>
    <label className="block max-w-md"><span className="mb-2 block text-sm text-slate-300">Filter by website</span><input value={filter} onChange={(event) => { setFilter(event.target.value); setPage(0); }} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-blue-500" placeholder="Search URL" /></label>
    {error && <p role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">{error}</p>}
    {loading ? <p role="status" className="text-sm text-slate-400">Loading scans…</p> : filtered.length === 0 ? <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center"><p className="text-slate-300">{scans.length ? "No scans match this filter." : "No saved scans yet."}</p>{!scans.length && <Link to="/scan" className="mt-4 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm text-white">Start a scan</Link>}</div> : <>
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-slate-800 text-xs uppercase text-slate-500"><tr>{["Website", "Date", "Status", "Compliance score", "Risk level", "Actions"].map((label) => <th key={label} className="px-5 py-4">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-800">{visible.map((scan) => <tr key={scan.id}><td className="max-w-xs truncate px-5 py-4 text-slate-200">{scan.website_url}</td><td className="whitespace-nowrap px-5 py-4 text-slate-400">{new Date(scan.completed_at ?? scan.created_at).toLocaleString()}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs ${scan.status === "completed" ? "bg-emerald-950 text-emerald-300" : scan.status === "failed" ? "bg-red-950 text-red-300" : "bg-amber-950 text-amber-300"}`}>{scan.status}</span></td><td className="px-5 py-4 text-slate-300">{scan.compliance_score === null ? "N/A" : `${scan.compliance_score}%`}</td><td className="px-5 py-4 capitalize text-slate-300">{scan.risk_level}</td><td className="whitespace-nowrap px-5 py-4"><Link to={`/scan/results/${scan.id}`} className="text-blue-400 hover:text-blue-300">Details</Link><button type="button" onClick={() => void remove(scan)} className="ml-4 text-red-400 hover:text-red-300">Delete</button></td></tr>)}</tbody></table></div>
      <div className="flex items-center justify-between text-sm text-slate-400"><span>{filtered.length} scan{filtered.length === 1 ? "" : "s"}</span><div className="flex gap-2"><button disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))} className="rounded border border-slate-700 px-3 py-2 disabled:opacity-40">Previous</button><button disabled={(page + 1) * pageSize >= filtered.length} onClick={() => setPage((current) => current + 1)} className="rounded border border-slate-700 px-3 py-2 disabled:opacity-40">Next</button></div></div>
    </>}
  </div>;
}
