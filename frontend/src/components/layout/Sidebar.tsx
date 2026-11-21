import {
  ShieldCheck,
  LayoutDashboard,
  ScanSearch,
  History,
  FileText,
  Settings,
} from "lucide-react";

import { NavLink } from "react-router-dom";

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard, path: "/" },
  { name: "New Scan", icon: ScanSearch, path: "/scan" },
];

const upcoming = [
  { name: "Scan History", icon: History },
  { name: "Reports", icon: FileText },
  { name: "Settings", icon: Settings },
];

export default function Sidebar() {
  return (
    <aside className="w-64 min-h-screen bg-slate-950 border-r border-slate-800 p-5">

      {/* Logo */}
      <div className="flex items-center gap-3 mb-12">

        <div className="bg-blue-600 p-2 rounded-lg">
          <ShieldCheck className="text-white" size={24} />
        </div>

        <div>
          <h1 className="text-xl font-bold text-white">
            Privora
          </h1>

          <p className="text-xs text-slate-400">
            Privacy Compliance
          </p>
        </div>

      </div>

      {/* Navigation */}
      <nav className="space-y-2" aria-label="Main navigation">

        {navigation.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.name}
              to={item.path}
              end={item.path === "/"}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-colors ${
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                }`
              }
            >
              <Icon size={19} />
              <span>{item.name}</span>
            </NavLink>
          );
        })}

        {/* Upcoming Modules */}
        {upcoming.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.name}
              className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm text-slate-600 cursor-not-allowed"
              title="Coming soon"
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