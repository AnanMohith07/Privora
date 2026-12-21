import { useState, type FormEvent } from "react";
import { ArrowUpRight, ExternalLink, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { askRegulatoryQuestion, type RegulatoryAskResponse, type RegulatoryFramework } from "../services/regulatoryAssistantApi";
import "../styles/regulatory-library.css";

const frameworks: { code: RegulatoryFramework | "ALL"; label: string }[] = [
  { code: "ALL", label: "All indexed frameworks" },
  { code: "GDPR", label: "GDPR" },
  { code: "CCPA", label: "CCPA / CPRA" },
  { code: "DPDP", label: "DPDP Act" },
];

export default function RegulatoryLibrary() {
  const [framework, setFramework] = useState<RegulatoryFramework | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<RegulatoryAskResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedExcerpt, setSelectedExcerpt] = useState(0);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = query.trim();
    if (question.length < 8) { setError("Enter a search question with at least 8 characters."); return; }
    setLoading(true); setError(""); setResult(null);
    try { setResult(await askRegulatoryQuestion(question, framework === "ALL" ? null : framework)); setSelectedExcerpt(0); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Regulatory source retrieval failed."); }
    finally { setLoading(false); }
  }

  return <main className="library-page mx-auto w-full max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-10">
    <header className="library-intro"><p className="library-eyebrow">Regulatory knowledge / Library</p><h2 className="library-title">Regulatory library.</h2><p className="library-description">Explore indexed regulatory sources through Privora’s existing retrieval service. Results are source excerpts returned for your query, not complete legal documents.</p></header>
    <div className="library-assistant-link"><p>Use the assistant for an explanation of retrieved requirements.</p><Link to="/regulatory-assistant">Open Regulatory Assistant <ArrowUpRight size={14} aria-hidden="true" /></Link></div>
    <section className="library-workspace"><aside className="library-navigation"><p className="library-eyebrow">Framework filter</p><div role="group" aria-label="Regulatory framework">{frameworks.map((item) => <button type="button" key={item.code} aria-pressed={framework === item.code} onClick={() => { setFramework(item.code); setResult(null); }}>{item.label}</button>)}</div><p className="library-note">This page retrieves matching indexed excerpts. The API does not provide a complete document catalogue or document browsing.</p></aside>
      <section className="library-content"><form className="library-search" onSubmit={(event) => void search(event)}><label htmlFor="library-query">Search indexed regulatory material</label><div><input id="library-query" value={query} onChange={(event) => setQuery(event.target.value)} minLength={8} maxLength={2000} placeholder="Enter terms or describe a provision to find…" /><button type="submit" disabled={loading}><Search size={15} aria-hidden="true" />{loading ? "Searching…" : "Search excerpts"}</button></div><small>Search uses the existing retrieval endpoint and returns relevant indexed passages for the selected framework.</small></form>
        {error && <p className="library-error" role="alert">{error}</p>}
        {loading && <p className="library-state" role="status">Retrieving relevant indexed excerpts…</p>}
        {!loading && result && <div className="library-results"><div className="library-result-summary"><p className="library-eyebrow">Retrieved excerpts · {result.framework ?? "Multiple frameworks"}</p><h3>Search results</h3><p><span>Query</span>{query}</p><span>{result.source_excerpts.length} excerpts returned</span></div>{result.source_excerpts.length ? <div className="library-reader"><nav className="library-excerpt-list" aria-label="Retrieved excerpts">{result.source_excerpts.map((source, index) => <button type="button" key={`${source.document_key}:${source.provision_reference}:${index}`} aria-current={selectedExcerpt === index ? "true" : undefined} onClick={() => setSelectedExcerpt(index)}><span>{source.framework}</span><strong>{source.document_title}</strong><small>{source.provision_reference || "Provision unavailable"} · {source.version_label || "Version unavailable"}</small><em>{source.page_number === null ? "Page unavailable" : `Page ${source.page_number}`}</em></button>)}</nav>{result.source_excerpts[selectedExcerpt] && <article className="library-reading-panel"><p className="library-eyebrow">Retrieved excerpt · {selectedExcerpt + 1} of {result.source_excerpts.length}</p><h3>{result.source_excerpts[selectedExcerpt].document_title}</h3><div className="library-reading-meta"><span>{result.source_excerpts[selectedExcerpt].framework}</span><span>{result.source_excerpts[selectedExcerpt].version_label || "Version unavailable"}</span><span>{result.source_excerpts[selectedExcerpt].provision_reference || "Provision unavailable"}</span><span>{result.source_excerpts[selectedExcerpt].page_number === null ? "Page unavailable" : `Page ${result.source_excerpts[selectedExcerpt].page_number}`}</span></div><blockquote>{result.source_excerpts[selectedExcerpt].excerpt}</blockquote><p className="library-similarity">Retrieval similarity {Number.isFinite(result.source_excerpts[selectedExcerpt].similarity) ? result.source_excerpts[selectedExcerpt].similarity.toFixed(3) : "Unavailable"}</p><a href={result.source_excerpts[selectedExcerpt].source_url} target="_blank" rel="noreferrer">Open official source <ExternalLink size={13} aria-hidden="true" /></a><p className="library-excerpt-warning">Retrieved excerpt only. This view does not contain the complete legal document.</p></article>}</div> : <p className="library-state">No source excerpts were returned for this query.</p>}{result.citations.length > 0 && <section className="library-citations"><div className="library-section-head"><div><p className="library-eyebrow">References</p><h3>Citations returned</h3></div><span>{result.citations.length}</span></div><ul>{result.citations.map((citation, index) => <li key={`${citation.document_key}:${citation.provision_reference}:${index}`}><strong>{citation.framework} · {citation.document_title}</strong><span>{citation.version_label || "Version unavailable"} · {citation.provision_reference || "Provision unavailable"}{citation.page_number === null ? "" : ` · Page ${citation.page_number}`}</span><a href={citation.source_url} target="_blank" rel="noreferrer">Open source <ExternalLink size={12} aria-hidden="true" /></a></li>)}</ul></section>}<p className="library-disclaimer">{result.disclaimer}</p></div>}
        {!loading && !result && !error && <p className="library-state">Choose a framework and search to retrieve relevant excerpts from the indexed knowledge base.</p>}
      </section>
    </section>
  </main>;
}
