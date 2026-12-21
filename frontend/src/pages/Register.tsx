import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/authState";
import { ApiError } from "../services/apiClient";
import { AuthField, AuthLayout, authInputClass } from "../components/auth/AuthLayout";
import { Eye, EyeOff } from "lucide-react";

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
  return <AuthLayout mode="register" title="Create your account" subtitle="Set up access to your website privacy assessment workspace."><form onSubmit={submit} className="auth-form">
    <AuthField label="Full name"><input autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={authInputClass} /></AuthField>
    <AuthField label="Email"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass} /></AuthField>
    <AuthField label="Password"><span className="auth-password-wrap"><input type={showPassword ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={authInputClass} /><button type="button" className="auth-visibility" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></AuthField>
    <AuthField label="Confirm password"><span className="auth-password-wrap"><input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className={authInputClass} /><button type="button" className="auth-visibility" aria-label={showPassword ? "Hide confirmation" : "Show confirmation"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></AuthField>
    {error && <p role="alert" className="auth-error">{error}</p>}
    <button disabled={loading} className="auth-submit">{loading ? "Creating account…" : "Create account"}</button>
  </form></AuthLayout>;
}
