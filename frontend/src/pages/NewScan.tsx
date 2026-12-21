import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ScanSearch,
  Globe,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";
import { scanWebsite } from "../services/scanApi";
import {
  clearStoredScanResponse,
  saveScanResponse,
} from "../services/scanResultStorage";
import type { Regulation, ScanRequest } from "../types/scan";
import "../styles/new-scan.css";

const regulationOptions: Regulation[] = ["GDPR", "CCPA", "DPDP"];
const regulationDetails: Record<Regulation, { label: string; jurisdiction: string }> = {
  GDPR: { label: "GDPR", jurisdiction: "European Union" },
  CCPA: { label: "CCPA / CPRA", jurisdiction: "California, United States" },
  DPDP: { label: "DPDP Act", jurisdiction: "India" },
};

export default function NewScan() {
  const [searchParams] = useSearchParams();
  const [url, setUrl] = useState(() => searchParams.get("url") ?? "");
  const [regulations, setRegulations] = useState<Regulation[]>([
    "GDPR",
    "CCPA",
    "DPDP",
  ]);

  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const scanInProgress = useRef(false);
  const navigate = useNavigate();

  function toggleRegulation(regulation: Regulation) {
    setRegulations((previous) =>
      previous.includes(regulation)
        ? previous.filter((item) => item !== regulation)
        : [...previous, regulation]
    );
  }

  async function startScan() {
    if (scanInProgress.current) return;

    setError("");
    let normalizedWebsite: string;

    try {
      const website = new URL(url);

      if (!["http:", "https:"].includes(website.protocol)) {
        throw new Error("Invalid protocol");
      }
      normalizedWebsite = website.toString();
    } catch {
      setError("Please enter a valid website URL, including https://");
      return;
    }

    if (regulations.length === 0) {
      setError("Please select at least one regulation.");
      return;
    }

    const request: ScanRequest = {
      website_url: normalizedWebsite,
      regulations,
    };

    clearStoredScanResponse();
    scanInProgress.current = true;
    setScanning(true);

    try {
      const result = await scanWebsite(request);
      saveScanResponse(result);
      navigate("/scan/results", { state: result });
    } catch (scanError) {
      setError(
        scanError instanceof Error
          ? scanError.message
          : "The website scan could not be completed. Please try again."
      );
    } finally {
      scanInProgress.current = false;
      setScanning(false);
    }
  }

  return (
    <div className="new-scan-page mx-auto w-full max-w-6xl px-5 py-7 sm:px-8 lg:px-10 lg:py-10">
      <header className="new-scan-intro mb-8 border-b border-[var(--border)] pb-6 sm:mb-10 sm:pb-8">
        <p className="new-scan-eyebrow">Privacy operations / Website assessment</p>
        <h1 className="new-scan-title">New website scan.</h1>
        <p className="new-scan-description">
          Collect browser observations and selected regulatory indicators for review. Results are
          automated assessment signals, not legal advice or a guarantee of compliance.
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(15rem,0.75fr)] lg:gap-12">
        <section className="new-scan-form-panel border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 lg:p-8" aria-labelledby="scan-configuration-title">
          <div className="mb-7 flex items-start gap-3 border-b border-[var(--border)] pb-5">
            <ScanSearch className="mt-0.5 shrink-0 text-[var(--accent-warm)]" size={21} aria-hidden="true" />
            <div>
              <p className="new-scan-section-kicker">Assessment setup</p>
              <h2 id="scan-configuration-title" className="new-scan-section-title">Configure your scan</h2>
            </div>
          </div>

          <div className="space-y-7">
            <div>
              <label htmlFor="website-url" className="new-scan-field-label">Website URL</label>
              <p id="website-url-help" className="new-scan-field-help">Enter a public website address, including https://.</p>
              <div className="new-scan-url-field mt-2 flex items-center gap-3 border border-[var(--border-strong)] bg-[var(--background)] px-3.5 sm:px-4">
                <Globe className="shrink-0 text-[var(--text-muted)]" size={18} aria-hidden="true" />
                <input
                  id="website-url"
                  type="url"
                  placeholder="https://example.com"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  disabled={scanning}
                  aria-describedby="website-url-help"
                  className="min-w-0 flex-1 bg-transparent py-3.5 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] disabled:cursor-wait"
                />
              </div>
            </div>

            <fieldset className="min-w-0 border-0 p-0">
              <legend className="new-scan-field-label">Assessment frameworks</legend>
              <p className="new-scan-field-help mb-3">Choose one or more frameworks to include in the assessment.</p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {regulationOptions.map((regulation) => {
                  const selected = regulations.includes(regulation);
                  const details = regulationDetails[regulation];
                  return (
                    <label
                      key={regulation}
                      className={`new-scan-framework-option flex min-w-0 cursor-pointer items-start gap-2.5 border px-3 py-3 ${selected ? "is-selected" : ""} ${scanning ? "is-disabled" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleRegulation(regulation)}
                        disabled={scanning}
                        className="new-scan-checkbox mt-0.5 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="new-scan-framework-name block">{details.label}</span>
                        <span className="new-scan-framework-jurisdiction mt-1 block">{details.jurisdiction}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {error && (
              <p role="alert" className="new-scan-error border-l-2 px-3 py-2.5">
                {error}
              </p>
            )}

            <div className="flex flex-col items-start gap-3 border-t border-[var(--border)] pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="new-scan-action-note">The assessment opens when collection is complete.</p>
              <button
                type="button"
                onClick={() => void startScan()}
                disabled={scanning}
                className="new-scan-submit inline-flex w-full items-center justify-center gap-2 px-5 py-3 font-medium transition-colors disabled:cursor-wait disabled:opacity-60 sm:w-auto"
              >
                {scanning ? (
                  <>
                    <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />
                    Scanning…
                  </>
                ) : (
                  <>
                    <ShieldCheck size={17} aria-hidden="true" />
                    Start scan
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        <aside className="new-scan-context border-t border-b border-[var(--border)] py-5 lg:border-t-0 lg:py-1" aria-label="Scan information">
          <p className="new-scan-eyebrow">What to expect</p>
          <h2 className="new-scan-context-title">Start with observable evidence.</h2>
          <p className="new-scan-context-copy">
            Privora opens the site in a browser, records available privacy-related signals, and
            presents findings alongside the selected framework indicators.
          </p>
          <ol className="new-scan-scope mt-6">
            <li><span>01</span><div><strong>Browser observations</strong><small>Cookies, external requests, consent interfaces, and policy links.</small></div></li>
            <li><span>02</span><div><strong>Framework assessment</strong><small>Findings and suggested actions for the selected frameworks.</small></div></li>
            <li><span>03</span><div><strong>Review the evidence</strong><small>Automated indicators need context and human review.</small></div></li>
          </ol>
        </aside>
      </div>

      {scanning && (
        <section className="new-scan-progress mt-7 border border-[var(--border)] bg-[var(--surface)] px-5 py-5 sm:px-7" aria-labelledby="scan-progress-title">
          <div className="mb-4 flex items-center gap-2.5">
            <LoaderCircle size={17} className="animate-spin text-[var(--accent-warm)]" aria-hidden="true" />
            <h2 id="scan-progress-title" className="new-scan-progress-title">Scan in progress</h2>
          </div>
          <div role="status" aria-live="polite" className="new-scan-progress-status">
            Connecting to the website, launching the browser scan, and collecting website observations…
          </div>
        </section>
      )}
    </div>
  );
}
