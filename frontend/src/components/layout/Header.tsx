import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../context/authState";

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/websites": "Website Overview",
  "/scan": "New Scan",
  "/scan/results": "Scan Results",
  "/history": "Scan History",
  "/reports": "Reports & Documents",
  "/regulatory-assistant": "Regulatory Assistant",
  "/settings": "Settings",
};

interface HeaderProps {
  onMenuClick?: () => void;
  onSidebarToggle?: () => void;
  sidebarCollapsed?: boolean;
}

export default function Header({ onMenuClick, onSidebarToggle, sidebarCollapsed = false }: HeaderProps) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const title = pathname.startsWith("/scan/results") ? pageTitles["/scan/results"] : pageTitles[pathname] || "Privora";

  return (
    <header className="app-shell__header flex min-h-16 items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button type="button" aria-label="Open navigation" onClick={onMenuClick} className="app-shell__icon-button lg:hidden">
          <Menu size={20} />
        </button>
        <button type="button" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={onSidebarToggle} className="app-shell__icon-button hidden lg:inline-flex">
          {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        <div className="min-w-0">
          <p className="app-shell__eyebrow">Workspace</p>
          <h1 className="app-shell__page-title truncate">{title}</h1>
        </div>
      </div>
      <div className="app-shell__profile hidden max-w-[40%] truncate text-sm sm:block" title={user?.full_name || user?.email || undefined}>
        {user?.full_name || user?.email || ""}
      </div>
    </header>
  );
}
