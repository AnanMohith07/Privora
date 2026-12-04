export interface RegulatoryAssessmentFinding {
  rule_id: string;
  framework: string;
  reference: string;
  requirement: string;
  status: "compliant" | "potential_issue" | "non_compliant" | "inconclusive";
  risk_level: "low" | "medium" | "high" | "critical" | "undetermined";
  evidence: string[];
  explanation: string;
  recommended_action: string;
  confidence: "low" | "medium" | "high";
  applicability: string;
  missing_evidence: string[];
  evidence_kind: string;
}

export interface ComplianceAssessment {
  assessment_scope: string;
  framework_summaries: Record<string, Record<string, number>>;
  scores: Record<string, { score: number | null; assessed_requirements: number; excluded_inconclusive?: number; excluded_unknown_applicability?: number; calculation: string }>;
  scoring_assessment?: { overall?: { risk_level?: string; compliance_score?: number | null }; frameworks?: Record<string, { risk_level?: string; compliance_score?: number | null }> };
  risk_distribution: Record<"critical" | "high" | "medium" | "low", number>;
  scoring_method: string;
  recommendations: ComplianceRecommendation[];
  findings: RegulatoryAssessmentFinding[];
  limitations: string[];
}

export interface ComplianceRecommendation {
  id: string;
  title: string;
  description: string;
  corrective_action: string;
  framework: string;
  provisions: string[];
  related_finding_ids: string[];
  priority: "urgent" | "normal";
  risk_level: string;
  implementation_guidance: string;
  source: string;
}
