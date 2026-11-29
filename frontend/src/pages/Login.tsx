import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthField, AuthLayout, authInputClass } from "../components/auth/AuthLayout";
import { useAuth } from "../context/authState";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("Enter a valid email address."); return; }
    setLoading(true);
    try { await login({ email: email.trim(), password }); navigate("/dashboard", { replace: true }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Sign in failed. Check your credentials and try again."); }
    finally { setLoading(false); }
  }
  return <AuthLayout title="Welcome back" subtitle="Sign in to continue to your privacy dashboard."><form onSubmit={submit} className="space-y-4">
    <AuthField label="Email"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass} /></AuthField>
    <AuthField label="Password"><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={authInputClass} /></AuthField>
    <label className="flex items-center gap-2 text-sm text-slate-400"><input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />Show password</label>
    {error && <p role="alert" className="rounded-lg border border-red-900 bg-red-950/50 p-3 text-sm text-red-300">{error}</p>}
    <button disabled={loading} className="w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold disabled:opacity-60">{loading ? "Signing in…" : "Sign in"}</button>
  </form><p className="mt-6 text-center text-sm text-slate-400">New to Privora? <Link to="/register" className="text-blue-300 hover:text-blue-200">Create an account</Link></p></AuthLayout>;
}
