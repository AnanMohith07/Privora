export * from './scan/observations';
export * from './scan/assessment';
export interface RegulationResult {
  name: "GDPR" | "CCPA" | "DPDP";
  score: number;
  status: string;
}

export interface ComplianceFinding {
  id: number;
  title: string;
  description: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  regulation: string;
  recommendation: string;
}

export interface ScanResult {
  id: number;
  website: string;
  scanDate: string;

  overallScore: number;
  riskLevel: string;

  regulations: RegulationResult[];

  statistics: {
    cookies: number;
    trackers: number;
    consentIssues: number;
    policyIssues: number;
  };

  findings: ComplianceFinding[];
}