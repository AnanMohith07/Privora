import { useState, type FormEvent } from "react";
import { ArrowUpRight, CheckCircle2, ChevronDown, ExternalLink, FileText, LoaderCircle, Scale } from "lucide-react";
import { ApiError } from "../services/apiClient";
import { askRegulatoryQuestion, type RegulatoryAskResponse, type RegulatoryFramework } from "../services/regulatoryAssistantApi";
import "../styles/regulatory-assistant.css";

type FrameworkSelection = RegulatoryFramework | "ALL";
const frameworkNames: Record<RegulatoryFramework, string> = { GDPR: "General Data Protection Regulation", CCPA: "California Consumer Privacy Act", DPDP: "Digital Personal Data Protection Act" };
const examples = ["What rights do individuals have under this regulation?", "What should a privacy notice explain about data sharing?", "How are consent and withdrawal addressed?"];

function getErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Your session has expired. Sign in again to use the assistant.";
    if (error.status === 503 || error.status === 502) return "The explanation service is temporarily unavailable. Please try again shortly.";
    if (error.status === 422) return "Check your question and framework, then try again.";
    return error.message;
  }
  return error instanceof Error ? error.message : "We could not get an answer. Please try again.";
}

function answerSections(answer: string) {
  const sections: Record<string, string> = {};
  const pattern = /^(?:#{1,4}\s*)?(Applicable regulation and provision|What the text requires|Simple explanation|Caveats)\s*$/gim;
  const headings = [...answer.matchAll(pattern)];
  for (const [index, heading] of headings.entries()) {
    const name = heading[1]?.trim().toLowerCase();
    if (!name || heading.index === undefined) continue;
    const start = heading.index + heading[0].length;
    sections[name] = answer.slice(start, headings[index + 1]?.index ?? answer.length).trim();
  }
  return sections;
}

function AnswerText({ text }: { text: string }) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  return <div className="assistant-answer-text">{lines.map((line, index) => {
    const bullet = /^[-*]\s+/.test(line);
    return bullet ? <p className="assistant-answer-bullet" key={`${index}-${line}`}><span aria-hidden="true" />{line.replace(/^[-*]\s+/, "")}</p> : <p key={`${index}-${line}`}>{line}</p>;
  })}</div>;
}

function SourceCard({ source }: { source: RegulatoryAskResponse["source_excerpts"][number] }) {
  return <article className="assistant-source"><div className="assistant-source-head"><div><p className="assistant-source-framework">{source.framework}</p><h4>{source.document_title}</h4><p className="assistant-source-meta"><span>{source.version_label || "Version unavailable"}</span><span>{source.provision_reference || "Provision unavailable"}</span><span>{source.page_number === null ? "Page unavailable" : `Page ${source.page_number}`}</span></p></div><a href={source.source_url} target="_blank" rel="noreferrer">Official source <ExternalLink size={13} aria-hidden="true" /></a></div><details><summary><span><FileText size={14} aria-hidden="true" /> Retrieved legal excerpt</span><ChevronDown size={15} aria-hidden="true" /></summary><blockquote>{source.excerpt}</blockquote></details></article>;
}

function AnswerPanel({ result }: { result: RegulatoryAskResponse }) {
  const sections = answerSections(result.answer);
  const simpleExplanation = sections["simple explanation"] ?? result.answer;
  const legalDetails = sections["what the text requires"];
  const provisions = sections["applicable regulation and provision"];
  const caveats = sections.caveats;
  return <section className="assistant-result" aria-live="polite">
    <article className="assistant-explanation"><p className="assistant-eyebrow">Assistant explanation</p><h3>Interpretation</h3><AnswerText text={simpleExplanation} /></article>
    {(legalDetails || provisions || caveats) && <section className="assistant-detail-sections">{provisions && <article><p className="assistant-eyebrow">Retrieved context</p><h3>Applicable regulation and provision</h3><AnswerText text={provisions} /></article>}{legalDetails && <article><p className="assistant-eyebrow">Assistant explanation</p><h3>What the text requires</h3><AnswerText text={legalDetails} /></article>}{caveats && <article><p className="assistant-eyebrow">Qualification</p><h3>Caveats</h3><AnswerText text={caveats} /></article>}</section>}
    <section className="assistant-sources"><div className="assistant-section-head"><div><p className="assistant-eyebrow">Retrieved material</p><h3>Source excerpts</h3><p>These excerpts ground the explanation. They are not a complete copy of the source documents.</p></div><span>{result.source_excerpts.length} {result.source_excerpts.length === 1 ? "excerpt" : "excerpts"}</span></div>{result.source_excerpts.length ? <div className="assistant-source-list">{result.source_excerpts.map((source, index) => <SourceCard key={`${source.document_key}-${source.provision_reference}-${source.page_number ?? "na"}-${index}`} source={source} />)}</div> : <p className="assistant-empty">No source excerpts were returned for this question.</p>}</section>
    {result.citations.length > 0 && <section className="assistant-citations"><p className="assistant-eyebrow">References</p><h3>Citations</h3><ul>{result.citations.map((citation, index) => <li key={`${citation.document_key}-${citation.provision_reference}-${index}`}><strong>{citation.framework} · {citation.document_title}</strong><span>{citation.version_label} · {citation.provision_reference}{citation.page_number === null ? "" : ` · Page ${citation.page_number}`}</span><a href={citation.source_url} target="_blank" rel="noreferrer">Open source <ExternalLink size={12} aria-hidden="true" /></a></li>)}</ul></section>}
    <p className="assistant-disclaimer"><CheckCircle2 size={14} aria-hidden="true" />{result.disclaimer}</p>
  </section>;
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
    setLoading(true); setError(""); setResult(null); setSubmittedQuestion(cleanQuestion);
    try { setResult(await askRegulatoryQuestion(cleanQuestion, framework === "ALL" ? null : framework)); }
    catch (cause) { setError(getErrorMessage(cause)); }
    finally { setLoading(false); }
  }

  return <main className="assistant-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="assistant-intro"><p className="assistant-eyebrow">Regulatory intelligence / Research</p><h2 className="assistant-title">Regulatory assistant.</h2><p className="assistant-description">Ask a question about privacy requirements and review an explanation alongside the indexed legal excerpts it references.</p><div className="assistant-supported" aria-label="Supported frameworks">{(["GDPR", "CCPA", "DPDP"] as const).map((code) => <span key={code} title={frameworkNames[code]}>{code === "CCPA" ? "CCPA / CPRA" : code === "DPDP" ? "DPDP Act" : code}</span>)}</div></header>
    <div className="assistant-workspace"><section className="assistant-research"><form className="assistant-form" onSubmit={(event) => void handleSubmit(event)}><div className="assistant-form-top"><label htmlFor="regulatory-framework">Framework<select id="regulatory-framework" value={framework} onChange={(event) => { setFramework(event.target.value as FrameworkSelection); setError(""); }}><option value="ALL">All available frameworks</option><option value="GDPR">GDPR</option><option value="CCPA">CCPA / CPRA</option><option value="DPDP">DPDP Act</option></select></label><p>Answers cite retrieved provisions and source pages when available.</p></div><label className="assistant-question-label" htmlFor="regulatory-question">Research question</label><textarea id="regulatory-question" value={question} onChange={(event) => { setQuestion(event.target.value); if (error) setError(""); }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} maxLength={2000} rows={4} placeholder="Ask about a privacy regulation, right or obligation…" /><div className="assistant-form-footer"><p>Enter to research · Shift + Enter for a new line <span>{question.length}/2000</span></p><button type="submit" disabled={loading}>{loading ? <><LoaderCircle className="assistant-spin" size={15} /> Searching</> : <>Research question <ArrowUpRight size={15} aria-hidden="true" /></>}</button></div>{error && <p className="assistant-error" role="alert">{error}</p>}</form>
      <aside className="assistant-prompts"><p className="assistant-eyebrow">Research prompts</p><h3>Explore a topic</h3><ul>{examples.map((example) => <li key={example}><button type="button" onClick={() => { setQuestion(example); setError(""); }}>{example}<ArrowUpRight size={14} aria-hidden="true" /></button></li>)}</ul></aside></section>
    {loading && <div className="assistant-loading" role="status"><LoaderCircle className="assistant-spin" size={18} />Retrieving relevant sources and preparing an explanation…</div>}
    {!loading && result && <section className="assistant-conversation"><header><p className="assistant-eyebrow">Research response · {result.framework || (framework === "ALL" ? "All frameworks" : framework)}</p><h3>Question</h3><p>{submittedQuestion}</p></header><AnswerPanel result={result} /></section>}
    {!loading && !result && !error && <section className="assistant-empty-state"><Scale size={18} aria-hidden="true" /><div><h3>Start a research question</h3><p>Select a framework or search across all available regulations. Answers rely on indexed source excerpts and may not cover every legal interpretation.</p></div></section>}
    </div>
  </main>;
}
