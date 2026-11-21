import { AlertTriangle, Lightbulb } from "lucide-react";
import type { ComplianceFinding } from "../../types/scan";

interface FindingCardProps {
  finding: ComplianceFinding;
}

export default function FindingCard({
  finding,
}: FindingCardProps) {
  const severityColors = {
    Critical: "bg-red-500/10 text-red-400 border-red-500/20",
    High: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    Medium: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    Low: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">

      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <AlertTriangle className="text-amber-400 shrink-0" size={21} />

          <h3 className="font-semibold text-white">
            {finding.title}
          </h3>
        </div>

        <span
          className={`text-xs px-3 py-1 rounded-full border ${
            severityColors[finding.severity]
          }`}
        >
          {finding.severity}
        </span>
      </div>

      <p className="text-sm text-slate-400 mb-4">
        {finding.description}
      </p>

      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs bg-blue-500/10 text-blue-400 px-3 py-1 rounded-md">
          {finding.regulation}
        </span>
      </div>

      <div className="bg-slate-950 rounded-lg p-4 border border-slate-800">
        <div className="flex items-center gap-2 mb-2">
          <Lightbulb className="text-green-400" size={18} />

          <h4 className="text-sm font-medium text-green-400">
            Recommendation
          </h4>
        </div>

        <p className="text-sm text-slate-300">
          {finding.recommendation}
        </p>
      </div>

    </div>
  );
}