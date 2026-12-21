import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import "../styles/dashboard.css";
import DashboardMetric from "../components/dashboard/DashboardMetric";
import { getScans, SCAN_RECORDS_CHANGED_EVENT, type ScanRecord } from "../services/scanApi";

function websiteKey(value: string) {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return value.trim().toLowerCase();
  }
}

function displayLabel(value: string) {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function dateLabel(scan: ScanRecord) {
  const date = new Date(scan.completed_at ?? scan.created_at);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function riskTone(riskLevel: string): "neutral" | "warning" | "risk" {
  const risk = riskLevel.toLowerCase();
  if (risk === "critical" || risk === "high") return "risk";
  if (risk === "medium") return "warning";
  return "neutral";
}

function AssessmentStatus({ status }: { status: string }) {
  const tone = status === "completed" ? "success" : status === "failed" ? "risk" : "warning";
  return <span className="dashboard-status" data-tone={tone}>{displayLabel(status)}</span>;
}

function AssessmentListItem({ scan }: { scan: ScanRecord }) {
  return (
    <li className="dashboard-assessment-item">
      <div className="min-w-0 flex-1">
        <p className="dashboard-assessment-item__url break-all">{scan.website_url}</p>
        <p className="dashboard-assessment-item__meta">
          {dateLabel(scan)} <span aria-hidden="true">·</span> {displayLabel(scan.risk_level)} risk
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <AssessmentStatus status={scan.status} />
        <Link className="dashboard-inline-link" to={`/scan/results/${scan.id}`} aria-label={`View scan result for ${scan.website_url}`}>
          View result <ChevronRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </li>
  );
}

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
    void getScans().then((records) => {
      if (active) {
        setScans(records);
        setError("");
      }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Could not load dashboard scan data.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    window.addEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans);
    return () => {
      active = false;
      window.removeEventListener(SCAN_RECORDS_CHANGED_EVENT, loadScans);
    };
  }, [loadScans]);

  const stats = useMemo(() => {
    const completed = scans.filter((scan) => scan.status === "completed");
    const scored = completed.filter((scan) => scan.compliance_score !== null);
    const highRisk = completed.filter((scan) => ["critical", "high"].includes(scan.risk_level.toLowerCase()));
    const average = scored.length
      ? scored.reduce((sum, scan) => sum + (scan.compliance_score ?? 0), 0) / scored.length
      : null;
    const highRiskWebsites = new Set(highRisk.map((scan) => websiteKey(scan.website_url)));
    const websites = new Set(completed.map((scan) => websiteKey(scan.website_url)));

    return {
      completed: completed.length,
      failed: scans.filter((scan) => scan.status === "failed").length,
      average,
      highRiskSites: highRiskWebsites.size,
      websiteCount: websites.size,
      highRiskScans: highRisk.filter((scan, index, all) =>
        all.findIndex((candidate) => websiteKey(candidate.website_url) === websiteKey(scan.website_url)) === index,
      ).slice(0, 4),
    };
  }, [scans]);

  const recentScans = scans.slice(0, 8);

  return (
    <div className="dashboard-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
      <section className="dashboard-intro grid gap-6 border-b pb-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="max-w-3xl">
          <p className="dashboard-eyebrow">Privacy intelligence / Overview</p>
          <h2 className="dashboard-intro__title mt-3">Know where your website stands.</h2>
          <p className="dashboard-intro__description mt-3 max-w-2xl">
            Review saved assessments, risk indicators and the evidence behind your latest privacy scans.
          </p>
        </div>
        <Link to="/scan" className="dashboard-primary-action justify-self-start sm:mb-1">
          Start new scan <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </section>

      {error && (
        <div role="alert" className="dashboard-error mt-6 flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => void loadScans()} className="dashboard-retry">Try again</button>
        </div>
      )}

      {loading ? (
        <p role="status" className="dashboard-loading mt-8">Loading saved assessments…</p>
      ) : error && scans.length === 0 ? (
        <p className="dashboard-unavailable mt-8">Dashboard data is unavailable until your scan records load.</p>
      ) : (
        <>
          <section className="dashboard-overview mt-8" aria-labelledby="privacy-overview-heading">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="dashboard-eyebrow">Account record</p>
                <h3 id="privacy-overview-heading" className="dashboard-section-title mt-1">Privacy overview</h3>
              </div>
              <p className="dashboard-section-note">Metrics use saved scan records</p>
            </div>
            <div className="dashboard-overview__layout">
              <div className="dashboard-featured-metric">
                <p className="dashboard-metric__label">Websites assessed</p>
                <p className="dashboard-featured-metric__value">{stats.websiteCount}</p>
                <p className="dashboard-metric__note">Distinct website hosts with a completed scan</p>
              </div>
              <div className="dashboard-metrics-grid">
                <DashboardMetric label="Scans completed" value={String(stats.completed)} note={`${stats.failed} failed scans`} tone="success" />
                <DashboardMetric label="High-risk websites" value={String(stats.highRiskSites)} note="Unique sites rated high or critical" tone={stats.highRiskSites ? "risk" : "neutral"} />
                <DashboardMetric label="Average score" value={stats.average === null ? "N/A" : `${stats.average.toFixed(1)}%`} note="Completed scans with a score" />
                <DashboardMetric label="Open issues" value="Unavailable" note="Scan history does not include unresolved issue counts" />
              </div>
            </div>
            <p className="dashboard-disclaimer">Scores and risk levels summarize automated indicators. They are not legal conclusions.</p>
          </section>

          <div className="dashboard-lower-layout mt-10">
            <section aria-labelledby="recent-assessments-heading" className="min-w-0">
              <div className="dashboard-section-heading flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="dashboard-eyebrow">Saved activity</p>
                  <h3 id="recent-assessments-heading" className="dashboard-section-title mt-1">Recent assessments</h3>
                </div>
                <Link to="/history" className="dashboard-text-link">View scan history <ArrowUpRight size={14} aria-hidden="true" /></Link>
              </div>
              {recentScans.length === 0 ? (
                <div className="dashboard-empty-state">
                  <p>No saved assessments yet.</p>
                  <p>Run a scan to start building a record of observed website behaviour.</p>
                  <Link to="/scan" className="dashboard-text-link mt-4">Start your first scan <ArrowUpRight size={14} aria-hidden="true" /></Link>
                </div>
              ) : (
                <>
                  <div className="dashboard-table-wrap mt-5 hidden md:block">
                    <table className="dashboard-table w-full text-left">
                      <thead>
                        <tr><th scope="col">Website</th><th scope="col">Assessed</th><th scope="col">Risk</th><th scope="col">Score</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Result</span></th></tr>
                      </thead>
                      <tbody>
                        {recentScans.map((scan) => (
                          <tr key={scan.id}>
                            <td className="dashboard-table__website"><span>{scan.website_url}</span></td>
                            <td className="dashboard-table__metadata">{dateLabel(scan)}</td>
                            <td><span className="dashboard-risk" data-tone={riskTone(scan.risk_level)}>{displayLabel(scan.risk_level)}</span></td>
                            <td className="dashboard-table__metadata">{scan.compliance_score === null ? "N/A" : `${scan.compliance_score}%`}</td>
                            <td><AssessmentStatus status={scan.status} /></td>
                            <td><Link className="dashboard-table__action" to={`/scan/results/${scan.id}`} aria-label={`View scan result for ${scan.website_url}`}>View <ChevronRight size={14} aria-hidden="true" /></Link></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ul className="dashboard-assessment-list mt-4 md:hidden">
                    {recentScans.map((scan) => <AssessmentListItem key={scan.id} scan={scan} />)}
                  </ul>
                </>
              )}
            </section>

            <aside className="dashboard-attention" aria-labelledby="attention-heading">
              <p className="dashboard-eyebrow">Priority review</p>
              <h3 id="attention-heading" className="dashboard-section-title mt-1">Attention required</h3>
              {stats.highRiskScans.length ? (
                <ul className="dashboard-attention__list mt-4">
                  {stats.highRiskScans.map((scan) => (
                    <li key={scan.id}>
                      <Link to={`/scan/results/${scan.id}`} className="dashboard-attention__link">
                        <span className="min-w-0">
                          <span className="dashboard-attention__url block break-all">{scan.website_url}</span>
                          <span className="dashboard-attention__risk">{displayLabel(scan.risk_level)} risk · {dateLabel(scan)}</span>
                        </span>
                        <ChevronRight size={16} className="shrink-0" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="dashboard-attention__empty mt-4">No completed scans currently report high or critical risk.</p>
              )}
              <p className="dashboard-attention__note mt-4">This view reflects saved assessment indicators, not an unresolved issue register.</p>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
