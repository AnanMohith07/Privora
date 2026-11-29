import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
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

const regulationOptions: Regulation[] = ["GDPR", "CCPA", "DPDP"];

export default function NewScan() {
  const [url, setUrl] = useState("");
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
    <div className="p-6 lg:p-8 max-w-5xl mx-auto space-y-8">

      {/* Page Title */}
      <div>
        <h2 className="text-2xl font-semibold text-white">
          New Website Scan
        </h2>
        <p className="text-slate-400 mt-2">
          Collect browser observations only. This scan does not evaluate legal compliance.
        </p>
      </div>

      {/* Scan Configuration */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-7">

        <div className="flex items-center gap-3">
          <ScanSearch className="text-blue-400" size={25} />
          <h3 className="text-lg font-semibold text-white">
            Scan Configuration
          </h3>
        </div>

        {/* Website URL */}
        <div>
          <label
            htmlFor="website-url"
            className="block text-sm font-medium text-slate-300 mb-3"
          >
            Website URL
          </label>

          <div className="flex items-center gap-3 bg-slate-950 border border-slate-700 rounded-lg px-4">
            <Globe className="text-slate-500" size={20} />

            <input
              id="website-url"
              type="url"
              placeholder="https://example.com"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              disabled={scanning}
              className="w-full bg-transparent py-4 text-white outline-none placeholder:text-slate-600"
            />
          </div>
        </div>

        {/* Regulations */}
        <div>
          <p className="text-sm font-medium text-slate-300 mb-3">
            Select Compliance Regulations
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {regulationOptions.map((regulation) => (
              <label
                key={regulation}
                className="flex items-center gap-3 bg-slate-950 border border-slate-700 rounded-lg p-4 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={regulations.includes(regulation)}
                  onChange={() => toggleRegulation(regulation)}
                  disabled={scanning}
                  className="accent-blue-500"
                />

                <span className="text-sm text-slate-300">
                  {regulation}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        {/* Start Button */}
        <button
          type="button"
          onClick={() => void startScan()}
          disabled={scanning}
          className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-6 py-3 rounded-lg font-medium transition-colors"
        >
          {scanning ? (
            <>
              <LoaderCircle size={19} className="animate-spin" />
              Scanning...
            </>
          ) : (
            <>
              <ShieldCheck size={19} />
              Start Scan
            </>
          )}
        </button>
      </div>

      {/* Live Scan Status */}
      {scanning && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
          <h3 className="text-lg font-semibold text-white mb-5">
            Scan in Progress
          </h3>
          <div role="status" aria-live="polite" className="flex items-center gap-3">
            <LoaderCircle size={20} className="animate-spin text-blue-400" />
            <p className="text-sm text-slate-300">
              Connecting to website, launching browser scan, and collecting
              website observations...
            </p>
          </div>
        </div>
      )}

    </div>
  );
}
