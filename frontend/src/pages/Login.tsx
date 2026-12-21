import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AuthField, AuthLayout, authInputClass } from "../components/auth/AuthLayout";
import { useAuth } from "../context/authState";
import { Eye, EyeOff } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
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
    try { await login({ email: email.trim(), password }); const from = (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from; const destination = from?.pathname?.startsWith("/") && !from.pathname.startsWith("//") ? `${from.pathname}${from.search ?? ""}${from.hash ?? ""}` : "/dashboard"; navigate(destination, { replace: true }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Sign in failed. Check your credentials and try again."); }
    finally { setLoading(false); }
  }
  return <AuthLayout mode="login" title="Welcome back" subtitle="Sign in to review saved assessments and continue your work."><form onSubmit={submit} className="auth-form">
    <AuthField label="Email"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass} /></AuthField>
    <AuthField label="Password"><span className="auth-password-wrap"><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={authInputClass} /><button type="button" className="auth-visibility" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></AuthField>
    {error && <p role="alert" className="auth-error">{error}</p>}
    <button disabled={loading} className="auth-submit">{loading ? "Signing in…" : "Sign in"}</button>
  </form></AuthLayout>;
}
