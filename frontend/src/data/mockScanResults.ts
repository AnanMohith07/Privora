import type { ScanResult } from "../types/scan";

export const mockScanResult: ScanResult = {
  id: 1,

  website: "https://example.com",

  scanDate: "2026-10-19",

  overallScore: 72,

  riskLevel: "Medium",

  regulations: [
    {
      name: "GDPR",
      score: 68,
      status: "Needs Improvement",
    },
    {
      name: "CCPA",
      score: 79,
      status: "Needs Improvement",
    },
    {
      name: "DPDP",
      score: 71,
      status: "Needs Improvement",
    },
  ],

  statistics: {
    cookies: 14,
    trackers: 6,
    consentIssues: 3,
    policyIssues: 4,
  },

  findings: [
    {
      id: 1,
      title: "Analytics Tracking Before Consent",
      description:
        "Analytics tracking technologies were detected before the user provided consent.",
      severity: "High",
      regulation: "GDPR",
      recommendation:
        "Block non-essential analytics trackers until valid consent is obtained.",
    },

    {
      id: 2,
      title: "Reject Action Does Not Block Trackers",
      description:
        "Some tracking technologies continued operating after the user rejected optional cookies.",
      severity: "High",
      regulation: "GDPR",
      recommendation:
        "Ensure rejecting optional cookies prevents non-essential tracking.",
    },

    {
      id: 3,
      title: "Data Retention Period Not Disclosed",
      description:
        "The privacy policy does not clearly explain how long personal information is retained.",
      severity: "Medium",
      regulation: "GDPR",
      recommendation:
        "Specify retention periods or the criteria used to determine them.",
    },

    {
      id: 4,
      title: "Incomplete Privacy Contact Information",
      description:
        "The privacy policy provides insufficient contact information for privacy-related requests.",
      severity: "Low",
      regulation: "GDPR",
      recommendation:
        "Provide appropriate contact information for privacy-related inquiries.",
    },
  ],
};