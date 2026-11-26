import type {
  CookieCategory,
  CookieClassification,
  CookieObservation,
  ConsentAnalysis,
  ConsentControlKind,
  ConsentDetectionStatus,
  ConsentVerification,
  ComplianceAssessment,
  PrivacyPolicyAnalysis,
  PrivacyPolicyExtractionStatus,
  PrivacyPolicyTopicStatus,
  ScanResponse,
  ThirdPartyDomainAnalysis,
  ThirdPartyDomainCategory,
} from "../types/scan";

export const SCAN_RESULT_STORAGE_KEY = "privora.scanResponse.v1";
export const SCAN_HISTORY_STORAGE_KEY = "privora.scanHistory.v1";

export interface StoredScanEntry {
  completed_at: string;
  response: ScanResponse;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const COOKIE_CATEGORIES: CookieCategory[] = [
  "Strictly Necessary",
  "Analytics",
  "Advertising / Marketing",
  "Functional",
  "Unknown / Unclassified",
];

const THIRD_PARTY_CATEGORIES: ThirdPartyDomainCategory[] = [
  "Analytics",
  "Advertising / Marketing",
  "Tag Management",
  "Social Media Integration",
  "Content Delivery Network",
  "Unknown / Unclassified",
];

const CONSENT_STATUSES: ConsentDetectionStatus[] = [
  "detected",
  "not_detected",
  "uncertain",
  "unavailable",
];
const CONSENT_CONTROL_KINDS: ConsentControlKind[] = [
  "accept",
  "reject",
  "preferences",
  "settings_link",
];
const POLICY_EXTRACTION_STATUSES: PrivacyPolicyExtractionStatus[] = [
  "extracted", "not_found", "blocked", "inaccessible", "empty", "unavailable",
];
const POLICY_TOPIC_STATUSES: PrivacyPolicyTopicStatus[] = [
  "identified", "not_identified", "uncertain", "unavailable",
];

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isConsentAnalysis(value: unknown): value is ConsentAnalysis {
  return (
    isRecord(value) &&
    CONSENT_STATUSES.includes(value.interface_detected as ConsentDetectionStatus) &&
    (value.interface_type === null ||
      value.interface_type === "dialog" ||
      value.interface_type === "banner" ||
      value.interface_type === "other") &&
    (typeof value.accept_option === "boolean" || value.accept_option === null) &&
    (typeof value.reject_option === "boolean" || value.reject_option === null) &&
    (typeof value.preferences_option === "boolean" || value.preferences_option === null) &&
    (typeof value.settings_link === "boolean" || value.settings_link === null) &&
    Array.isArray(value.detected_controls) &&
    value.detected_controls.every(
      (control) =>
        isRecord(control) &&
        CONSENT_CONTROL_KINDS.includes(control.kind as ConsentControlKind) &&
        typeof control.label === "string" &&
        (typeof control.role === "string" || control.role === null) &&
        (typeof control.href === "string" || control.href === null) &&
        isStringArray(control.evidence)
    ) &&
    isStringArray(value.evidence) &&
    isStringArray(value.limitations)
  );
}

function isConsentVerification(value: unknown): value is ConsentVerification {
  if (!isRecord(value) || !isRecord(value.experiments) || !Array.isArray(value.findings) || !Array.isArray(value.limitations)) return false;
  const experiments = value.experiments as Record<string, unknown>;
  const runs = ["baseline", "accepted", "rejected"] as const;
  return (value.status === "completed" || value.status === "partial") &&
    runs.every((name) => {
      const run = experiments[name];
      return isRecord(run) && (run.status === "completed" || run.status === "failed") &&
        typeof run.choice_result === "string" && Array.isArray(run.cookies) &&
        Array.isArray(run.third_party_domains) && typeof run.choice === "string";
    }) && value.findings.every((finding) => isRecord(finding) && typeof finding.behavior === "string" && Array.isArray(finding.evidence));
}

function isComplianceAssessment(value: unknown): value is ComplianceAssessment {
  return isRecord(value) && typeof value.assessment_scope === "string" &&
    isRecord(value.framework_summaries) && Array.isArray(value.findings) &&
    isRecord(value.scores) && isRecord(value.risk_distribution) &&
    typeof value.scoring_method === "string" && Array.isArray(value.recommendations) &&
    value.findings.every((finding) => isRecord(finding) &&
      typeof finding.rule_id === "string" && typeof finding.framework === "string" &&
      typeof finding.reference === "string" && typeof finding.requirement === "string" &&
      ["compliant", "potential_issue", "non_compliant", "inconclusive"].includes(String(finding.status)) &&
      Array.isArray(finding.evidence) && typeof finding.explanation === "string" &&
      typeof finding.recommended_action === "string" && Array.isArray(finding.missing_evidence)) &&
    Array.isArray(value.limitations) && value.limitations.every((item) => typeof item === "string");
}

function isPrivacyPolicyAnalysis(value: unknown): value is PrivacyPolicyAnalysis {
  const summary = isRecord(value) && isRecord(value.summary) ? value.summary : null;
  return isRecord(value) &&
    isRecord(value.extraction) &&
    (typeof value.extraction.policy_url === "string" || value.extraction.policy_url === null) &&
    (typeof value.extraction.title === "string" || value.extraction.title === null) &&
    typeof value.extraction.status === "string" && POLICY_EXTRACTION_STATUSES.includes(value.extraction.status as PrivacyPolicyExtractionStatus) &&
    (typeof value.extraction.text_excerpt === "string" || value.extraction.text_excerpt === null) &&
    isStringArray(value.extraction.limitations) &&
    Array.isArray(value.topics) && value.topics.every((topic) => isRecord(topic) &&
      typeof topic.topic === "string" && typeof topic.status === "string" &&
      POLICY_TOPIC_STATUSES.includes(topic.status as PrivacyPolicyTopicStatus) &&
      typeof topic.explanation === "string" && isStringArray(topic.evidence)) &&
    (value.disclosures === undefined || (Array.isArray(value.disclosures) && value.disclosures.every((item) => isRecord(item) && typeof item.name === "string" && typeof item.status === "string" && isStringArray(item.evidence)))) &&
    (value.sections === undefined || (Array.isArray(value.sections) && value.sections.every((item) => isRecord(item) && typeof item.title === "string" && isStringArray(item.evidence)))) &&
    (value.quality_findings === undefined || Array.isArray(value.quality_findings)) &&
    summary !== null &&
    ["identified", "not_identified", "uncertain", "unavailable"].every((key) => Number.isInteger(summary[key])) &&
    isStringArray(value.limitations);
}

function isThirdPartyDomainAnalysis(value: unknown): value is ThirdPartyDomainAnalysis {
  return (
    isRecord(value) &&
    (typeof value.domain === "string" || value.domain === null) &&
    THIRD_PARTY_CATEGORIES.includes(value.category as ThirdPartyDomainCategory) &&
    (typeof value.service_name === "string" || value.service_name === null) &&
    (typeof value.matched_rule_id === "string" || value.matched_rule_id === null) &&
    typeof value.explanation === "string" &&
    (typeof value.source_reference === "string" || value.source_reference === null) &&
    (value.confidence === undefined || value.confidence === "rule_match" || value.confidence === "unknown") &&
    (value.evidence === undefined || (Array.isArray(value.evidence) && value.evidence.every((entry) => typeof entry === "string")))
  );
}

function isCookieClassification(value: unknown): value is CookieClassification {
  return (
    isRecord(value) &&
    COOKIE_CATEGORIES.includes(value.category as CookieCategory) &&
    (typeof value.matched_rule_id === "string" || value.matched_rule_id === null) &&
    typeof value.explanation === "string" &&
    (typeof value.source_reference === "string" || value.source_reference === null)
  );
}

function isCookieObservation(value: unknown): value is CookieObservation {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.domain === "string" &&
    (value.path === undefined || typeof value.path === "string") &&
    (value.first_party === undefined || typeof value.first_party === "boolean") &&
    typeof value.secure === "boolean" &&
    typeof value.httpOnly === "boolean" &&
    (typeof value.sameSite === "string" || value.sameSite === null) &&
    typeof value.expires === "number" &&
    Number.isFinite(value.expires) &&
    (value.classification === undefined || isCookieClassification(value.classification))
  );
}

export function isScanResponse(value: unknown): value is ScanResponse {
  return (
    isRecord(value) &&
    typeof value.website === "string" &&
    typeof value.title === "string" &&
    (typeof value.meta_description === "string" ||
      value.meta_description === null) &&
    Array.isArray(value.cookies) &&
    value.cookies.every(isCookieObservation) &&
    Number.isInteger(value.cookie_count) &&
    value.cookie_count === value.cookies.length &&
    Array.isArray(value.third_party_domains) &&
    value.third_party_domains.every((domain) => typeof domain === "string") &&
    Number.isInteger(value.third_party_domain_count) &&
    value.third_party_domain_count === value.third_party_domains.length &&
    (value.third_party_domain_analysis === undefined ||
      (Array.isArray(value.third_party_domain_analysis) &&
        value.third_party_domain_analysis.every(isThirdPartyDomainAnalysis))) &&
    (value.consent_analysis === undefined || isConsentAnalysis(value.consent_analysis)) &&
    (value.consent_verification === undefined || isConsentVerification(value.consent_verification)) &&
    (value.privacy_policy_analysis === undefined || isPrivacyPolicyAnalysis(value.privacy_policy_analysis)) &&
    (value.compliance_assessment === undefined || isComplianceAssessment(value.compliance_assessment)) &&
    Array.isArray(value.privacy_policy_links) &&
    value.privacy_policy_links.every((link) => typeof link === "string") &&
    Number.isInteger(value.network_request_count) &&
    value.status === "completed"
  );
}

export function clearStoredScanResponse(): void {
  try {
    window.sessionStorage.removeItem(SCAN_RESULT_STORAGE_KEY);
  } catch {
    // Storage may be unavailable; scanning should still be allowed.
  }
}

export function saveScanResponse(response: ScanResponse): void {
  try {
    window.sessionStorage.setItem(
      SCAN_RESULT_STORAGE_KEY,
      JSON.stringify(response)
    );
    const previous = readScanHistory();
    previous.unshift({ completed_at: new Date().toISOString(), response });
    window.sessionStorage.setItem(SCAN_HISTORY_STORAGE_KEY, JSON.stringify(previous.slice(0, 50)));
  } catch {
    // Navigation state still carries the response if storage is unavailable.
  }
}

export function readScanHistory(): StoredScanEntry[] {
  try {
    const raw = window.sessionStorage.getItem(SCAN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is StoredScanEntry => isRecord(entry) &&
      typeof entry.completed_at === "string" && isScanResponse(entry.response)).slice(0, 50);
  } catch {
    return [];
  }
}

export function readStoredScanResponse(): ScanResponse | null {
  let storedValue: string | null;

  try {
    storedValue = window.sessionStorage.getItem(SCAN_RESULT_STORAGE_KEY);
  } catch {
    return null;
  }

  if (storedValue === null) return null;

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(storedValue);
  } catch {
    clearStoredScanResponse();
    return null;
  }

  if (isScanResponse(parsedValue)) return parsedValue;

  clearStoredScanResponse();
  return null;
}
