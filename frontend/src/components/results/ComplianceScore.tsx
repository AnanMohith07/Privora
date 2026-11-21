import { ShieldCheck } from "lucide-react";

interface ComplianceScoreProps {
  score: number;
  riskLevel: string;
}

export default function ComplianceScore({
  score,
  riskLevel,
}: ComplianceScoreProps) {
  const color =
    score >= 80
      ? "text-green-400"
      : score >= 50
      ? "text-amber-400"
      : "text-red-400";

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
      <div className="flex items-center gap-3 mb-6">
        <ShieldCheck className="text-blue-400" size={24} />

        <h3 className="text-lg font-semibold text-white">
          Overall Compliance Score
        </h3>
      </div>

      <div className="text-center py-6">
        <h2 className={`text-6xl font-bold ${color}`}>
          {score}
          <span className="text-2xl text-slate-500">/100</span>
        </h2>

        <p className={`mt-4 text-lg font-medium ${color}`}>
          {riskLevel} Risk
        </p>

        <p className="text-sm text-slate-400 mt-3">
          Estimated compliance assessment score
        </p>
      </div>
    </div>
  );
}