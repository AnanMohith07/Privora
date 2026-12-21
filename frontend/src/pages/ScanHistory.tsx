import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError } from "../services/apiClient";
import { deleteScan, getScans, type ScanRecord } from "../services/scanApi";
import "../styles/scan-history.css";

type DateFilter = "all" | "7" | "30" | "90";
const PAGE_SIZE = 10;

function hostnameFromUrl(value: string) {
  try {
    return new URL(value).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return value.trim().toLowerCase().replace(/\/+$/, "");
  }
}

function displayLabel(value: string) {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function scanDate(scan: ScanRecord) {
  const value = scan.completed_at ?? scan.created_at;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function statusTone(status: string) {
  if (status === "completed") return "success";
  if (status === "failed") return "risk";
  return "warning";
}

function riskTone(riskLevel: string) {
  const risk = riskLevel.toLowerCase();
  if (risk === "critical" || risk === "high") return "risk";
  if (risk === "medium") return "warning";
  if (risk === "low" || risk === "none identified") return "success";
  return "neutral";
}

function ScanStatus({ status }: { status: string }) {
  return <span className="history-status" data-tone={statusTone(status)}>{displayLabel(status)}</span>;
}

function ScanRisk({ riskLevel }: { riskLevel: string }) {
  const label = riskLevel.trim() && riskLevel.toLowerCase() !== "n/a" ? displayLabel(riskLevel) : "Unavailable";
  return <span className="history-risk" data-tone={riskTone(riskLevel)}>{label}</span>;
}

function ScanActions({ scan, onDelete }: { scan: ScanRecord; onDelete: (scan: ScanRecord) => void }) {
  return (
    <div className="history-actions">
      <Link to={`/scan/results/${scan.id}`} aria-label={`View scan results for ${scan.website_url}`}>View results <ArrowUpRight size={13} aria-hidden="true" /></Link>
      <button type="button" onClick={() => onDelete(scan)} aria-label={`Delete scan for ${scan.website_url}`}>Delete</button>
    </div>
  );
}

export default function ScanHistory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialHostname = searchParams.get("website") ?? "";
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [hostnameFilter, setHostnameFilter] = useState(initialHostname);
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadScans = useCallback(async () => {
    setLoading(true);
    try {
      setScans(await getScans());
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load scan history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadScans();
  }, [loadScans]);

  const statuses = useMemo(() => [...new Set(scans.map((scan) => scan.status))].sort(), [scans]);
  const completedCount = scans.filter((scan) => scan.status === "completed").length;
  const failedCount = scans.filter((scan) => scan.status === "failed").length;
  const filtered = useMemo(() => {
    const search = hostnameFilter.trim().toLowerCase();
    const cutoff = dateFilter === "all" ? null : Date.now() - Number(dateFilter) * 24 * 60 * 60 * 1000;
    return scans
      .filter((scan) => !search || hostnameFromUrl(scan.website_url).includes(search))
      .filter((scan) => !statusFilter || scan.status === statusFilter)
      .filter((scan) => {
        if (cutoff === null) return true;
        const timestamp = Date.parse(scan.created_at);
        return Number.isFinite(timestamp) && timestamp >= cutoff;
      })
      .sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at));
  }, [dateFilter, hostnameFilter, scans, statusFilter]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visibleScans = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [dateFilter, hostnameFilter, statusFilter]);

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

  function resetFilters() {
    setHostnameFilter("");
    setStatusFilter("");
    setDateFilter("all");
    setPage(1);
    setSearchParams({}, { replace: true });
  }

  return (
    <div className="history-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
      <section className="history-intro grid gap-6 border-b pb-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="max-w-3xl">
          <p className="history-eyebrow">Assessments / History</p>
          <h2 className="history-intro__title mt-3">Scan history.</h2>
          <p className="history-intro__description mt-3 max-w-2xl">A record of website scans, their outcomes and the saved results available for review.</p>
        </div>
        <Link to="/scan" className="history-primary-action justify-self-start sm:mb-1">New scan <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </section>

      <section className="history-summary mt-7" aria-label="Scan record summary">
        <div><span>Total records</span><strong>{scans.length}</strong></div>
        <div><span>Completed</span><strong data-tone="success">{completedCount}</strong></div>
        <div><span>Failed</span><strong data-tone={failedCount ? "risk" : "neutral"}>{failedCount}</strong></div>
      </section>

      {error && <div className="history-error mt-6 flex flex-wrap items-center justify-between gap-3" role="alert"><span>{error}</span><button type="button" onClick={() => void loadScans()} className="history-retry">Retry</button></div>}

      <section className="history-archive mt-9" aria-labelledby="archive-heading">
        <div className="history-archive__heading flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="history-eyebrow">Assessment archive</p>
            <h3 id="archive-heading" className="history-section-title mt-1">Saved scans</h3>
          </div>
          <p className="history-result-count">{filtered.length} {filtered.length === 1 ? "record" : "records"} shown</p>
        </div>

        <div className="history-filters mt-5">
          <label className="history-filter history-filter--search">
            <span>Website hostname</span>
            <input type="search" value={hostnameFilter} onChange={(event) => setHostnameFilter(event.target.value)} placeholder="Search hostname" />
          </label>
          <label className="history-filter">
            <span>Status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              {statuses.map((status) => <option key={status} value={status}>{displayLabel(status)}</option>)}
            </select>
          </label>
          <label className="history-filter">
            <span>Scan date</span>
            <select value={dateFilter} onChange={(event) => setDateFilter(event.target.value as DateFilter)}>
              <option value="all">Any date</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
          </label>
          <button type="button" onClick={resetFilters} className="history-reset"><RotateCcw size={14} aria-hidden="true" /> Reset filters</button>
        </div>

        {loading ? (
          <p className="history-state mt-6" role="status">Loading scan records…</p>
        ) : error && scans.length === 0 ? null : filtered.length === 0 ? (
          <div className="history-empty mt-6">
            <h4>{scans.length ? "No scans match these filters" : "No saved scans yet"}</h4>
            <p>{scans.length ? "Adjust or reset the filters to see other records." : "Completed and failed scan attempts will appear here."}</p>
            {scans.length === 0 ? <Link to="/scan" className="history-text-link mt-3">Start a scan <ArrowUpRight size={14} aria-hidden="true" /></Link> : <button type="button" className="history-text-link mt-3" onClick={resetFilters}>Reset filters <RotateCcw size={13} aria-hidden="true" /></button>}
          </div>
        ) : (
          <>
            <div className="history-table-wrap mt-5 hidden lg:block">
              <table className="history-table w-full text-left">
                <thead><tr><th scope="col">Website</th><th scope="col">Scan date</th><th scope="col">Status</th><th scope="col">Compliance score</th><th scope="col">Risk</th><th scope="col">Actions</th></tr></thead>
                <tbody>
                  {visibleScans.map((scan) => (
                    <tr key={scan.id}>
                      <td className="history-table__website"><strong>{hostnameFromUrl(scan.website_url)}</strong><span>{scan.website_url}</span></td>
                      <td className="history-table__date">{scanDate(scan)}</td>
                      <td><ScanStatus status={scan.status} /></td>
                      <td className="history-table__score">{scan.compliance_score === null ? "N/A" : `${scan.compliance_score}%`}</td>
                      <td><ScanRisk riskLevel={scan.risk_level} /></td>
                      <td><ScanActions scan={scan} onDelete={(record) => void remove(record)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="history-mobile-list mt-5 lg:hidden">
              {visibleScans.map((scan) => (
                <li className="history-mobile-entry" key={scan.id}>
                  <div className="history-mobile-entry__top">
                    <div className="min-w-0"><h4>{hostnameFromUrl(scan.website_url)}</h4><p>{scan.website_url}</p></div>
                    <ScanStatus status={scan.status} />
                  </div>
                  <dl className="history-mobile-entry__details">
                    <div><dt>Scan date</dt><dd>{scanDate(scan)}</dd></div>
                    <div><dt>Compliance score</dt><dd>{scan.compliance_score === null ? "N/A" : `${scan.compliance_score}%`}</dd></div>
                    <div><dt>Risk</dt><dd><ScanRisk riskLevel={scan.risk_level} /></dd></div>
                  </dl>
                  <ScanActions scan={scan} onDelete={(record) => void remove(record)} />
                </li>
              ))}
            </ul>
            {pageCount > 1 && <nav className="history-pagination" aria-label="Scan history pages">
              <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
              <div>
                <button type="button" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
                <span>Page {page} of {pageCount}</span>
                <button type="button" disabled={page === pageCount} onClick={() => setPage((current) => current + 1)}>Next</button>
              </div>
            </nav>}
          </>
        )}
      </section>
    </div>
  );
}
