import { apiRequest } from "./apiClient";

export type RegulatoryFramework = "GDPR" | "CCPA" | "DPDP";

export interface RegulatoryCitation {
  framework: string;
  document_title: string;
  document_key: string;
  source_url: string;
  version_label: string;
  provision_reference: string;
  page_number: number | null;
}

export interface RegulatorySourceExcerpt extends RegulatoryCitation {
  excerpt: string;
  similarity: number;
}

export interface RegulatoryAskResponse {
  answer: string;
  framework: string | null;
  relevant_provisions: string[];
  citations: RegulatoryCitation[];
  source_excerpts: RegulatorySourceExcerpt[];
  sufficient_information: boolean;
  disclaimer: string;
}

export async function askRegulatoryQuestion(
  question: string,
  framework: RegulatoryFramework | null,
): Promise<RegulatoryAskResponse> {
  return apiRequest<RegulatoryAskResponse>(
    "/api/regulatory/ask",
    {
      method: "POST",
      body: JSON.stringify({ question, framework }),
    },
    true,
  );
}
