import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import BrandLogo from "../BrandLogo";
import "../../styles/auth-pages.css";

export const authInputClass = "auth-input";

export function AuthField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="auth-field">{label}{children}</label>;
}

export function AuthLayout({ title, subtitle, mode, children }: { title: string; subtitle: string; mode: "login" | "register"; children: ReactNode }) {
  const isRegister = mode === "register";
  return <main className={`auth-page auth-page--${mode}`}>
    <section className="auth-form-panel"><div className="auth-form-inner"><Link to="/" className="auth-mobile-brand"><BrandLogo className="privora-logo--auth-mobile" /></Link><Link to="/" className="auth-back-link">← Back to Privora</Link><p className="auth-form-eyebrow">{isRegister ? "Create your workspace" : "Secure account access"}</p><h1>{title}</h1><p className="auth-form-subtitle">{subtitle}</p>{children}<p className="auth-switch">{isRegister ? "Already registered?" : "New to Privora?"} <Link to={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create an account"} <ArrowUpRight size={13} aria-hidden="true" /></Link></p></div></section>
    <aside className="auth-brand-panel"><div className="auth-brand-top"><Link to="/" className="auth-brand"><BrandLogo className="privora-logo--auth-panel" tone="light" /></Link><span className="auth-brand-caption">Privacy assessment workspace</span></div><div className="auth-brand-content"><p className="auth-brand-eyebrow">{isRegister ? "Begin with the evidence" : "Your research workspace"}</p><h2>{isRegister ? <>See the signals<br />behind your site.</> : <>Return to the<br />work in progress.</>}</h2><p>{isRegister ? "Examine observable website behavior and review regulatory indicators through a clear, evidence-led assessment." : "Revisit saved website assessments, inspect findings, and continue your regulatory research."}</p><div className="auth-brand-divider" /><p className="auth-brand-label">Framework coverage</p><div className="auth-frameworks"><span>GDPR</span><span>CCPA / CPRA</span><span>DPDP ACT</span></div><p className="auth-brand-detail">Cookies · External domains · Consent observations · Privacy policy analysis · Regulatory assessments</p></div><footer className="auth-brand-footer"><span>PRIVORA / {isRegister ? "01 — GET STARTED" : "02 — RETURNING USER"}</span><span>Automated indicators for human review</span></footer></aside>
  </main>;
}
