import type { ScanResponse } from '../../types/scan';
import EmptyState from "./EmptyState";
function isWebLink(value: string): boolean {
  try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:"; } catch { return false; }
}
function formatExpiration(expires: number): string {
  if (expires === -1) return "Session";
  const date = new Date(expires * 1000);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString();
}

interface Props { scan: ScanResponse }

export default function CookieSection({ scan }: Props) {
  return (
    <>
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

        {scan.cookies.length === 0 ? (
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
                {scan.cookies.map((cookie, index) => (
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

    </>
  );
}
