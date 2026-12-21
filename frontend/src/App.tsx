import { useState } from "react";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { GuestRoute, ProtectedRoute } from "./components/auth/ProtectedRoute";
import Header from "./components/layout/Header";
import Sidebar from "./components/layout/Sidebar";
import Dashboard from "./pages/Dashboard";
import WebsiteOverview from "./pages/WebsiteOverview";
import Analytics from "./pages/Analytics";
import CookieManagement from "./pages/CookieManagement";
import ThirdPartyServices from "./pages/ThirdPartyServices";
import PrivacyPolicyAnalyzer from "./pages/PrivacyPolicyAnalyzer";
import ConsentManagement from "./pages/ConsentManagement";
import ComplianceCenter from "./pages/ComplianceCenter";
import IssuesRemediation from "./pages/IssuesRemediation";
import RegulatoryLibrary from "./pages/RegulatoryLibrary";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import NewScan from "./pages/NewScan";
import Register from "./pages/Register";
import ScanResults from "./pages/ScanResults";
import ScanHistory from "./pages/ScanHistory";
import Reports from "./pages/Reports";
import SettingsPage from "./pages/Settings";
import RegulatoryAssistant from "./pages/RegulatoryAssistant";

function ProtectedShell() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);

  return (
    <div className="app-shell min-h-screen lg:flex">
      <div className="hidden shrink-0 lg:block">
        <Sidebar expanded={!sidebarCollapsed} onToggle={() => setSidebarCollapsed((collapsed) => !collapsed)} />
      </div>
      {mobileNavigationOpen && (
        <div className="app-shell__mobile-navigation lg:hidden">
          <button type="button" className="app-shell__backdrop" aria-label="Close navigation" onClick={() => setMobileNavigationOpen(false)} />
          <Sidebar mobile onClose={() => setMobileNavigationOpen(false)} />
        </div>
      )}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-hidden">
        <Header
          onMenuClick={() => setMobileNavigationOpen(true)}
          onSidebarToggle={() => setSidebarCollapsed((collapsed) => !collapsed)}
          sidebarCollapsed={sidebarCollapsed}
        />
        <main className="min-w-0 flex-1 overflow-x-hidden"><Outlet /></main>
      </div>
    </div>
  );
}

export default function App() {
  return <AuthProvider><Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
    <Route path="/register" element={<GuestRoute><Register /></GuestRoute>} />
    <Route element={<ProtectedRoute />}><Route element={<ProtectedShell />}>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/websites" element={<WebsiteOverview />} />
      <Route path="/analytics" element={<Analytics />} />
      <Route path="/cookies" element={<CookieManagement />} />
      <Route path="/third-party-services" element={<ThirdPartyServices />} />
      <Route path="/privacy-policy" element={<PrivacyPolicyAnalyzer />} />
      <Route path="/consent" element={<ConsentManagement />} />
      <Route path="/compliance" element={<ComplianceCenter />} />
      <Route path="/issues" element={<IssuesRemediation />} />
      <Route path="/regulatory-library" element={<RegulatoryLibrary />} />
      <Route path="/scan" element={<NewScan />} />
      <Route path="/scan/results" element={<ScanResults />} />
      <Route path="/scan/results/:scanId" element={<ScanResults />} />
      <Route path="/history" element={<ScanHistory />} />
      <Route path="/reports" element={<Reports />} />
      <Route path="/regulatory-assistant" element={<RegulatoryAssistant />} />
      <Route path="/settings" element={<SettingsPage />} />
    </Route></Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></AuthProvider>;
}
