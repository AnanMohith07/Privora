import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, ExternalLink, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanRecord } from "../services/scanApi";
import "../styles/website-overview.css";

type StatusFilter = "all" | "completed" | "failed";

interface WebsiteEntry {
  hostname: string;
  representativeUrl: string;
  records: ScanRecord[];
  latestScan: ScanRecord;
  latestCompletedResult: ScanRecord | null;
  latestScoredScan: ScanRecord | null;
  completedCount: number;
}

function normalizeHostname(websiteUrl: string) {
  try {
    return new URL(websiteUrl).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return websiteUrl.trim().toLowerCase().replace(/\/+$/, "");
  }
}

function scanTimestamp(scan: ScanRecord) {
  const timestamp = Date.parse(scan.created_at);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function formatDate(scan: ScanRecord | null) {
  if (!scan) return "Unavailable";
  const date = new Date(scan.completed_at ?? scan.created_at);
  return Number.isNaN(date.getTime())
    ? "Unavailable"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function displayLabel(value: string) {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function riskTone(riskLevel: string) {
  const risk = riskLevel.toLowerCase();
  if (risk === "critical" || risk === "high") return "risk";
  if (risk === "medium") return "warning";
  if (risk === "low" || risk === "none identified") return "success";
  return "neutral";
}

function groupWebsites(scans: ScanRecord[]): WebsiteEntry[] {
  const groups = new Map<string, ScanRecord[]>();
  for (const scan of scans) {
    const hostname = normalizeHostname(scan.website_url);
    if (!hostname) continue;
    const records = groups.get(hostname) ?? [];
    records.push(scan);
    groups.set(hostname, records);
  }

  return [...groups.entries()].map(([hostname, records]) => {
    const ordered = [...records].sort((left, right) => scanTimestamp(right) - scanTimestamp(left));
    const completed = ordered.filter((scan) => scan.status === "completed");
    return {
      hostname,
      representativeUrl: ordered[0].website_url,
      records: ordered,
      latestScan: ordered[0],
      latestCompletedResult: completed.find((scan) => scan.has_result) ?? null,
      latestScoredScan: completed.find((scan) => scan.compliance_score !== null) ?? null,
      completedCount: completed.length,
    };
  }).sort((left, right) => scanTimestamp(right.latestScan) - scanTimestamp(left.latestScan));
}

function ScanStatus({ status }: { status: string }) {
  const tone = status === "completed" ? "success" : status === "failed" ? "risk" : "warning";
  return <span className="websites-status" data-tone={tone}>{displayLabel(status)}</span>;
}

function WebsiteActions({ website }: { website: WebsiteEntry }) {
  const historyHref = `/history?website=${encodeURIComponent(website.hostname)}`;
  const newScanHref = `/scan?url=${encodeURIComponent(website.representativeUrl)}`;

  return (
    <div className="websites-actions">
      {website.latestCompletedResult ? (
        <Link to={`/scan/results/${website.latestCompletedResult.id}`} aria-label={`View latest results for ${website.hostname}`}>
          Latest results <ExternalLink size={13} aria-hidden="true" />
        </Link>
      ) : (
        <span className="websites-actions__unavailable">No saved results</span>
      )}
      <Link to={historyHref} aria-label={`View scan history for ${website.hostname}`}>Scan history</Link>
      <Link to={newScanHref} aria-label={`Start a new scan for ${website.hostname}`}>Scan again <ArrowUpRight size={13} aria-hidden="true" /></Link>
    </div>
  );
}

function WebsiteCard({ website }: { website: WebsiteEntry }) {
  const latestRisk = website.latestCompletedResult?.risk_level ?? "Unavailable";
  const latestScore = website.latestScoredScan?.compliance_score;

  return (
    <article className="websites-card">
      <div className="websites-card__identity">
        <h3>{website.hostname}</h3>
        <p>{website.representativeUrl}</p>
      </div>
      <dl className="websites-card__details">
        <div><dt>Most recent scan</dt><dd>{formatDate(website.latestScan)}</dd></div>
        <div><dt>Scans</dt><dd>{website.records.length} total · {website.completedCount} completed</dd></div>
        <div><dt>Latest compliance score</dt><dd>{latestScore === null || latestScore === undefined ? "Unavailable" : `${latestScore}%`}</dd></div>
        <div><dt>Latest risk</dt><dd><span className="websites-risk" data-tone={riskTone(latestRisk)}>{displayLabel(latestRisk)}</span></dd></div>
        <div><dt>Latest scan status</dt><dd><ScanStatus status={website.latestScan.status} /></dd></div>
      </dl>
      <WebsiteActions website={website} />
    </article>
  );
}

export default function WebsiteOverview() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadScans = useCallback(async () => {
    try {
      setScans(await getScans());
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load website scan records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void getScans().then((records) => {
      if (active) {
        setScans(records);
        setError("");
      }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Could not load website scan records.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans);
    return () => {
      active = false;
      window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans);
    };
  }, [loadScans]);

  const websites = useMemo(() => groupWebsites(scans), [scans]);
  const filteredWebsites = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return websites.filter((website) => {
      const matchesSearch = website.hostname.includes(normalizedSearch);
      const matchesStatus = statusFilter === "all" || website.latestScan.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [search, statusFilter, websites]);
  const completedScanCount = scans.filter((scan) => scan.status === "completed").length;

  return (
    <div className="websites-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
      <section className="websites-intro grid gap-6 border-b pb-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="max-w-3xl">
          <p className="websites-eyebrow">Website management / Overview</p>
          <h2 className="websites-intro__title mt-3">Your websites.</h2>
          <p className="websites-intro__description mt-3 max-w-2xl">
            Review websites found in your scan history and compare their latest saved assessment records.
          </p>
        </div>
        <Link to="/scan" className="websites-primary-action justify-self-start sm:mb-1">
          Scan a website <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </section>

      {error && (
        <div className="websites-error mt-6 flex flex-wrap items-center justify-between gap-3" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void loadScans()} className="websites-retry">Try again</button>
        </div>
      )}

      <section className="websites-inventory mt-8" aria-labelledby="websites-inventory-heading">
        <div className="websites-inventory__heading flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="websites-eyebrow">Saved scan records</p>
            <h3 id="websites-inventory-heading" className="websites-section-title mt-1">Website inventory</h3>
            <p className="websites-inventory__summary mt-1">
              {websites.length} {websites.length === 1 ? "website" : "websites"} · {completedScanCount} completed assessments
            </p>
          </div>
          <div className="websites-controls">
            <label className="websites-search">
              <span className="sr-only">Search by hostname</span>
              <Search size={16} aria-hidden="true" />
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hostname" />
            </label>
            <label className="websites-filter">
              <span className="sr-only">Filter by latest scan status</span>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}>
                <option value="all">All statuses</option>
                <option value="completed">Latest completed</option>
                <option value="failed">Latest failed</option>
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <p className="websites-state mt-6" role="status">Loading website records…</p>
        ) : websites.length === 0 ? (
          <div className="websites-empty mt-6">
            <h4>No websites in your scan history</h4>
            <p>Websites appear here after you run a scan.</p>
            <Link to="/scan" className="websites-text-link mt-3">Scan a website <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </div>
        ) : filteredWebsites.length === 0 ? (
          <div className="websites-empty mt-6">
            <h4>No websites match these filters</h4>
            <p>Clear the hostname search or choose another latest scan status.</p>
          </div>
        ) : (
          <>
            <div className="websites-table-wrap mt-5 hidden lg:block">
              <table className="websites-table w-full text-left">
                <thead>
                  <tr><th scope="col">Website</th><th scope="col">Most recent</th><th scope="col">Scans</th><th scope="col">Latest score</th><th scope="col">Risk</th><th scope="col">Latest status</th><th scope="col">Actions</th></tr>
                </thead>
                <tbody>
                  {filteredWebsites.map((website) => {
                    const latestScore = website.latestScoredScan?.compliance_score;
                    const latestRisk = website.latestCompletedResult?.risk_level ?? "Unavailable";
                    return (
                      <tr key={website.hostname}>
                        <td className="websites-table__identity"><strong>{website.hostname}</strong><span>{website.representativeUrl}</span></td>
                        <td className="websites-table__metadata">{formatDate(website.latestScan)}</td>
                        <td className="websites-table__metadata">{website.records.length}<span>{website.completedCount} completed</span></td>
                        <td className="websites-table__metadata">{latestScore === null || latestScore === undefined ? "N/A" : `${latestScore}%`}</td>
                        <td><span className="websites-risk" data-tone={riskTone(latestRisk)}>{displayLabel(latestRisk)}</span></td>
                        <td><ScanStatus status={website.latestScan.status} /></td>
                        <td><WebsiteActions website={website} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="websites-card-list mt-5 lg:hidden">
              {filteredWebsites.map((website) => <WebsiteCard key={website.hostname} website={website} />)}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
