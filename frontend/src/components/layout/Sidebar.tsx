import {
  Activity,
  BookOpenText,
  ChartNoAxesCombined,
  Cookie,
  FileSearch,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ScanSearch,
  Settings,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/authState";
import BrandLogo from "../BrandLogo";

type NavigationItem = {
  name: string;
  path?: string;
  icon: LucideIcon;
};

type NavigationGroup = {
  name: string;
  items: NavigationItem[];
};

const navigationGroups: NavigationGroup[] = [
  { name: "Overview", items: [{ name: "Dashboard", path: "/dashboard", icon: LayoutDashboard }] },
  {
    name: "Website management",
    items: [
      { name: "Website Overview", path: "/websites", icon: Activity },
      { name: "New Scan", path: "/scan", icon: ScanSearch },
      { name: "Scan History", path: "/history", icon: History },
      { name: "Analytics", path: "/analytics", icon: ChartNoAxesCombined },
    ],
  },
  {
    name: "Privacy management",
    items: [
      { name: "Cookie Management", path: "/cookies", icon: Cookie },
      { name: "Third-Party Services", path: "/third-party-services", icon: Activity },
      { name: "Privacy Policy Analyzer", path: "/privacy-policy", icon: FileSearch },
      { name: "Consent Management", path: "/consent", icon: ShieldCheck },
      { name: "Compliance Center", path: "/compliance", icon: ShieldCheck },
      { name: "Issues & Remediation", path: "/issues", icon: Activity },
    ],
  },
  {
    name: "Intelligence",
    items: [
      { name: "Regulatory Assistant", path: "/regulatory-assistant", icon: BookOpenText },
      { name: "Regulatory Library", path: "/regulatory-library", icon: FileText },
      { name: "Reports & Documents", path: "/reports", icon: FileText },
    ],
  },
  {
    name: "Account",
    items: [
      { name: "My Profile", icon: UserRound },
      { name: "Settings", path: "/settings", icon: Settings },
    ],
  },
];

interface SidebarProps {
  expanded?: boolean;
  mobile?: boolean;
  onToggle?: () => void;
  onClose?: () => void;
}

export default function Sidebar({ expanded = true, mobile = false, onToggle, onClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <aside className={`app-shell__sidebar flex h-screen flex-col ${mobile ? "w-full max-w-xs" : expanded ? "w-64" : "w-16"}`}>
      <div className={`app-shell__brand flex shrink-0 items-center ${expanded || mobile ? "justify-between" : "justify-center"} gap-3 px-4 py-5`}>
        <div className="flex min-w-0 items-center gap-3">
          <BrandLogo className="app-shell__brand-logo privora-logo--sidebar" markOnly={!expanded && !mobile} />
        </div>
        {mobile ? (
          <button type="button" aria-label="Close navigation" onClick={onClose} className="app-shell__icon-button">
            <X size={19} />
          </button>
        ) : (
          expanded && <button type="button" aria-label="Collapse sidebar" title="Collapse sidebar" onClick={onToggle} className="app-shell__icon-button">
            <PanelLeftClose size={18} />
          </button>
        )}
      </div>

      {!mobile && !expanded && (
        <button type="button" aria-label="Expand sidebar" title="Expand sidebar" onClick={onToggle} className="app-shell__collapsed-toggle">
          <PanelLeftOpen size={18} />
        </button>
      )}

      <nav className="app-shell__navigation min-h-0 flex-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
        {navigationGroups.map((group) => (
          <section className="app-shell__nav-group" key={group.name} aria-label={group.name}>
            {(expanded || mobile) && <h2 className="app-shell__section-label">{group.name}</h2>}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const itemClass = `app-shell__nav-item flex items-center ${expanded || mobile ? "gap-3 px-3" : "justify-center px-2"}`;

                if (item.path) {
                  return (
                    <NavLink
                      key={item.name}
                      to={item.path}
                      end={item.path === "/dashboard" || item.path === "/scan"}
                      title={!expanded && !mobile ? item.name : undefined}
                      onClick={mobile ? onClose : undefined}
                      className={({ isActive }) => `${itemClass}${isActive ? " is-active" : ""}`}
                    >
                      <Icon size={18} aria-hidden="true" />
                      {(expanded || mobile) && <span className="min-w-0 truncate">{item.name}</span>}
                    </NavLink>
                  );
                }

                return (
                  <div key={item.name} className={`${itemClass} app-shell__nav-item--unavailable`} aria-disabled="true" title={`${item.name} — not yet implemented`}>
                    <Icon size={18} aria-hidden="true" />
                    {(expanded || mobile) && <><span className="min-w-0 flex-1 truncate">{item.name}</span><span className="app-shell__coming-soon">Soon</span></>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <div className="app-shell__account shrink-0 px-3 py-4">
        {(expanded || mobile) && <p className="app-shell__account-name truncate">{user?.full_name || user?.email || "Account"}</p>}
        <button type="button" title={!expanded && !mobile ? "Sign out" : undefined} onClick={() => void handleLogout()} className={`app-shell__sign-out flex w-full items-center ${expanded || mobile ? "gap-3 px-3" : "justify-center px-2"}`}>
          <LogOut size={18} aria-hidden="true" />
          {(expanded || mobile) && "Sign out"}
        </button>
      </div>
    </aside>
  );
}
