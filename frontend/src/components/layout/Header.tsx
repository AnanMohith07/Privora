
import { Bell, ShieldCheck } from "lucide-react";

export default function Header() {
  return (
    <header className="flex items-center justify-between border-b border-slate-800 px-8 py-5">
      <div>
        <h2 className="text-2xl font-semibold text-white">
          Dashboard
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Monitor your website privacy assessments
        </p>
      </div>

      <div className="flex items-center gap-5">
        <Bell size={20} className="text-slate-400" />

        <div className="flex items-center gap-2">
          <div className="bg-slate-800 p-2 rounded-full">
            <ShieldCheck size={18} className="text-blue-400" />
          </div>
          <span className="text-sm text-slate-300">
            Demo User
          </span>
        </div>
      </div>
    </header>
  );
}
