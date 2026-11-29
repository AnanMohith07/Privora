import type { ScanRequest, ScanResponse } from "../types/scan";
import { apiRequest } from "./apiClient";

export async function scanWebsite(request: ScanRequest): Promise<ScanResponse> {
  return apiRequest<ScanResponse>("/api/scans", {
    method: "POST",
    body: JSON.stringify(request),
  }, true);
}
