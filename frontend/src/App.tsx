import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { GuestRoute, ProtectedRoute } from "./components/auth/ProtectedRoute";
import Header from "./components/layout/Header";
import Sidebar from "./components/layout/Sidebar";
import Dashboard from "./pages/Dashboard";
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
  return <div className="min-h-screen bg-slate-950 text-white lg:flex"><div className="hidden lg:block"><Sidebar /></div><div className="min-w-0 flex-1"><Header /><main><Outlet /></main></div></div>;
}

export default function App() {
  return <AuthProvider><Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
    <Route path="/register" element={<GuestRoute><Register /></GuestRoute>} />
    <Route element={<ProtectedRoute />}><Route element={<ProtectedShell />}>
      <Route path="/dashboard" element={<Dashboard />} />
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
