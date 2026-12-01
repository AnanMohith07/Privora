import {
  ShieldCheck,
  LayoutDashboard,
  ScanSearch,
  History,
  FileText,
  Settings,
  LogOut,
} from "lucide-react";

import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/authState";

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
  { name: "New Scan", icon: ScanSearch, path: "/scan" },
  { name: "Scan History", icon: History, path: "/history" },
  { name: "Reports", icon: FileText, path: "/reports" },
  { name: "Settings", icon: Settings, path: "/settings" },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }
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

        {navigation.slice(0, 2).map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.name}
              to={item.path}
              end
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

        {navigation.slice(2).map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.name}
              to={item.path}
              className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-colors ${isActive ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-slate-800 hover:text-white"}`}
            >
              <Icon size={19} />
              <span>{item.name}</span>
            </NavLink>
          );
        })}

      </nav>

      <div className="mt-12 border-t border-slate-800 pt-5">
        <p className="mb-3 truncate text-xs text-slate-400">{user?.full_name}</p>
        <button type="button" onClick={() => void handleLogout()} className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm text-slate-400 hover:bg-slate-800 hover:text-white"><LogOut size={18} />Sign out</button>
        <p className="text-xs text-slate-500">
          Privora &copy; {new Date().getFullYear()}
        </p>
      </div>

    </aside>
  );
}
