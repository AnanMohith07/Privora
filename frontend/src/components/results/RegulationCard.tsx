import { Shield } from "lucide-react";
import type { RegulationResult } from "../../types/scan";

interface RegulationCardProps {
  regulation: RegulationResult;
}

export default function RegulationCard({
  regulation,
}: RegulationCardProps) {
  const color =
    regulation.score >= 80
      ? "bg-green-500"
      : regulation.score >= 50
      ? "bg-amber-500"
      : "bg-red-500";

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">

      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <Shield className="text-blue-400" size={22} />

          <h3 className="text-lg font-semibold text-white">
            {regulation.name}
          </h3>
        </div>

        <span className="text-xl font-bold text-white">
          {regulation.score}%
        </span>
      </div>

      <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${regulation.score}%` }}
        />
      </div>

      <p className="text-sm text-slate-400 mt-4">
        {regulation.status}
      </p>
    </div>
  );
}