import {
  ShieldCheck,
  LayoutDashboard,
  ScanSearch,
  History,
  FileText,
  BookOpenText,
  Settings,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";

import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/authState";

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
  { name: "New Scan", icon: ScanSearch, path: "/scan" },
  { name: "Scan History", icon: History, path: "/history" },
  { name: "Regulatory Assistant", icon: BookOpenText, path: "/regulatory-assistant" },
  { name: "Reports", icon: FileText, path: "/reports" },
  { name: "Settings", icon: Settings, path: "/settings" },
];

interface SidebarProps { expanded?: boolean; mobile?: boolean; onToggle?: () => void; onClose?: () => void }

export default function Sidebar({ expanded = true, mobile = false, onToggle, onClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }
  return (
    <aside className={`min-h-screen bg-slate-950 border-r border-slate-800 p-4 ${mobile ? "w-full" : "w-full"}`}>

      {/* Logo */}
      <div className={`flex items-center ${expanded ? "justify-between" : "justify-center"} gap-3 mb-8`}>

        <div className="bg-blue-600 p-2 rounded-lg">
          <ShieldCheck className="text-white" size={24} />
        </div>

        {expanded && <div className="min-w-0">
          <h1 className="text-xl font-bold text-white">
            Privora
          </h1>

          <p className="text-xs text-slate-400">
            Privacy Compliance
          </p>
        </div>}
        {mobile ? <button type="button" aria-label="Close navigation" onClick={onClose} className="rounded-lg p-2 text-slate-300 hover:bg-slate-800"><X size={20} /></button> : <button type="button" aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"} title={expanded ? "Collapse sidebar" : "Expand sidebar"} onClick={onToggle} className="rounded-lg p-2 text-slate-300 hover:bg-slate-800">{expanded ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}</button>}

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
                `flex items-center ${expanded ? "gap-3 px-4" : "justify-center px-2"} py-3 rounded-lg text-sm transition-colors ${
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                }`
              }
            >
              <span title={!expanded ? item.name : undefined} aria-label={!expanded ? item.name : undefined}><Icon size={19} /></span>
              {expanded && <span>{item.name}</span>}
            </NavLink>
          );
        })}

        {navigation.slice(2).map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.name}
              to={item.path}
              title={!expanded ? item.name : undefined}
              className={({ isActive }) => `flex items-center ${expanded ? "gap-3 px-4" : "justify-center px-2"} py-3 rounded-lg text-sm transition-colors ${isActive ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-slate-800 hover:text-white"}`}
              onClick={mobile ? onClose : undefined}
            >
              <Icon size={19} />
              {expanded && <span>{item.name}</span>}
            </NavLink>
          );
        })}

      </nav>

      <div className="mt-12 border-t border-slate-800 pt-5">
        {expanded && <p className="mb-3 truncate text-xs text-slate-400">{user?.full_name}</p>}
        <button title={!expanded ? "Sign out" : undefined} type="button" onClick={() => void handleLogout()} className={`flex w-full items-center ${expanded ? "gap-3 px-4" : "justify-center px-2"} rounded-lg py-3 text-sm text-slate-400 hover:bg-slate-800 hover:text-white`}><LogOut size={18} />{expanded && "Sign out"}</button>
        {expanded && <p className="text-xs text-slate-500">
          Privora &copy; {new Date().getFullYear()}
        </p>}
      </div>

    </aside>
  );
}
