import { ArrowRight, FileSearch, ScanSearch, ShieldCheck, Cookie, Scale, FileText } from "lucide-react";
import { Link } from "react-router-dom";

const features = [
  [ScanSearch, "Website scanning", "Observe website metadata and network activity in a browser scan."],
  [Cookie, "Cookie and tracker detection", "Review observed cookies and third-party domains with explainable classifications."],
  [ShieldCheck, "Consent verification", "Compare isolated baseline, accept, and reject observations."],
  [FileSearch, "Privacy policy analysis", "Identify privacy topics and disclosures in accessible policy text."],
  [Scale, "Compliance assessment", "Review selected GDPR, CCPA/CPRA, and DPDP indicators with evidence."],
  [FileText, "PDF reports", "Print or save a report of scan observations and assessment indicators."],
] as const;

export default function Landing() {
  return <div className="min-h-screen bg-slate-950 text-white">
    <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
      <Link to="/" className="flex items-center gap-2 text-xl font-bold"><ShieldCheck className="text-blue-400" />Privora</Link>
      <nav className="flex items-center gap-3"><Link to="/login" className="rounded-lg px-4 py-2 text-sm text-slate-300 hover:text-white">Sign In</Link><Link to="/register" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-500">Register</Link></nav>
    </header>
    <main>
      <section className="mx-auto max-w-7xl px-6 py-20 text-center md:py-28">
        <p className="mb-5 text-sm font-semibold uppercase tracking-[.2em] text-blue-300">Website privacy assessment</p>
        <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-tight md:text-6xl">Understand Your Website&apos;s Privacy Compliance.</h1>
        <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-slate-400">Identify observable privacy risks and review evidence against GDPR, CCPA/CPRA, and India&apos;s DPDP Act. Privora provides technical indicators for human review, not legal advice or certification.</p>
        <div className="mt-9 flex flex-wrap justify-center gap-4"><Link to="/register" className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-500">Get Started <ArrowRight size={18} /></Link><Link to="/login" className="rounded-lg border border-slate-700 px-6 py-3 font-semibold text-slate-200 hover:bg-slate-900">Sign In</Link></div>
      </section>
      <section className="mx-auto max-w-7xl px-6 pb-20"><h2 className="text-center text-3xl font-bold">Privacy insights from observable evidence</h2><p className="mx-auto mt-3 max-w-2xl text-center text-slate-400">Scan a website and explore its browser observations and explainable assessment indicators.</p><div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{features.map(([Icon, title, description]) => <article key={title} className="rounded-xl border border-slate-800 bg-slate-900/70 p-6"><Icon className="text-blue-400" size={24} /><h3 className="mt-4 font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-400">{description}</p></article>)}</div></section>
      <section className="border-y border-slate-800 bg-slate-900/40 px-6 py-14"><h2 className="text-center text-2xl font-bold">Review indicators across regulations</h2><div className="mx-auto mt-6 flex max-w-3xl flex-wrap justify-center gap-3">{["GDPR", "CCPA / CPRA", "India DPDP Act"].map((law) => <span key={law} className="rounded-full border border-slate-700 px-5 py-2 text-sm text-slate-200">{law}</span>)}</div></section>
    </main>
    <footer className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-6 py-8 text-xs text-slate-500"><span>Privora · Website privacy assessment</span><span>Automated indicators do not certify legal compliance.</span></footer>
  </div>;
}
