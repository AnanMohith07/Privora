import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/authState";
import { changePassword } from "../services/authApi";

export default function SettingsPage() {
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.full_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [error, setError] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setProfileMessage(""); setSavingProfile(true);
    try { await updateProfile({ full_name: name.trim(), email: email.trim() }); setProfileMessage("Profile updated."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update profile."); }
    finally { setSavingProfile(false); }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPasswordMessage(""); setSavingPassword(true);
    try { const result = await changePassword({ current_password: currentPassword, new_password: newPassword }); setPasswordMessage(result.message); setCurrentPassword(""); setNewPassword(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update password."); }
    finally { setSavingPassword(false); }
  }

  async function signOut() { await logout(); navigate("/login", { replace: true }); }
  const inputClass = "mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-blue-500";

  return <div className="mx-auto max-w-3xl space-y-6 p-6 lg:p-8">
    <div><h2 className="text-2xl font-semibold text-white">Settings</h2><p className="mt-2 text-sm text-slate-400">Manage your account profile and password.</p></div>
    {error && <p role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">{error}</p>}
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 sm:p-6"><h3 className="font-semibold text-white">Profile information</h3><form onSubmit={(event) => void saveProfile(event)} className="mt-5 space-y-4"><label className="block text-sm text-slate-300">Full name<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className={inputClass} /></label><label className="block text-sm text-slate-300">Email<input required type="email" maxLength={255} value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} /></label><button disabled={savingProfile} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">{savingProfile ? "Saving…" : "Save profile"}</button>{profileMessage && <p role="status" className="text-sm text-emerald-400">{profileMessage}</p>}</form></section>
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 sm:p-6"><h3 className="font-semibold text-white">Change password</h3><form onSubmit={(event) => void savePassword(event)} className="mt-5 space-y-4"><label className="block text-sm text-slate-300">Current password<input required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={inputClass} /></label><label className="block text-sm text-slate-300">New password<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={inputClass} /></label><button disabled={savingPassword} className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-200 disabled:opacity-50">{savingPassword ? "Updating…" : "Update password"}</button>{passwordMessage && <p role="status" className="text-sm text-emerald-400">{passwordMessage}</p>}</form></section>
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 sm:p-6"><h3 className="font-semibold text-white">Account</h3><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Account ID</dt><dd className="mt-1 break-all text-slate-300">{user?.id}</dd></div><div><dt className="text-slate-500">Member since</dt><dd className="mt-1 text-slate-300">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : "N/A"}</dd></div><div><dt className="text-slate-500">Role</dt><dd className="mt-1 text-slate-300">{user?.role ?? "N/A"}</dd></div></dl><button onClick={() => void signOut()} className="mt-5 rounded-lg border border-red-900 px-4 py-2.5 text-sm text-red-300 hover:bg-red-950/40">Sign out</button></section>
  </div>;
}
