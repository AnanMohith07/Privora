import type { ScanResponse } from '../../types/scan';
import EmptyState from "./EmptyState";


interface Props { scan: ScanResponse }

export default function ComplianceSection({ scan }: Props) {
  return (
    <>
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-white">Selected Compliance Indicators</h3>
          <p className="mt-1 text-sm text-slate-400">Deterministic indicators from available scan evidence. This is not legal advice, a compliance certification, or complete framework coverage.</p>
        </div>
        {!scan.compliance_assessment ? (
          <EmptyState message="Compliance indicators are unavailable for this saved scan." />
        ) : <>
          <p className="text-xs text-slate-500">{scan.compliance_assessment.assessment_scope}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(scan.compliance_assessment.scores).map(([framework, score]) => <div key={framework} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <p className="text-xs text-slate-500">{framework} indicator score</p>
              <p className="mt-1 text-2xl font-semibold text-white">{score.score === null ? "N/A" : `${score.score}%`}</p>
              <p className="mt-1 text-xs text-slate-500">{score.assessed_requirements} applicable requirements scored</p>
            </div>)}
          </div>
          <p className="text-xs text-slate-500">Scoring: {scan.compliance_assessment.scoring_method}</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(scan.compliance_assessment.risk_distribution).map(([risk, count]) => <span key={risk} className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">{risk}: {count}</span>)}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {Object.entries(scan.compliance_assessment.framework_summaries).map(([framework, summary]) => <div key={framework} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <h4 className="font-medium text-white">{framework}</h4>
              <p className="mt-2 text-xs text-slate-400">{summary.potential_issue ?? 0} potential issue · {summary.inconclusive ?? 0} inconclusive</p>
            </div>)}
          </div>
          <ul className="space-y-3">
            {scan.compliance_assessment.findings.map((finding) => <li key={finding.rule_id} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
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
            {scan.compliance_assessment.recommendations.length === 0 ? <EmptyState message="No actionable recommendations were generated from potential or non-compliant findings." /> : scan.compliance_assessment.recommendations.map((recommendation) => <article key={recommendation.id} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
              <div className="flex flex-wrap justify-between gap-2"><h5 className="font-medium text-white">{recommendation.title}</h5><span className="text-xs text-amber-300">{recommendation.priority} priority · {recommendation.risk_level} risk</span></div>
              <p className="mt-2 text-sm text-slate-400">{recommendation.description}</p>
              <p className="mt-2 text-sm text-slate-300">Action: {recommendation.corrective_action}</p>
              <p className="mt-1 text-xs text-slate-500">{recommendation.framework} · {recommendation.provisions.join(", ")} · Findings: {recommendation.related_finding_ids.join(", ")}</p>
              <p className="mt-2 text-xs text-slate-400">{recommendation.implementation_guidance}</p>
              <p className="mt-1 text-xs text-slate-600">{recommendation.source}</p>
            </article>)}
          </div>
          <ul className="space-y-1 text-xs text-slate-500">{scan.compliance_assessment.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </>}
      </section>
    </>
  );
}
