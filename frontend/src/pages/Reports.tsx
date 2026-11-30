import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { openScanPdfReport } from "../services/pdfReport";
import { getScan, getScans, type ScanRecord } from "../services/scanApi";

export default function Reports() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState("");

  useEffect(() => {
    void getScans().then(setScans).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load reports.")).finally(() => setLoading(false));
  }, []);

  async function download(scan: ScanRecord) {
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) { setError("Allow pop-ups to open the printable report."); return; }
    setOpening(scan.id);
    setError("");
    try {
      const detail = await getScan(scan.id);
      if (!detail.result_data) throw new Error("This scan has no saved result to report.");
      openScanPdfReport(detail.result_data, { completed_at: detail.completed_at ?? detail.created_at, response: detail.result_data }, reportWindow);
    } catch (cause) { reportWindow.close(); setError(cause instanceof Error ? cause.message : "Could not open report."); }
    finally { setOpening(""); }
  }

  return <div className="space-y-6 p-6 lg:p-8">
    <div><h2 className="text-2xl font-semibold text-white">Reports</h2><p className="mt-2 text-sm text-slate-400">Printable PDF reports generated from saved scan results.</p></div>
    {error && <p role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">{error}</p>}
    {loading ? <p role="status" className="text-sm text-slate-400">Loading reports…</p> : scans.filter((scan) => scan.has_result).length === 0 ? <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-300">No saved scan results are available for reports.</div> : <div className="space-y-3">{scans.filter((scan) => scan.has_result).map((scan) => <article key={scan.id} className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><h3 className="truncate font-medium text-white">{scan.website_url}</h3><p className="mt-1 text-xs text-slate-400">{new Date(scan.completed_at ?? scan.created_at).toLocaleString()} · Score {scan.compliance_score ?? "N/A"} · Risk {scan.risk_level}</p></div><div className="flex shrink-0 gap-4"><Link to={`/scan/results/${scan.id}`} className="text-sm text-blue-400 hover:text-blue-300">View results</Link><button type="button" disabled={opening === scan.id} onClick={() => void download(scan)} className="text-sm text-blue-400 hover:text-blue-300 disabled:opacity-50">{opening === scan.id ? "Preparing…" : "Print / Save PDF"}</button></div></article>)}</div>}
  </div>;
}
