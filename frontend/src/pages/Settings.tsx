import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/authState";
import { changePassword } from "../services/authApi";
import "../styles/settings.css";

export default function SettingsPage() {
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.full_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visible, setVisible] = useState({ current: false, next: false, confirm: false });
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setProfileError(""); setProfileMessage(""); setSavingProfile(true);
    try { await updateProfile({ full_name: name.trim(), email: email.trim() }); setProfileMessage("Profile updated successfully."); }
    catch (cause) { setProfileError(cause instanceof Error ? cause.message : "Could not update profile."); }
    finally { setSavingProfile(false); }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPasswordError(""); setPasswordMessage("");
    if (newPassword !== confirmPassword) { setPasswordError("New password and confirmation do not match."); return; }
    setSavingPassword(true);
    try {
      const result = await changePassword({ current_password: currentPassword, new_password: newPassword });
      setPasswordMessage(result.message);
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (cause) { setPasswordError(cause instanceof Error ? cause.message : "Could not update password."); }
    finally { setSavingPassword(false); }
  }

  async function signOut() { await logout(); navigate("/login", { replace: true }); }
  function toggleVisibility(field: keyof typeof visible) { setVisible((current) => ({ ...current, [field]: !current[field] })); }
  const inputClass = "settings-input";
  const date = user?.created_at ? new Date(user.created_at) : null;
  const memberSince = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "Unavailable";

  return <main className="settings-page mx-auto w-full max-w-[1120px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="settings-intro"><p className="settings-eyebrow">Account / Preferences</p><h2 className="settings-title">Profile &amp; settings.</h2><p className="settings-description">Manage your profile details and account security.</p></header>
    <div className="settings-layout">
      <div className="settings-main">
        <section className="settings-section" aria-labelledby="profile-heading"><div className="settings-section-heading"><p className="settings-eyebrow">Personal details</p><h3 id="profile-heading">Profile information</h3><p>Update the name and email address associated with your account.</p></div>
          <form onSubmit={(event) => void saveProfile(event)} className="settings-form"><label>Full name<input className={inputClass} required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" /></label><label>Email address<input className={inputClass} required type="email" maxLength={255} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label><div className="settings-form-footer"><button className="settings-primary" type="submit" disabled={savingProfile}>{savingProfile ? "Saving…" : "Save profile"}</button>{profileMessage && <p className="settings-success" role="status">{profileMessage}</p>}{profileError && <p className="settings-error" role="alert">{profileError}</p>}</div></form>
        </section>
        <section className="settings-section" aria-labelledby="security-heading"><div className="settings-section-heading"><p className="settings-eyebrow">Credentials</p><h3 id="security-heading">Password &amp; security</h3><p>Confirm your current password to set a new one.</p></div>
          <form onSubmit={(event) => void savePassword(event)} className="settings-form"><PasswordField id="current-password" label="Current password" value={currentPassword} onChange={setCurrentPassword} visible={visible.current} onToggle={() => toggleVisibility("current")} autoComplete="current-password" /><PasswordField id="new-password" label="New password" value={newPassword} onChange={setNewPassword} visible={visible.next} onToggle={() => toggleVisibility("next")} autoComplete="new-password" minLength={8} /><PasswordField id="confirm-password" label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} visible={visible.confirm} onToggle={() => toggleVisibility("confirm")} autoComplete="new-password" minLength={8} /><div className="settings-form-footer"><button className="settings-primary" type="submit" disabled={savingPassword}>{savingPassword ? "Updating…" : "Update password"}</button>{passwordMessage && <p className="settings-success" role="status">{passwordMessage}</p>}{passwordError && <p className="settings-error" role="alert">{passwordError}</p>}</div></form>
        </section>
      </div>
      <aside className="settings-aside"><section className="settings-account" aria-labelledby="account-heading"><p className="settings-eyebrow">Account record</p><h3 id="account-heading">Account information</h3><dl><div><dt>Account ID</dt><dd>{user?.id ?? "Unavailable"}</dd></div><div><dt>Role</dt><dd>{user?.role ?? "Unavailable"}</dd></div><div><dt>Member since</dt><dd>{memberSince}</dd></div></dl></section><section className="settings-signout"><div><p className="settings-eyebrow">Session</p><h3>Sign out</h3><p>End this session on this device.</p></div><button type="button" onClick={() => void signOut()}>Sign out</button></section></aside>
    </div>
  </main>;
}

function PasswordField({ id, label, value, onChange, visible, onToggle, autoComplete, minLength }: { id: string; label: string; value: string; onChange: (value: string) => void; visible: boolean; onToggle: () => void; autoComplete: string; minLength?: number }) {
  return <label>{label}<span className="settings-password-control"><input id={id} className="settings-input" required type={visible ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={(event) => onChange(event.target.value)} minLength={minLength} maxLength={128} /><button type="button" onClick={onToggle} aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible}>{visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}</button></span></label>;
}
