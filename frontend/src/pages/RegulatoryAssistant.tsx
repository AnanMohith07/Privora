import { useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  BookOpenText,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  FileText,
  LoaderCircle,
  Scale,
  Sparkles,
} from "lucide-react";
import { ApiError } from "../services/apiClient";
import {
  askRegulatoryQuestion,
  type RegulatoryAskResponse,
  type RegulatoryFramework,
} from "../services/regulatoryAssistantApi";

type FrameworkSelection = RegulatoryFramework | "ALL";

const examples = [
  "What is GDPR?",
  "What are the lawful bases for processing under GDPR Article 6?",
  "What rights do consumers have under CCPA?",
  "What does the DPDP Act say about consent?",
  "How does GDPR differ from DPDP?",
];

const frameworkNames: Record<RegulatoryFramework, string> = {
  GDPR: "General Data Protection Regulation",
  CCPA: "California Consumer Privacy Act",
  DPDP: "Digital Personal Data Protection Act",
};

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Your session has expired. Sign in again to use the assistant.";
    if (error.status === 503 || error.status === 502) {
      return "The explanation service is temporarily unavailable. Please try again shortly.";
    }
    if (error.status === 422) return "Check your question and framework, then try again.";
    return error.message;
  }
  return error instanceof Error ? error.message : "We could not get an answer. Please try again.";
}

function answerSections(answer: string) {
  const sections: Record<string, string> = {};
  const headingPattern = /^(?:#{1,4}\s*)?(Applicable regulation and provision|What the text requires|Simple explanation|Caveats)\s*$/gim;
  const headings = [...answer.matchAll(headingPattern)];
  for (const [index, heading] of headings.entries()) {
    const name = heading[1]?.trim().toLowerCase();
    if (!name || heading.index === undefined) continue;
    const contentStart = heading.index + heading[0].length;
    const nextHeading = headings[index + 1];
    const contentEnd = nextHeading?.index ?? answer.length;
    sections[name] = answer.slice(contentStart, contentEnd).trim();
  }
  return sections;
}

function AnswerText({ text }: { text: string }) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  return (
    <div className="space-y-2 text-sm leading-7 text-slate-300">
      {lines.map((line, index) => {
        const isListItem = /^[-*]\s+/.test(line);
        const content = isListItem ? line.replace(/^[-*]\s+/, "") : line;
        return isListItem ? (
          <p key={`${index}-${content}`} className="flex gap-3">
            <span aria-hidden="true" className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
            <span>{content}</span>
          </p>
        ) : <p key={`${index}-${content}`}>{content}</p>;
      })}
    </div>
  );
}

function SourceCard({ source }: { source: RegulatoryAskResponse["source_excerpts"][number] }) {
  return (
    <article className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 transition-colors hover:border-slate-700 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-300">{source.framework}</p>
          <h4 className="mt-1 break-words text-base font-medium text-white">{source.document_title}</h4>
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-400">
            <span>{source.provision_reference}</span>
            <span>{source.page_number === null ? "Page unavailable" : `Page ${source.page_number}`}</span>
          </p>
        </div>
        <a href={source.source_url} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-blue-500/60 hover:text-white">
          Official source <ExternalLink size={14} aria-hidden="true" />
        </a>
      </div>
      <details className="group mt-4 border-t border-slate-800 pt-3">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-1 text-sm font-medium text-slate-300 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-blue-400">
          <span className="inline-flex items-center gap-2"><FileText size={16} className="text-slate-500" /> View original legal excerpt</span>
          <ChevronDown size={16} className="text-slate-500 transition-transform group-open:rotate-180" />
        </summary>
        <blockquote className="mt-3 whitespace-pre-wrap break-words border-l-2 border-blue-500/60 pl-4 text-sm leading-7 text-slate-400">
          {source.excerpt}
        </blockquote>
      </details>
    </article>
  );
}

function AnswerPanel({ result }: { result: RegulatoryAskResponse }) {
  const sections = answerSections(result.answer);
  const simpleExplanation = sections["simple explanation"] || result.answer;
  const legalDetails = sections["what the text requires"];
  const caveats = sections.caveats;
  const provisions = result.relevant_provisions.length > 0
    ? result.relevant_provisions
    : result.citations.map((citation) => citation.provision_reference);

  return (
    <section aria-live="polite" className="space-y-5 motion-safe:animate-[fade-in_300ms_ease-out]">
      {!result.sufficient_information && (
        <div role="status" className="flex gap-3 rounded-xl border border-amber-800/70 bg-amber-950/30 p-4 text-amber-100">
          <CircleAlert className="mt-0.5 shrink-0 text-amber-300" size={20} />
          <div><h3 className="font-semibold">Not enough source material</h3><p className="mt-1 text-sm leading-6 text-amber-100/75">The indexed documents did not provide enough evidence for a reliable answer. Try a narrower question or another framework.</p></div>
        </div>
      )}

      <article className="rounded-2xl border border-blue-900/60 bg-gradient-to-br from-blue-950/40 via-slate-900 to-slate-900 p-5 shadow-xl shadow-slate-950/20 sm:p-7">
        <div className="flex items-center gap-2 text-sm font-semibold text-blue-300"><Sparkles size={17} /> Simple explanation</div>
        <div className="mt-4"><AnswerText text={simpleExplanation} /></div>
      </article>

      <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-white"><Scale size={18} className="text-violet-300" /> Relevant legal provisions</div>
          <p className="mt-1 text-sm leading-6 text-slate-400">The provisions returned with this answer.</p>
          {provisions.length ? <ul className="mt-4 flex flex-wrap gap-2">{provisions.map((provision) => <li key={provision} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200">{provision}</li>)}</ul> : <p className="mt-4 text-sm text-slate-500">No provision references were returned.</p>}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-white"><BookOpenText size={18} className="text-amber-300" /> Important details</div>
          {legalDetails ? <div className="mt-4"><AnswerText text={legalDetails} /></div> : <p className="mt-3 text-sm leading-6 text-slate-500">The response did not return a separate legal-requirements section.</p>}
          {caveats && <div className="mt-5 border-t border-slate-800 pt-4"><h3 className="text-sm font-semibold text-slate-200">Caveats</h3><div className="mt-2"><AnswerText text={caveats} /></div></div>}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><div className="flex items-center gap-2 text-base font-semibold text-white"><FileText size={18} className="text-emerald-300" /> Source documents</div><p className="mt-1 text-sm text-slate-400">Retrieved excerpts from the indexed source documents.</p></div>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-400">{result.source_excerpts.length} {result.source_excerpts.length === 1 ? "source" : "sources"}</span>
        </div>
        {result.source_excerpts.length ? <div className="mt-4 grid gap-3">{result.source_excerpts.map((source, index) => <SourceCard key={`${source.document_key}-${source.provision_reference}-${source.page_number ?? "na"}-${index}`} source={source} />)}</div> : <p className="mt-4 rounded-xl border border-dashed border-slate-700 p-5 text-sm text-slate-400">No source excerpts were returned for this question.</p>}
      </section>

      <p className="flex items-start gap-2 px-1 text-xs leading-5 text-slate-500"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-slate-600" />{result.disclaimer}</p>
    </section>
  );
}

export default function RegulatoryAssistant() {
  const [framework, setFramework] = useState<FrameworkSelection>("ALL");
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<RegulatoryAskResponse | null>(null);
  const [submittedQuestion, setSubmittedQuestion] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanQuestion = question.trim();
    if (!cleanQuestion) { setError("Enter a question to get started."); return; }
    if (cleanQuestion.length < 8) { setError("Enter at least 8 characters so the assistant has enough context."); return; }
    if (cleanQuestion.length > 2000) { setError("Questions must be 2,000 characters or fewer."); return; }

    setLoading(true);
    setError("");
    setResult(null);
    setSubmittedQuestion(cleanQuestion);
    try {
      const response = await askRegulatoryQuestion(cleanQuestion, framework === "ALL" ? null : framework);
      setResult(response);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-7 p-5 sm:p-7 lg:p-9">
      <header className="flex flex-col gap-5 border-b border-slate-800 pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-900/70 bg-blue-950/40 px-3 py-1.5 text-xs font-medium text-blue-200"><BrainCircuit size={14} /> Regulatory research</div>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Regulatory Knowledge Assistant</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400 sm:text-base">Understand privacy laws through AI-powered explanations grounded in retrieved legal sources.</p>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Supported frameworks">
          {(["GDPR", "CCPA", "DPDP"] as const).map((code) => <span key={code} title={frameworkNames[code]} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300">{code}</span>)}
        </div>
      </header>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-start">
        <form onSubmit={(event) => void handleSubmit(event)} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg shadow-slate-950/20 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <label htmlFor="regulatory-framework" className="grid gap-2 text-sm font-medium text-slate-200">Choose regulation
              <select id="regulatory-framework" value={framework} onChange={(event) => { setFramework(event.target.value as FrameworkSelection); setError(""); }} className="min-h-11 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30">
                <option value="ALL">All Regulations</option>
                <option value="GDPR">GDPR</option><option value="CCPA">CCPA</option><option value="DPDP">DPDP</option>
              </select>
            </label>
            <span className="text-xs text-slate-500">Answers cite retrieved provisions and source pages.</span>
          </div>
          <label htmlFor="regulatory-question" className="sr-only">Ask a privacy regulation question</label>
          <textarea id="regulatory-question" value={question} onChange={(event) => { setQuestion(event.target.value); if (error) setError(""); }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} maxLength={2000} rows={4} placeholder="Ask a question about privacy regulations…" className="mt-5 min-h-32 w-full resize-y rounded-xl border border-slate-700 bg-slate-950 px-4 py-3.5 text-base leading-7 text-white outline-none transition placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30" />
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">Use Enter to ask. Use Shift + Enter for a new line. <span className="ml-1">{question.length}/2000</span></p>
            <button type="submit" disabled={loading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-950/30 transition hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-60">
              {loading ? <><LoaderCircle size={17} className="animate-spin" /> Researching</> : <>Ask assistant <ArrowUpRight size={17} /></>}
            </button>
          </div>
          {error && <p role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm leading-6 text-red-300"><CircleAlert size={17} className="mt-1 shrink-0" />{error}</p>}
        </form>

        <aside className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-200">Try asking</h2>
          <ul className="mt-2 divide-y divide-slate-800">{examples.map((example) => <li key={example}><button type="button" onClick={() => { setQuestion(example); setError(""); }} className="group flex w-full items-start justify-between gap-3 py-3 text-left text-sm leading-5 text-slate-400 transition hover:text-white">{example}<ArrowUpRight size={15} className="mt-0.5 shrink-0 text-slate-600 transition group-hover:text-blue-300" /></button></li>)}</ul>
        </aside>
      </section>

      {loading && <div role="status" className="flex items-center justify-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-sm text-slate-300"><LoaderCircle className="animate-spin text-blue-400" size={20} />Searching the selected regulatory sources and preparing an explanation…</div>}
      {!loading && result && <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">Answer</h2><p className="mt-1 text-sm text-slate-400">{submittedQuestion}</p></div><span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300">{result.framework || (framework === "ALL" ? "All Regulations" : framework)}</span></div><AnswerPanel result={result} /></div>}
      {!loading && !result && !error && <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 px-6 py-12 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-xl border border-slate-700 bg-slate-900 text-blue-300"><BrainCircuit size={23} /></div><h2 className="mt-4 text-base font-semibold text-white">Start with a question</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">Choose a framework or search across all available regulations. Answers are based on indexed source excerpts.</p></div>}
    </div>
  );
}
