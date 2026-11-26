import {
  Activity,
  Cookie,
  FileText,
  Globe,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import StatCard from "../components/dashboard/StatCard";
import {
  isScanResponse,
  readScanHistory,
  readStoredScanResponse,
} from "../services/scanResultStorage";
import { openScanPdfReport } from "../services/pdfReport";

function formatExpiration(expires: number): string {
  if (expires === -1) {
    return "Session";
  }

  const date = new Date(expires * 1000);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString();
}

function isWebLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950 p-5 text-sm text-slate-400">
      {message}
    </div>
  );
}

function consentStatusLabel(
  status: "detected" | "not_detected" | "uncertain" | "unavailable"
): string {
  switch (status) {
    case "detected": return "Detected";
    case "not_detected": return "Not detected";
    case "uncertain": return "Uncertain";
    case "unavailable": return "Unavailable";
  }
}

function consentOptionLabel(
  value: boolean | null,
  interfaceStatus: "detected" | "not_detected" | "uncertain" | "unavailable"
): string {
  if (value === true) return "Detected";
  if (value === false) return "Not detected";
  return interfaceStatus === "uncertain" ? "Uncertain" : "Unavailable";
}

function policyTopicStatusLabel(
  status: "identified" | "not_identified" | "uncertain" | "unavailable"
): string {
  return ({ identified: "Identified", not_identified: "Not identified", uncertain: "Uncertain", unavailable: "Unavailable" })[status];
}

export default function ScanResults() {
  const location = useLocation();
  const result = isScanResponse(location.state)
    ? location.state
    : readStoredScanResponse();
  const historyEntry = result ? readScanHistory().find((entry) => entry.response.website === result.website) : undefined;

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

      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <Globe className="text-blue-400 shrink-0 mt-1" size={24} />
            <div className="min-w-0">
              <h3 className="font-semibold text-white break-words">
                {result.title || "Untitled page"}
              </h3>
              <a
                href={result.website}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-blue-400 hover:text-blue-300 break-all"
              >
                {result.website}
              </a>
            </div>
          </div>

          <span className="text-xs text-green-400 bg-green-500/10 px-3 py-2 rounded-lg">
            Scan status: {result.status}
          </span>
        </div>

        <div className="mt-5 border-t border-slate-800 pt-4">
          <h4 className="text-sm font-medium text-slate-300 mb-2">
            Meta description
          </h4>
          <p className="text-sm text-slate-400">
            {result.meta_description ?? "No meta description was found."}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          title="Cookies Detected"
          value={String(result.cookie_count)}
          description="Cookies observed during this browser scan"
          icon={Cookie}
          color="text-blue-400"
        />
        <StatCard
          title="Third-Party Domains"
          value={String(result.third_party_domain_count)}
          description="External domains observed; not confirmed trackers"
          icon={Globe}
          color="text-purple-400"
        />
        <StatCard
          title="Network Requests"
          value={String(result.network_request_count)}
          description="Requests observed during this browser scan"
          icon={Activity}
          color="text-emerald-400"
        />
        <StatCard
          title="Privacy Policy Links"
          value={String(result.privacy_policy_links.length)}
          description="Potential privacy links found on the page"
          icon={FileText}
          color="text-amber-400"
        />
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-white">Cookie Details</h3>
          <p className="text-sm text-slate-400 mt-1">
            Cookie attributes observed by the browser.
          </p>
          <p className="text-xs text-amber-300 mt-2">
            Cookie categories are rule-based estimates from cookie-name patterns, not verified purposes or compliance findings.
          </p>
        </div>

        {result.cookies.length === 0 ? (
          <EmptyState message="No cookies were observed during this scan." />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
            <table className="w-full min-w-[1120px] text-left text-sm">
              <thead className="bg-slate-950 text-xs uppercase text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-3">Name</th>
                  <th scope="col" className="px-4 py-3">Domain</th>
                  <th scope="col" className="px-4 py-3">Secure</th>
                  <th scope="col" className="px-4 py-3">HttpOnly</th>
                  <th scope="col" className="px-4 py-3">SameSite</th>
                  <th scope="col" className="px-4 py-3">Expires</th>
                  <th scope="col" className="px-4 py-3">Rule-based estimate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {result.cookies.map((cookie, index) => (
                  <tr key={`${cookie.domain}-${cookie.name}-${index}`}>
                    <td className="px-4 py-3 font-medium text-white">{cookie.name}</td>
                    <td className="px-4 py-3">{cookie.domain}<span className="mt-1 block text-xs text-slate-500">{cookie.first_party === undefined ? "Origin unavailable" : cookie.first_party ? "First party" : "Third party"}{cookie.path ? ` · ${cookie.path}` : ""}</span></td>
                    <td className="px-4 py-3">{cookie.secure ? "Yes" : "No"}</td>
                    <td className="px-4 py-3">{cookie.httpOnly ? "Yes" : "No"}</td>
                    <td className="px-4 py-3">{cookie.sameSite ?? "Not specified"}</td>
                    <td className="px-4 py-3">{formatExpiration(cookie.expires)}</td>
                    <td className="px-4 py-3 whitespace-normal">
                      {cookie.classification ? (
                        <div className="space-y-1.5">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs ${
                            cookie.classification.category === "Unknown / Unclassified"
                              ? "bg-slate-700 text-slate-200"
                              : "bg-blue-500/15 text-blue-300"
                          }`}>
                            {cookie.classification.category}
                          </span>
                          <p className="max-w-sm text-xs text-slate-400">
                            {cookie.classification.explanation}
                          </p>
                          {cookie.classification.matched_rule_id && (
                            <p className="text-xs text-slate-500">
                              Rule: {cookie.classification.matched_rule_id}
                            </p>
                          )}
                          {cookie.classification.source_reference &&
                            isWebLink(cookie.classification.source_reference) && (
                            <a
                              href={cookie.classification.source_reference}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-blue-400 hover:text-blue-300 break-all"
                            >
                              Source documentation
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Classification unavailable for this saved scan.
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-white">
            Consent Mechanism Observations
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            Visible interface controls observed during the browser scan. This does not assess consent state or legal compliance.
          </p>
        </div>

        {result.consent_analysis === undefined ? (
          <EmptyState message="Consent analysis is unavailable for this saved scan." />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span className={`rounded-full px-3 py-1 text-xs ${
                result.consent_analysis.interface_detected === "detected"
                  ? "bg-emerald-500/15 text-emerald-300"
                  : result.consent_analysis.interface_detected === "uncertain"
                    ? "bg-amber-500/15 text-amber-300"
                    : "bg-slate-700 text-slate-200"
              }`}>
                Interface: {consentStatusLabel(result.consent_analysis.interface_detected)}
              </span>
              {result.consent_analysis.interface_type && (
                <span className="text-sm text-slate-400">
                  Type: {result.consent_analysis.interface_type}
                </span>
              )}
            </div>

            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {([
                ["Accept option", result.consent_analysis.accept_option],
                ["Reject option", result.consent_analysis.reject_option],
                ["Preferences option", result.consent_analysis.preferences_option],
                ["Cookie/privacy settings link", result.consent_analysis.settings_link],
              ] as const).map(([label, value]) => (
                <div key={label} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                  <dt className="text-xs text-slate-400">{label}</dt>
                  <dd className="mt-1 text-sm font-medium text-slate-200">
                    {consentOptionLabel(value, result.consent_analysis!.interface_detected)}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <h4 className="text-sm font-medium text-slate-200">Detected controls</h4>
                {result.consent_analysis.detected_controls.length === 0 ? (
                  <EmptyState message="No consent controls were identified in the visible observations." />
                ) : (
                  <ul className="space-y-2">
                    {result.consent_analysis.detected_controls.map((control, index) => (
                      <li key={`${control.kind}-${control.label}-${index}`} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                        <p className="text-sm text-white">{control.label}</p>
                        <p className="mt-1 text-xs capitalize text-slate-500">
                          {control.kind.replaceAll("_", " ")}{control.role ? ` · ${control.role}` : ""}
                        </p>
                        {control.evidence.map((item) => (
                          <p key={item} className="mt-2 text-xs text-slate-400">{item}</p>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="space-y-3">
                <h4 className="text-sm font-medium text-slate-200">Evidence and limitations</h4>
                <ul className="space-y-2 text-xs text-slate-400">
                  {result.consent_analysis.evidence.map((item, index) => (
                    <li key={`evidence-${index}`} className="rounded-lg border border-slate-800 bg-slate-950 p-3">{item}</li>
                  ))}
                </ul>
                <ul className="space-y-1 text-xs text-slate-500">
                  {result.consent_analysis.limitations.map((item, index) => (
                    <li key={`limitation-${index}`}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-white">Privacy Policy Analysis</h3>
          <p className="mt-1 text-sm text-slate-400">
            Topics identified in accessible policy text. This is text matching, not a legal adequacy or compliance assessment.
          </p>
        </div>
        {result.privacy_policy_analysis === undefined ? (
          <EmptyState message="Privacy policy analysis is unavailable for this saved scan." />
        ) : (
          <>
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-sm">
              <p className="text-slate-300">Extraction status: <span className="font-medium text-white">{result.privacy_policy_analysis.extraction.status.replaceAll("_", " ")}</span></p>
              {result.privacy_policy_analysis.extraction.policy_url && (
                <a href={result.privacy_policy_analysis.extraction.policy_url} target="_blank" rel="noreferrer" className="mt-2 block break-all text-blue-400 hover:text-blue-300">
                  {result.privacy_policy_analysis.extraction.policy_url}
                </a>
              )}
              {result.privacy_policy_analysis.extraction.title && <p className="mt-2 text-slate-400">Policy page: {result.privacy_policy_analysis.extraction.title}</p>}
              {result.privacy_policy_analysis.extraction.text_excerpt && <p className="mt-3 text-xs text-slate-500">Extracted text preview: {result.privacy_policy_analysis.extraction.text_excerpt}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Object.entries(result.privacy_policy_analysis.summary).map(([status, count]) => (
                <div key={status} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <p className="text-xs text-slate-500">{status.replaceAll("_", " ")}</p><p className="mt-1 text-lg font-medium text-white">{count}</p>
                </div>
              ))}
            </div>
            <ul className="space-y-3">
              {result.privacy_policy_analysis.topics.map((topic) => (
                <li key={topic.topic} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium text-white">{topic.topic}</p><span className={`rounded-full px-2.5 py-1 text-xs ${topic.status === "identified" ? "bg-emerald-500/15 text-emerald-300" : topic.status === "uncertain" ? "bg-amber-500/15 text-amber-300" : "bg-slate-700 text-slate-200"}`}>{policyTopicStatusLabel(topic.status)}</span></div>
                  <p className="mt-2 text-sm text-slate-400">{topic.explanation}</p>
                  {topic.evidence.map((evidence, index) => <p key={index} className="mt-2 rounded border border-slate-800 p-2 text-xs text-slate-500">{evidence}</p>)}
                </li>
              ))}
            </ul>
            {result.privacy_policy_analysis.completeness && <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
              <h4 className="font-medium text-white">Text coverage indicator</h4>
              <p className="mt-1 text-sm text-slate-400">{result.privacy_policy_analysis.completeness.identified} explicit · {result.privacy_policy_analysis.completeness.vague} vague · {result.privacy_policy_analysis.completeness.not_identified} not identified{result.privacy_policy_analysis.completeness.coverage === null ? "" : ` · ${result.privacy_policy_analysis.completeness.coverage}%`}</p>
              <p className="mt-1 text-xs text-slate-500">{result.privacy_policy_analysis.completeness.note}</p>
            </div>}
            {(result.privacy_policy_analysis.sections?.length ?? 0) > 0 && <div className="space-y-2">
              <h4 className="font-medium text-white">Recognized policy sections</h4>
              {result.privacy_policy_analysis.sections!.map((section, index) => <div key={`${section.title}-${index}`} className="rounded border border-slate-800 bg-slate-950 p-3"><p className="text-sm text-white">{section.title}</p>{section.evidence.map((item, evidenceIndex) => <p key={evidenceIndex} className="mt-1 text-xs text-slate-400">{item}</p>)}</div>)}
            </div>}
            {(result.privacy_policy_analysis.disclosures?.length ?? 0) > 0 && <div className="space-y-2">
              <h4 className="font-medium text-white">Extracted disclosures</h4>
              {result.privacy_policy_analysis.disclosures!.map((disclosure) => <div key={disclosure.name} className="rounded border border-slate-800 bg-slate-950 p-3">
                <div className="flex flex-wrap justify-between gap-2"><p className="text-sm text-white">{disclosure.name.replaceAll("_", " ")}</p><span className="text-xs text-slate-400">{disclosure.status.replaceAll("_", " ")} · {disclosure.confidence} confidence</span></div>
                {disclosure.section && <p className="mt-1 text-xs text-slate-500">Section: {disclosure.section}</p>}
                {disclosure.value && <p className="mt-1 text-sm text-slate-300">{Array.isArray(disclosure.value) ? disclosure.value.join(", ") : disclosure.value}</p>}
                {disclosure.evidence.map((item, index) => <p key={index} className="mt-1 text-xs text-slate-400">{item}</p>)}
              </div>)}
            </div>}
            {(result.privacy_policy_analysis.quality_findings?.length ?? 0) > 0 && <div className="space-y-2">
              <h4 className="font-medium text-amber-200">Vague or potentially unbounded wording for review</h4>
              {result.privacy_policy_analysis.quality_findings!.map((finding, index) => <div key={`${finding.kind}-${index}`} className="rounded border border-amber-900/50 bg-slate-950 p-3"><p className="text-sm text-slate-300">{finding.explanation}</p>{finding.section && <p className="mt-1 text-xs text-slate-500">Section: {finding.section}</p>}<p className="mt-1 text-xs text-slate-400">{finding.evidence.join(" · ")}</p><p className="mt-1 text-xs text-slate-500">{finding.confidence} confidence</p></div>)}
            </div>}
            <ul className="space-y-1 text-xs text-slate-500">
              {[...result.privacy_policy_analysis.extraction.limitations, ...result.privacy_policy_analysis.limitations].map((item, index) => <li key={index}>{item}</li>)}
            </ul>
          </>
        )}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-white">Selected Compliance Indicators</h3>
          <p className="mt-1 text-sm text-slate-400">Deterministic indicators from available scan evidence. This is not legal advice, a compliance certification, or complete framework coverage.</p>
        </div>
        {!result.compliance_assessment ? (
          <EmptyState message="Compliance indicators are unavailable for this saved scan." />
        ) : <>
          <p className="text-xs text-slate-500">{result.compliance_assessment.assessment_scope}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(result.compliance_assessment.scores).map(([framework, score]) => <div key={framework} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <p className="text-xs text-slate-500">{framework} indicator score</p>
              <p className="mt-1 text-2xl font-semibold text-white">{score.score === null ? "N/A" : `${score.score}%`}</p>
              <p className="mt-1 text-xs text-slate-500">{score.assessed_requirements} applicable requirements scored</p>
            </div>)}
          </div>
          <p className="text-xs text-slate-500">Scoring: {result.compliance_assessment.scoring_method}</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(result.compliance_assessment.risk_distribution).map(([risk, count]) => <span key={risk} className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">{risk}: {count}</span>)}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {Object.entries(result.compliance_assessment.framework_summaries).map(([framework, summary]) => <div key={framework} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <h4 className="font-medium text-white">{framework}</h4>
              <p className="mt-2 text-xs text-slate-400">{summary.potential_issue ?? 0} potential issue · {summary.inconclusive ?? 0} inconclusive</p>
            </div>)}
          </div>
          <ul className="space-y-3">
            {result.compliance_assessment.findings.map((finding) => <li key={finding.rule_id} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-medium text-white">{finding.framework} · {finding.reference}</h4><span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-200">{finding.status.replaceAll("_", " ")}</span></div>
              <p className="mt-2 text-sm text-slate-300">{finding.requirement}</p>
              <p className="mt-2 text-sm text-slate-400">{finding.explanation}</p>
              <p className="mt-2 text-xs text-slate-500">Confidence: {finding.confidence} · Risk: {finding.risk_level}</p>
              {finding.evidence.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-slate-400">{finding.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul>}
              {finding.missing_evidence.length > 0 && <p className="mt-2 text-xs text-amber-300">Missing: {finding.missing_evidence.join("; ")}</p>}
              <p className="mt-2 text-xs text-slate-400">Suggested review: {finding.recommended_action}</p>
            </li>)}
          </ul>
          <div className="space-y-3">
            <h4 className="font-medium text-white">Automated recommendations</h4>
            {result.compliance_assessment.recommendations.length === 0 ? <EmptyState message="No actionable recommendations were generated from potential or non-compliant findings." /> : result.compliance_assessment.recommendations.map((recommendation) => <article key={recommendation.id} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
              <div className="flex flex-wrap justify-between gap-2"><h5 className="font-medium text-white">{recommendation.title}</h5><span className="text-xs text-amber-300">{recommendation.priority} priority · {recommendation.risk_level} risk</span></div>
              <p className="mt-2 text-sm text-slate-400">{recommendation.description}</p>
              <p className="mt-2 text-sm text-slate-300">Action: {recommendation.corrective_action}</p>
              <p className="mt-1 text-xs text-slate-500">{recommendation.framework} · {recommendation.provisions.join(", ")} · Findings: {recommendation.related_finding_ids.join(", ")}</p>
              <p className="mt-2 text-xs text-slate-400">{recommendation.implementation_guidance}</p>
              <p className="mt-1 text-xs text-slate-600">{recommendation.source}</p>
            </article>)}
          </div>
          <ul className="space-y-1 text-xs text-slate-500">{result.compliance_assessment.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </>}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-white">Consent Behavior Experiments</h3>
          <p className="mt-1 text-sm text-slate-400">Three isolated browser contexts compare baseline, accept and reject observations. External requests are not proof of tracking or noncompliance.</p>
        </div>
        {!result.consent_verification ? (
          <EmptyState message="Consent behavior verification is unavailable for this saved scan." />
        ) : (
          <>
            <p className="text-sm text-slate-300">Run status: {result.consent_verification.status}</p>
            <div className="grid gap-3 md:grid-cols-3">
              {(["baseline", "accepted", "rejected"] as const).map((name) => {
                const experiment = result.consent_verification!.experiments[name];
                return <div key={name} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <h4 className="font-medium capitalize text-white">{name}</h4>
                  <p className="mt-1 text-xs text-slate-400">{experiment.status} · {experiment.choice_result}</p>
                  {experiment.control_label && <p className="mt-1 text-xs text-slate-400">Control: {experiment.control_label}</p>}
                  <p className="mt-2 text-xs text-slate-500">{experiment.cookies.length} cookie keys · {experiment.third_party_domains.length} external request domains</p>
                  {experiment.limitation && <p className="mt-2 text-xs text-amber-300">{experiment.limitation}</p>}
                </div>;
              })}
            </div>
            <ul className="space-y-2">{result.consent_verification.findings.map((finding, index) => <li key={index} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <p className="text-sm font-medium text-white">{finding.behavior.replaceAll("_", " ")}{finding.choice ? ` · ${finding.choice}` : ""}</p>
              {finding.evidence.map((evidence, evidenceIndex) => <p key={evidenceIndex} className="mt-1 text-xs text-slate-400">{evidence}</p>)}
            </li>)}</ul>
            <ul className="space-y-1 text-xs text-slate-500">{result.consent_verification.limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}</ul>
          </>
        )}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-lg font-semibold text-white">
              Third-Party Domains Observed
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              Observed external requests and domains. A request does not confirm tracking.
            </p>
          </div>
          {result.third_party_domains.length === 0 ? (
            <EmptyState message="No third-party domains were observed." />
          ) : (
            <ul className="space-y-2">
              {result.third_party_domain_analysis === undefined ? (
                result.third_party_domains.map((domain) => (
                  <li
                    key={domain}
                    className="rounded-lg border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-300"
                  >
                    <p>{domain}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Service analysis unavailable for this saved scan.
                    </p>
                  </li>
                ))
              ) : (
                result.third_party_domain_analysis.map((analysis, index) => (
                  <li
                    key={`${analysis.domain ?? "unknown"}-${index}`}
                    className="rounded-lg border border-slate-800 bg-slate-950 px-4 py-3 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="break-all text-slate-200">
                        {analysis.domain ?? "Invalid or missing domain"}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-xs ${
                        analysis.category === "Unknown / Unclassified"
                          ? "bg-slate-700 text-slate-200"
                          : "bg-blue-500/15 text-blue-300"
                      }`}>
                        {analysis.category}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-300">
                      {analysis.service_name ?? "Service not identified"}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {analysis.explanation}
                    </p>
                    {analysis.matched_rule_id ? (
                      <p className="mt-1 text-xs text-slate-500">
                        Rule: {analysis.matched_rule_id}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">
                        No matching service rule
                      </p>
                    )}
                    {analysis.source_reference &&
                      isWebLink(analysis.source_reference) && (
                        <a
                          href={analysis.source_reference}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-xs text-blue-400 hover:text-blue-300 break-all"
                        >
                          Source documentation
                        </a>
                      )}
                  </li>
                ))
              )}
            </ul>
          )}
          {result.third_party_requests && result.third_party_requests.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-slate-200">Third-party requests observed</h4>
              <ul className="max-h-64 space-y-1 overflow-auto text-xs text-slate-400">
                {result.third_party_requests.map((request, index) => (
                  <li key={`${request.domain}-${request.resource_type}-${index}`} className="break-all rounded border border-slate-800 bg-slate-950 p-2">{request.resource_type}: {request.domain}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-lg font-semibold text-white">
              Privacy Policy Links
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              Links identified from the scanned page.
            </p>
          </div>
          {result.privacy_policy_links.length === 0 ? (
            <EmptyState message="No privacy policy links were found on the scanned page." />
          ) : (
            <ul className="space-y-2">
              {result.privacy_policy_links.map((link) => (
                <li
                  key={link}
                  className="rounded-lg border border-slate-800 bg-slate-950 px-4 py-3 text-sm break-all"
                >
                  {isWebLink(link) ? (
                    <a
                      href={link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-400 hover:text-blue-300"
                    >
                      {link}
                    </a>
                  ) : (
                    <span className="text-slate-400">{link}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <p className="text-xs text-slate-500">
        This scan reports observed browser behavior only. It does not determine
        whether the website complies with GDPR, CCPA/CPRA, or DPDP.
      </p>
    </div>
  );
}
