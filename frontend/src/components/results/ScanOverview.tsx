import type { ScanResponse } from '../../types/scan';
import { Activity, Cookie, FileText, Globe } from "lucide-react";
import StatCard from "../dashboard/StatCard";


interface Props { scan: ScanResponse }

export default function ScanOverview({ scan }: Props) {
  return (
    <>
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <Globe className="text-blue-400 shrink-0 mt-1" size={24} />
            <div className="min-w-0">
              <h3 className="font-semibold text-white break-words">
                {scan.title || "Untitled page"}
              </h3>
              <a
                href={scan.website}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-blue-400 hover:text-blue-300 break-all"
              >
                {scan.website}
              </a>
            </div>
          </div>

          <span className="text-xs text-green-400 bg-green-500/10 px-3 py-2 rounded-lg">
            Scan status: {scan.status}
          </span>
        </div>

        <div className="mt-5 border-t border-slate-800 pt-4">
          <h4 className="text-sm font-medium text-slate-300 mb-2">
            Meta description
          </h4>
          <p className="text-sm text-slate-400">
            {scan.meta_description ?? "No meta description was found."}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          title="Cookies Detected"
          value={String(scan.cookie_count)}
          description="Cookies observed during this browser scan"
          icon={Cookie}
          color="text-blue-400"
        />
        <StatCard
          title="Third-Party Domains"
          value={String(scan.third_party_domain_count)}
          description="External domains observed; not confirmed trackers"
          icon={Globe}
          color="text-purple-400"
        />
        <StatCard
          title="Network Requests"
          value={String(scan.network_request_count)}
          description="Requests observed during this browser scan"
          icon={Activity}
          color="text-emerald-400"
        />
        <StatCard
          title="Privacy Policy Links"
          value={String(scan.privacy_policy_links.length)}
          description="Potential privacy links found on the page"
          icon={FileText}
          color="text-amber-400"
        />
      </section>

    </>
  );
}
