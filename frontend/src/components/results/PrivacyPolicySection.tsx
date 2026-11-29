import type { ScanResponse } from '../../types/scan';
import EmptyState from "./EmptyState";
function policyTopicStatusLabel(status: "identified" | "not_identified" | "uncertain" | "unavailable"): string { return ({ identified: "Identified", not_identified: "Not identified", uncertain: "Uncertain", unavailable: "Unavailable" })[status]; }

interface Props { scan: ScanResponse }

export default function PrivacyPolicySection({ scan }: Props) {
  return (
    <>
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-white">Privacy Policy Analysis</h3>
          <p className="mt-1 text-sm text-slate-400">
            Topics identified in accessible policy text. This is text matching, not a legal adequacy or compliance assessment.
          </p>
        </div>
        {scan.privacy_policy_analysis === undefined ? (
          <EmptyState message="Privacy policy analysis is unavailable for this saved scan." />
        ) : (
          <>
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-sm">
              <p className="text-slate-300">Extraction status: <span className="font-medium text-white">{scan.privacy_policy_analysis.extraction.status.replaceAll("_", " ")}</span></p>
              {scan.privacy_policy_analysis.extraction.policy_url && (
                <a href={scan.privacy_policy_analysis.extraction.policy_url} target="_blank" rel="noreferrer" className="mt-2 block break-all text-blue-400 hover:text-blue-300">
                  {scan.privacy_policy_analysis.extraction.policy_url}
                </a>
              )}
              {scan.privacy_policy_analysis.extraction.title && <p className="mt-2 text-slate-400">Policy page: {scan.privacy_policy_analysis.extraction.title}</p>}
              {scan.privacy_policy_analysis.extraction.text_excerpt && <p className="mt-3 text-xs text-slate-500">Extracted text preview: {scan.privacy_policy_analysis.extraction.text_excerpt}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Object.entries(scan.privacy_policy_analysis.summary).map(([status, count]) => (
                <div key={status} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <p className="text-xs text-slate-500">{status.replaceAll("_", " ")}</p><p className="mt-1 text-lg font-medium text-white">{count}</p>
                </div>
              ))}
            </div>
            <ul className="space-y-3">
              {scan.privacy_policy_analysis.topics.map((topic) => (
                <li key={topic.topic} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium text-white">{topic.topic}</p><span className={`rounded-full px-2.5 py-1 text-xs ${topic.status === "identified" ? "bg-emerald-500/15 text-emerald-300" : topic.status === "uncertain" ? "bg-amber-500/15 text-amber-300" : "bg-slate-700 text-slate-200"}`}>{policyTopicStatusLabel(topic.status)}</span></div>
                  <p className="mt-2 text-sm text-slate-400">{topic.explanation}</p>
                  {topic.evidence.map((evidence, index) => <p key={index} className="mt-2 rounded border border-slate-800 p-2 text-xs text-slate-500">{evidence}</p>)}
                </li>
              ))}
            </ul>
            {scan.privacy_policy_analysis.completeness && <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
              <h4 className="font-medium text-white">Text coverage indicator</h4>
              <p className="mt-1 text-sm text-slate-400">{scan.privacy_policy_analysis.completeness.identified} explicit · {scan.privacy_policy_analysis.completeness.vague} vague · {scan.privacy_policy_analysis.completeness.not_identified} not identified{scan.privacy_policy_analysis.completeness.coverage === null ? "" : ` · ${scan.privacy_policy_analysis.completeness.coverage}%`}</p>
              <p className="mt-1 text-xs text-slate-500">{scan.privacy_policy_analysis.completeness.note}</p>
            </div>}
            {(scan.privacy_policy_analysis.sections?.length ?? 0) > 0 && <div className="space-y-2">
              <h4 className="font-medium text-white">Recognized policy sections</h4>
              {scan.privacy_policy_analysis.sections!.map((section, index) => <div key={`${section.title}-${index}`} className="rounded border border-slate-800 bg-slate-950 p-3"><p className="text-sm text-white">{section.title}</p>{section.evidence.map((item, evidenceIndex) => <p key={evidenceIndex} className="mt-1 text-xs text-slate-400">{item}</p>)}</div>)}
            </div>}
            {(scan.privacy_policy_analysis.disclosures?.length ?? 0) > 0 && <div className="space-y-2">
              <h4 className="font-medium text-white">Extracted disclosures</h4>
              {scan.privacy_policy_analysis.disclosures!.map((disclosure) => <div key={disclosure.name} className="rounded border border-slate-800 bg-slate-950 p-3">
                <div className="flex flex-wrap justify-between gap-2"><p className="text-sm text-white">{disclosure.name.replaceAll("_", " ")}</p><span className="text-xs text-slate-400">{disclosure.status.replaceAll("_", " ")} · {disclosure.confidence} confidence</span></div>
                {disclosure.section && <p className="mt-1 text-xs text-slate-500">Section: {disclosure.section}</p>}
                {disclosure.value && <p className="mt-1 text-sm text-slate-300">{Array.isArray(disclosure.value) ? disclosure.value.join(", ") : disclosure.value}</p>}
                {disclosure.evidence.map((item, index) => <p key={index} className="mt-1 text-xs text-slate-400">{item}</p>)}
              </div>)}
            </div>}
            {(scan.privacy_policy_analysis.quality_findings?.length ?? 0) > 0 && <div className="space-y-2">
              <h4 className="font-medium text-amber-200">Vague or potentially unbounded wording for review</h4>
              {scan.privacy_policy_analysis.quality_findings!.map((finding, index) => <div key={`${finding.kind}-${index}`} className="rounded border border-amber-900/50 bg-slate-950 p-3"><p className="text-sm text-slate-300">{finding.explanation}</p>{finding.section && <p className="mt-1 text-xs text-slate-500">Section: {finding.section}</p>}<p className="mt-1 text-xs text-slate-400">{finding.evidence.join(" · ")}</p><p className="mt-1 text-xs text-slate-500">{finding.confidence} confidence</p></div>)}
            </div>}
            <ul className="space-y-1 text-xs text-slate-500">
              {[...scan.privacy_policy_analysis.extraction.limitations, ...scan.privacy_policy_analysis.limitations].map((item, index) => <li key={index}>{item}</li>)}
            </ul>
          </>
        )}
      </section>

    </>
  );
}
