import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ScanSearch,
  Globe,
  ShieldCheck,
  CheckCircle,
  LoaderCircle,
} from "lucide-react";

const scanSteps = [
  "Connecting to website",
  "Analyzing cookies and trackers",
  "Checking consent mechanisms",
  "Analyzing privacy policy",
  "Evaluating compliance rules",
];

export default function NewScan() {
  const [url, setUrl] = useState("");
  const [regulations, setRegulations] = useState<string[]>([
    "GDPR",
    "CCPA",
    "DPDP",
  ]);

  const [scanning, setScanning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  function toggleRegulation(regulation: string) {
    setRegulations((previous) =>
      previous.includes(regulation)
        ? previous.filter((item) => item !== regulation)
        : [...previous, regulation]
    );
  }

  function startScan() {
    setError("");

    try {
      const website = new URL(url);

      if (!["http:", "https:"].includes(website.protocol)) {
        throw new Error("Invalid protocol");
      }
    } catch {
      setError("Please enter a valid website URL, including https://");
      return;
    }

    if (regulations.length === 0) {
      setError("Please select at least one regulation.");
      return;
    }

    setCompleted(false);
    setProgress(0);
    setScanning(true);
  }

  useEffect(() => {
    if (!scanning) return;

    const interval = window.setInterval(() => {
      setProgress((previous) => Math.min(previous + 1, scanSteps.length));
    }, 1200);

    return () => window.clearInterval(interval);
  }, [scanning]);

  useEffect(() => {
    if (scanning && progress === scanSteps.length) {
      setScanning(false);
      setCompleted(true);
    }
  }, [progress, scanning]);

  return (
    <div className="p-6 lg:p-8 max-w-5xl mx-auto space-y-8">

      {/* Page Title */}
      <div>
        <h2 className="text-2xl font-semibold text-white">
          New Website Scan
        </h2>
        <p className="text-slate-400 mt-2">
          Assess your website against privacy regulations.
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
            {["GDPR", "CCPA", "DPDP"].map((regulation) => (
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
          onClick={startScan}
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

      {/* Scan Progress */}
      {(scanning || completed) && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
          <h3 className="text-lg font-semibold text-white mb-5">
            Scan Progress
          </h3>

          <div className="w-full bg-slate-800 h-2 rounded-full mb-6">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all duration-500"
              style={{
                width: `${(progress / scanSteps.length) * 100}%`,
              }}
            />
          </div>

          <div className="space-y-4">
            {scanSteps.map((step, index) => (
              <div key={step} className="flex items-center gap-3">
                {progress > index ? (
                  <CheckCircle size={19} className="text-green-400" />
                ) : (
                  <div className="w-5 h-5 rounded-full border border-slate-600" />
                )}

                <span
                  className={
                    progress > index
                      ? "text-slate-200"
                      : "text-slate-500"
                  }
                >
                  {step}
                </span>
              </div>
            ))}
          </div>

          {completed && (
            <div className="mt-6 p-4 rounded-lg bg-green-500/10 border border-green-500/20">

                <p role="status" className="text-green-400 font-medium">
                Demo scan completed successfully!
                </p>

                <p className="text-sm text-slate-400 mt-1">
                No live website assessment was performed.
                </p>

                <button
                  onClick={() =>
                    navigate("/scan/results", {
                      state: {
                        website: url,
                        regulations: regulations,
                      },
                    })
                  }
                  className="mt-4 bg-green-600 hover:bg-green-700 text-white px-5 py-2 rounded-lg text-sm font-medium"
                >
                  View Demo Results
                </button>

            </div>
            )}
        </div>
      )}

    </div>
  );
}