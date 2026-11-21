import {
  Cookie,
  Activity,
  ShieldAlert,
  FileWarning,
  Globe,
  Calendar,
} from "lucide-react";

import { mockScanResult } from "../data/mockScanResults";
import { useLocation, Link } from "react-router-dom";
import type { RegulationResult } from "../types/scan";

import ComplianceScore from "../components/results/ComplianceScore";
import RegulationCard from "../components/results/RegulationCard";
import FindingCard from "../components/results/FindingCard";
import StatCard from "../components/dashboard/StatCard";

export default function ScanResults() {
  const location = useLocation();
  const scanData = location.state as
    | {
        website: string;
        regulations: RegulationResult["name"][];
      }
    | null;

  const result = mockScanResult;

  const website = scanData?.website || result.website;

  const selectedRegulations =
    scanData?.regulations || ["GDPR", "CCPA", "DPDP"];

  const filteredRegulations = result.regulations.filter(
    (regulation) =>
      selectedRegulations.includes(regulation.name)
  );

  const filteredFindings = result.findings.filter(
    (finding) =>
      selectedRegulations.includes(
        finding.regulation as RegulationResult["name"]
      )
  );
  return (
    <div className="p-6 lg:p-8 space-y-8">

      {/* Page Heading */}
      <Link
        to="/scan"
        className="inline-block mt-4 text-sm text-blue-400 hover:text-blue-300"
      >
        ← Back to New Scan
      </Link>
      <div>
        <h2 className="text-2xl font-semibold text-white">
          Scan Results
        </h2>

        <p className="text-slate-400 mt-2">
          Website privacy compliance assessment
        </p>
      </div>

      {/* Website Information */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex items-center gap-3">
            <Globe className="text-blue-400" size={24} />

            <div>
              <h3 className="font-semibold text-white">
                {website}
              </h3>

              <p className="text-xs text-slate-400 mt-1">
                Demonstration assessment
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Calendar size={17} />
            {result.scanDate}
          </div>

        </div>
      </div>

      {/* Overall Score */}
      <ComplianceScore
        score={result.overallScore}
        riskLevel={result.riskLevel}
      />

      {/* Regulation Scores */}
      <section>
        <h3 className="text-lg font-semibold text-white mb-5">
          Regulatory Compliance Overview
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {filteredRegulations.map((regulation) => (
            <RegulationCard
              key={regulation.name}
              regulation={regulation}
            />
          ))}
        </div>
      </section>

      {/* Statistics */}
      <section>
        <h3 className="text-lg font-semibold text-white mb-5">
          Website Analysis Summary
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">

          <StatCard
            title="Cookies Detected"
            value={String(result.statistics.cookies)}
            description="Illustrative cookie count"
            icon={Cookie}
            color="text-blue-400"
          />

          <StatCard
            title="Trackers Detected"
            value={String(result.statistics.trackers)}
            description="Illustrative tracker count"
            icon={Activity}
            color="text-purple-400"
          />

          <StatCard
            title="Consent Issues"
            value={String(result.statistics.consentIssues)}
            description="Potential consent violations"
            icon={ShieldAlert}
            color="text-orange-400"
          />

          <StatCard
            title="Policy Issues"
            value={String(result.statistics.policyIssues)}
            description="Potential policy deficiencies"
            icon={FileWarning}
            color="text-amber-400"
          />

        </div>
      </section>

      {/* Compliance Findings */}
      <section>
        <h3 className="text-lg font-semibold text-white mb-5">
          Compliance Findings
        </h3>

        <div className="space-y-4">
          {filteredFindings.length > 0 ? (
            filteredFindings.map((finding) => (
              <FindingCard
                key={finding.id}
                finding={finding}
              />
            ))
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
              <p className="text-slate-400">
                No demonstration findings are available for the selected regulations.
              </p>
            </div>
          )}
        </div>
      </section>

      <p className="text-xs text-slate-500">
        Prototype only. All findings and scores are fictional
        demonstration data and do not represent a real website assessment.
      </p>

    </div>
  );
}