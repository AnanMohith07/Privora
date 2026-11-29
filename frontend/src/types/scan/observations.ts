export type Regulation = "GDPR" | "CCPA" | "DPDP";

export interface ScanRequest {
  website_url: string;
  regulations: Regulation[];
}

export type CookieCategory =
  | "Strictly Necessary"
  | "Analytics"
  | "Advertising / Marketing"
  | "Functional"
  | "Unknown / Unclassified";

export interface CookieClassification {
  category: CookieCategory;
  matched_rule_id: string | null;
  explanation: string;
  source_reference: string | null;
  confidence?: "rule_match" | "unknown";
  evidence?: string[];
}

export interface CookieObservation {
  name: string;
  domain: string;
  path?: string;
  first_party?: boolean;
  secure: boolean;
  httpOnly: boolean;
  sameSite: string | null;
  expires: number;
  /** Optional for compatibility with scan responses saved before classification. */
  classification?: CookieClassification;
}

export type ThirdPartyDomainCategory =
  | "Analytics"
  | "Advertising / Marketing"
  | "Tag Management"
  | "Social Media Integration"
  | "Content Delivery Network"
  | "Unknown / Unclassified";

export interface ThirdPartyDomainAnalysis {
  domain: string | null;
  category: ThirdPartyDomainCategory;
  service_name: string | null;
  matched_rule_id: string | null;
  explanation: string;
  source_reference: string | null;
}

export type ConsentDetectionStatus =
  | "detected"
  | "not_detected"
  | "uncertain"
  | "unavailable";

export type ConsentControlKind =
  | "accept"
  | "reject"
  | "preferences"
  | "settings_link";

export interface ConsentControlObservation {
  kind: ConsentControlKind;
  label: string;
  role: string | null;
  href: string | null;
  evidence: string[];
}

export interface ConsentAnalysis {
  interface_detected: ConsentDetectionStatus;
  interface_type: "dialog" | "banner" | "other" | null;
  accept_option: boolean | null;
  reject_option: boolean | null;
  preferences_option: boolean | null;
  settings_link: boolean | null;
  detected_controls: ConsentControlObservation[];
  evidence: string[];
  limitations: string[];
}

export interface ConsentExperiment {
  status: "completed" | "failed";
  choice: "none" | "accept" | "reject";
  choice_result: string;
  control_label: string | null;
  cookies: string[];
  third_party_domains: string[];
  limitation?: string;
}

export interface ConsentBehaviorFinding {
  behavior: string;
  choice?: string;
  evidence: string[];
}

export interface ConsentVerification {
  status: "completed" | "partial";
  experiments: Record<"baseline" | "accepted" | "rejected", ConsentExperiment>;
  findings: ConsentBehaviorFinding[];
  limitations: string[];
}

export type PrivacyPolicyExtractionStatus =
  | "extracted"
  | "not_found"
  | "blocked"
  | "inaccessible"
  | "empty"
  | "unavailable";

export type PrivacyPolicyTopicStatus =
  | "identified"
  | "not_identified"
  | "uncertain"
  | "unavailable";

export interface PrivacyPolicyExtraction {
  policy_url: string | null;
  title: string | null;
  status: PrivacyPolicyExtractionStatus;
  text_excerpt: string | null;
  limitations: string[];
}

export interface PrivacyPolicyTopic {
  topic: string;
  status: PrivacyPolicyTopicStatus;
  explanation: string;
  evidence: string[];
  section?: string | null;
  confidence?: "low" | "medium" | "high";
  basis?: string;
}

export interface PrivacyPolicyDisclosure {
  name: string;
  status: "explicitly_disclosed" | "vague" | "not_identified";
  value: string | string[] | null;
  section: string | null;
  evidence: string[];
  confidence: "low" | "medium" | "high";
  basis: string;
}

export interface PrivacyPolicyQualityFinding {
  kind: string;
  topic: string;
  section: string | null;
  explanation: string;
  evidence: string[];
  confidence: "low" | "medium" | "high";
}

export interface PrivacyPolicyAnalysis {
  extraction: PrivacyPolicyExtraction;
  topics: PrivacyPolicyTopic[];
  summary: {
    identified: number;
    not_identified: number;
    uncertain: number;
    unavailable: number;
  };
  limitations: string[];
  sections?: { title: string; evidence: string[] }[];
  disclosures?: PrivacyPolicyDisclosure[];
  quality_findings?: PrivacyPolicyQualityFinding[];
  completeness?: { identified: number; vague: number; not_identified: number; coverage: number | null; note: string };
}

export interface ScanResponse {
  website: string;
  title: string;
  meta_description: string | null;
  cookies: CookieObservation[];
  cookie_count: number;
  third_party_domains: string[];
  third_party_domain_count: number;
  third_party_requests?: { domain: string; resource_type: string }[];
  /** Optional for compatibility with scans saved before service analysis existed. */
  third_party_domain_analysis?: ThirdPartyDomainAnalysis[];
  /** Optional for compatibility with scans saved before consent analysis existed. */
  consent_analysis?: ConsentAnalysis;
  consent_verification?: ConsentVerification;
  privacy_policy_links: string[];
  /** Optional for compatibility with scans saved before policy analysis existed. */
  privacy_policy_analysis?: PrivacyPolicyAnalysis;
  compliance_assessment?: ComplianceAssessment;
  network_request_count: number;
  status: "completed";
}

import type { ComplianceAssessment } from './assessment';
