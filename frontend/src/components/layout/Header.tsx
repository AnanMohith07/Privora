import { Bell, Menu, ShieldCheck } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../context/authState";

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/scan": "New Website Scan",
  "/scan/results": "Scan Results",
  "/history": "Scan History",
  "/reports": "Reports",
  "/regulatory-assistant": "Regulatory Assistant",
  "/settings": "Settings",
};

export default function Header({ onMenuClick }: { onMenuClick?: () => void }) {
  const location = useLocation();
  const { user } = useAuth();

  const title = pageTitles[location.pathname] || "Privora";

  return (
    <header className="flex items-center justify-between border-b border-slate-800 px-6 lg:px-8 py-5">

      <div className="flex items-center gap-3">
        <button type="button" aria-label="Open navigation" onClick={onMenuClick} className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 lg:hidden"><Menu size={21} /></button>
        <h2 className="text-2xl font-semibold text-white">
          {title}
        </h2>

        <p className="text-sm text-slate-400 mt-1">
          Privacy Compliance Assessment Platform
        </p>
      </div>

      <div className="flex items-center gap-5">
        <Bell size={20} className="text-slate-400" />

        <div className="flex items-center gap-2">
          <div className="bg-slate-800 p-2 rounded-full">
            <ShieldCheck size={18} className="text-blue-400" />
          </div>

          <span className="text-sm text-slate-300 hidden sm:block">
            {user?.full_name || user?.email || ""}
          </span>
        </div>
      </div>

    </header>
  );
}
