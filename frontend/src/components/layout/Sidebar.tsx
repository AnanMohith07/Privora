
import {
  ShieldCheck,
  LayoutDashboard,
  ScanSearch,
  History,
  FileText,
  Settings,
} from "lucide-react";

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard, active: true },
  { name: "New Scan", icon: ScanSearch, active: false },
  { name: "Scan History", icon: History, active: false },
  { name: "Reports", icon: FileText, active: false },
  { name: "Settings", icon: Settings, active: false },
];

export default function Sidebar() {
  return (
    <aside className="w-64 shrink-0 min-h-screen bg-slate-950 border-r border-slate-800 p-5">
      <div className="flex items-center gap-3 mb-12">
        <div className="bg-blue-600 p-2 rounded-lg">
          <ShieldCheck className="text-white" size={24} />
        </div>

        <div>
          <h1 className="text-xl font-bold text-white">Privora</h1>
          <p className="text-xs text-slate-400">
            Privacy Compliance
          </p>
        </div>
      </div>

      <nav className="space-y-2" aria-label="Main navigation">
        {navigation.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.name}
              aria-current={item.active ? "page" : undefined}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm ${
                item.active
                  ? "bg-blue-600 text-white"
                  : "text-slate-400"
              }`}
            >
              <Icon size={19} />
              <span>{item.name}</span>
            </div>
          );
        })}
      </nav>

      <div className="mt-12 border-t border-slate-800 pt-5">
        <p className="text-xs text-slate-500">
          Privora • Prototype
        </p>
      </div>
    </aside>
  );
}
