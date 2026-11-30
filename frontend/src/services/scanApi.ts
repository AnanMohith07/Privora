import type { ScanRequest, ScanResponse } from "../types/scan";
import { apiRequest } from "./apiClient";

export interface ScanRecord {
  id: string;
  website_url: string;
  status: string;
  compliance_score: number | null;
  risk_level: string;
  created_at: string;
  completed_at: string | null;
  has_result: boolean;
}

export interface ScanDetail extends ScanRecord {
  result_data: ScanResponse | null;
}

export const SCAN_RECORDS_CHANGED_EVENT = "privora:scans-changed";

export async function scanWebsite(request: ScanRequest): Promise<ScanResponse> {
  const result = await apiRequest<ScanResponse>("/api/scans", {
    method: "POST",
    body: JSON.stringify(request),
  }, true);
  window.dispatchEvent(new Event(SCAN_RECORDS_CHANGED_EVENT));
  return result;
}

export const getScans = () => apiRequest<ScanRecord[]>("/api/scans", { method: "GET" }, true);
export const getScan = (id: string) => apiRequest<ScanDetail>(`/api/scans/${encodeURIComponent(id)}`, { method: "GET" }, true);
export async function deleteScan(id: string): Promise<void> {
  await apiRequest<void>(`/api/scans/${encodeURIComponent(id)}`, { method: "DELETE" }, true);
  window.dispatchEvent(new Event(SCAN_RECORDS_CHANGED_EVENT));
}
