import type { ScanResponse } from '../../types/scan';
import EmptyState from "./EmptyState";
function isWebLink(value: string): boolean { try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:"; } catch { return false; } }

interface Props { scan: ScanResponse }

export default function ThirdPartySection({ scan }: Props) {
  return (
    <>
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
          {scan.third_party_domains.length === 0 ? (
            <EmptyState message="No third-party domains were observed." />
          ) : (
            <ul className="space-y-2">
              {scan.third_party_domain_analysis === undefined ? (
                scan.third_party_domains.map((domain) => (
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
                scan.third_party_domain_analysis.map((analysis, index) => (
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
          {scan.third_party_requests && scan.third_party_requests.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-slate-200">Third-party requests observed</h4>
              <ul className="max-h-64 space-y-1 overflow-auto text-xs text-slate-400">
                {scan.third_party_requests.map((request, index) => (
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
          {scan.privacy_policy_links.length === 0 ? (
            <EmptyState message="No privacy policy links were found on the scanned page." />
          ) : (
            <ul className="space-y-2">
              {scan.privacy_policy_links.map((link) => (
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
    </>
  );
}
