import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/authState";
import { ApiError } from "../services/apiClient";
import { AuthField, AuthLayout, authInputClass } from "../components/auth/AuthLayout";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!fullName.trim() || !email.trim() || !password || !confirmation) { setError("Complete all fields."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("Enter a valid email address."); return; }
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirmation) { setError("Passwords do not match."); return; }
    setLoading(true);
    try { await register({ full_name: fullName.trim(), email: email.trim(), password }); navigate("/dashboard", { replace: true }); }
    catch (cause) { setError(cause instanceof ApiError ? `${cause.status === 409 ? "An account with this email already exists. " : ""}${cause.message}` : cause instanceof Error ? cause.message : "Registration failed. Try again."); }
    finally { setLoading(false); }
  }
  return <AuthLayout title="Create your account" subtitle="Register to start assessing website privacy."><form onSubmit={submit} className="space-y-4">
    <AuthField label="Full name"><input autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={authInputClass} /></AuthField>
    <AuthField label="Email"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass} /></AuthField>
    <AuthField label="Password"><input type={showPassword ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={authInputClass} /></AuthField>
    <AuthField label="Confirm password"><input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className={authInputClass} /></AuthField>
    <label className="flex items-center gap-2 text-sm text-slate-400"><input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />Show passwords</label>
    {error && <p role="alert" className="rounded-lg border border-red-900 bg-red-950/50 p-3 text-sm text-red-300">{error}</p>}
    <button disabled={loading} className="w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold disabled:opacity-60">{loading ? "Creating account…" : "Create account"}</button>
  </form><p className="mt-6 text-center text-sm text-slate-400">Already registered? <Link to="/login" className="text-blue-300 hover:text-blue-200">Sign in</Link></p></AuthLayout>;
}
