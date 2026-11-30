import { Link, useLocation, useParams } from "react-router-dom";
import { useEffect, useState } from "react";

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
    <div className="p-6 lg:p-8 space-y-8">
      <Link
        to={scanId ? "/history" : "/scan"}
        className="inline-block mt-4 text-sm text-blue-400 hover:text-blue-300"
      >
        ← Back to New Scan
      </Link>
      <button
        type="button"
        onClick={() => openScanPdfReport(result, matchingSavedScan ? { completed_at: matchingSavedScan.completed_at ?? matchingSavedScan.created_at, response: result } : historyEntry)}
        className="ml-4 inline-flex items-center rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
      >
        Print / Save PDF report
      </button>
      <div>
        <h2 className="text-2xl font-semibold text-white">
          Browser Scan Observations
        </h2>
        <p className="text-slate-400 mt-2">
          These are browser observations, not a regulatory compliance assessment.
        </p>
      </div>
      <ScanOverview scan={result} />
      <CookieSection scan={result} />
      <ConsentSection scan={result} />
      <PrivacyPolicySection scan={result} />
      <ComplianceSection scan={result} />
      <ThirdPartySection scan={result} />
      <p className="text-xs text-slate-500">
        This scan reports observed browser behavior only. It does not determine
        whether the website complies with GDPR, CCPA/CPRA, or DPDP.
      </p>
    </div>
  );
}
