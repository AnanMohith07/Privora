
import {
  ShieldCheck,
  Globe,
  Activity,
  AlertTriangle,
} from "lucide-react";

import StatCard from "../components/dashboard/StatCard";

const regulations = [
  { name: "GDPR", score: 68, color: "bg-blue-500" },
  { name: "CCPA", score: 79, color: "bg-purple-500" },
  { name: "DPDP", score: 71, color: "bg-emerald-500" },
];

export default function Dashboard() {
  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">
            Compliance Overview
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Demonstration data for the Privora prototype
          </p>
        </div>

        <span className="text-xs text-blue-400 bg-blue-500/10 px-3 py-2 rounded-lg">
          Demo Mode
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          title="Compliance Score"
          value="72/100"
          description="Illustrative score"
          icon={ShieldCheck}
          color="text-blue-400"
        />

        <StatCard
          title="Websites Scanned"
          value="12"
          description="3 this week"
          icon={Globe}
          color="text-emerald-400"
        />

        <StatCard
          title="Trackers Detected"
          value="24"
          description="Across all scans"
          icon={Activity}
          color="text-purple-400"
        />

        <StatCard
          title="Compliance Issues"
          value="8"
          description="2 high severity"
          icon={AlertTriangle}
          color="text-amber-400"
        />
      </div>

      <section className="bg-slate-900 border border-slate-800 rounded-xl p-6">
        <h3 className="text-lg font-semibold text-white mb-6">
          Regulatory Overview
        </h3>

        <div className="space-y-6">
          {regulations.map((regulation) => (
            <div key={regulation.name}>
              <div className="flex justify-between mb-2">
                <span className="text-sm text-slate-300">
                  {regulation.name}
                </span>

                <span className="text-sm font-medium text-white">
                  {regulation.score}%
                </span>
              </div>

              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${regulation.color}`}
                  style={{ width: `${regulation.score}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
