import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export const authInputClass = "mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-blue-500";

export function AuthField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm text-slate-300">{label}{children}</label>;
}

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5 py-10 text-white"><section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-7 shadow-xl"><Link to="/" className="font-bold text-blue-300">Privora</Link><h1 className="mt-6 text-2xl font-bold">{title}</h1><p className="mt-2 mb-6 text-sm text-slate-400">{subtitle}</p>{children}</section></main>;
}
