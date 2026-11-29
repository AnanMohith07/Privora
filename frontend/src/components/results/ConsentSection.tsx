import type { ScanResponse } from '../../types/scan';
import EmptyState from "./EmptyState";
function consentStatusLabel(status: "detected" | "not_detected" | "uncertain" | "unavailable"): string {
  switch (status) { case "detected": return "Detected"; case "not_detected": return "Not detected"; case "uncertain": return "Uncertain"; case "unavailable": return "Unavailable"; }
}
function consentOptionLabel(value: boolean | null, status: "detected" | "not_detected" | "uncertain" | "unavailable"): string {
  if (value === true) return "Detected"; if (value === false) return "Not detected"; return status === "uncertain" ? "Uncertain" : "Unavailable";
}

interface Props { scan: ScanResponse }

export default function ConsentSection({ scan }: Props) {
  return (
    <>
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-white">
            Consent Mechanism Observations
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            Visible interface controls observed during the browser scan. This does not assess consent state or legal compliance.
          </p>
        </div>

        {scan.consent_analysis === undefined ? (
          <EmptyState message="Consent analysis is unavailable for this saved scan." />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span className={`rounded-full px-3 py-1 text-xs ${
                scan.consent_analysis.interface_detected === "detected"
                  ? "bg-emerald-500/15 text-emerald-300"
                  : scan.consent_analysis.interface_detected === "uncertain"
                    ? "bg-amber-500/15 text-amber-300"
                    : "bg-slate-700 text-slate-200"
              }`}>
                Interface: {consentStatusLabel(scan.consent_analysis.interface_detected)}
              </span>
              {scan.consent_analysis.interface_type && (
                <span className="text-sm text-slate-400">
                  Type: {scan.consent_analysis.interface_type}
                </span>
              )}
            </div>

            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {([
                ["Accept option", scan.consent_analysis.accept_option],
                ["Reject option", scan.consent_analysis.reject_option],
                ["Preferences option", scan.consent_analysis.preferences_option],
                ["Cookie/privacy settings link", scan.consent_analysis.settings_link],
              ] as const).map(([label, value]) => (
                <div key={label} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                  <dt className="text-xs text-slate-400">{label}</dt>
                  <dd className="mt-1 text-sm font-medium text-slate-200">
                    {consentOptionLabel(value, scan.consent_analysis!.interface_detected)}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <h4 className="text-sm font-medium text-slate-200">Detected controls</h4>
                {scan.consent_analysis.detected_controls.length === 0 ? (
                  <EmptyState message="No consent controls were identified in the visible observations." />
                ) : (
                  <ul className="space-y-2">
                    {scan.consent_analysis.detected_controls.map((control, index) => (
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
                  {scan.consent_analysis.evidence.map((item, index) => (
                    <li key={`evidence-${index}`} className="rounded-lg border border-slate-800 bg-slate-950 p-3">{item}</li>
                  ))}
                </ul>
                <ul className="space-y-1 text-xs text-slate-500">
                  {scan.consent_analysis.limitations.map((item, index) => (
                    <li key={`limitation-${index}`}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </section>


      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-white">Consent Behavior Experiments</h3>
          <p className="mt-1 text-sm text-slate-400">Three isolated browser contexts compare baseline, accept and reject observations. External requests are not proof of tracking or noncompliance.</p>
        </div>
        {!scan.consent_verification ? (
          <EmptyState message="Consent behavior verification is unavailable for this saved scan." />
        ) : (
          <>
            <p className="text-sm text-slate-300">Run status: {scan.consent_verification.status}</p>
            <div className="grid gap-3 md:grid-cols-3">
              {(["baseline", "accepted", "rejected"] as const).map((name) => {
                const experiment = scan.consent_verification!.experiments[name];
                return <div key={name} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <h4 className="font-medium capitalize text-white">{name}</h4>
                  <p className="mt-1 text-xs text-slate-400">{experiment.status} · {experiment.choice_result}</p>
                  {experiment.control_label && <p className="mt-1 text-xs text-slate-400">Control: {experiment.control_label}</p>}
                  <p className="mt-2 text-xs text-slate-500">{experiment.cookies.length} cookie keys · {experiment.third_party_domains.length} external request domains</p>
                  {experiment.limitation && <p className="mt-2 text-xs text-amber-300">{experiment.limitation}</p>}
                </div>;
              })}
            </div>
            <ul className="space-y-2">{scan.consent_verification.findings.map((finding, index) => <li key={index} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <p className="text-sm font-medium text-white">{finding.behavior.replaceAll("_", " ")}{finding.choice ? ` · ${finding.choice}` : ""}</p>
              {finding.evidence.map((evidence, evidenceIndex) => <p key={evidenceIndex} className="mt-1 text-xs text-slate-400">{evidence}</p>)}
            </li>)}</ul>
            <ul className="space-y-1 text-xs text-slate-500">{scan.consent_verification.limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}</ul>
          </>
        )}
      </section>
    </>
  );
}
