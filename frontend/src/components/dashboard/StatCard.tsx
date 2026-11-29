
import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string;
  description: string;
  icon: LucideIcon;
  color: string;
}

export default function StatCard({
  title,
  value,
  description,
  icon: Icon,
  color,
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <div className="flex justify-between items-start">
        <p className="text-sm text-slate-400">{title}</p>
        <Icon size={22} className={color} />
      </div>

      <h3 className="text-3xl font-bold text-white mt-4">
        {value}
      </h3>

      <p className="text-xs text-slate-400 mt-2">
        {description}
      </p>
    </div>
  );
}
