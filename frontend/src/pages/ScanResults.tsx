import { Link, useLocation } from "react-router-dom";

import ComplianceSection from "../components/results/ComplianceSection";
import ConsentSection from "../components/results/ConsentSection";
import CookieSection from "../components/results/CookieSection";
import PrivacyPolicySection from "../components/results/PrivacyPolicySection";
import ScanOverview from "../components/results/ScanOverview";
import ThirdPartySection from "../components/results/ThirdPartySection";
import { openScanPdfReport } from "../services/pdfReport";
import {
  isScanResponse,
  readScanHistory,
  readStoredScanResponse,
} from "../services/scanResultStorage";

export default function ScanResults() {
  const location = useLocation();
  const result = isScanResponse(location.state)
    ? location.state
    : readStoredScanResponse();
  const historyEntry = result
    ? readScanHistory().find((entry) => entry.response.website === result.website)
    : undefined;

  if (!result) {
    return (
      <div className="p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
        <div>
          <h2 className="text-2xl font-semibold text-white">
            Scan Results Unavailable
          </h2>
          <p className="text-slate-400 mt-2">
            Start a website scan to view its browser observations.
          </p>
        </div>
        <Link
          to="/scan"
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
        to="/scan"
        className="inline-block mt-4 text-sm text-blue-400 hover:text-blue-300"
      >
        ← Back to New Scan
      </Link>
      <button
        type="button"
        onClick={() => openScanPdfReport(result, historyEntry)}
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
