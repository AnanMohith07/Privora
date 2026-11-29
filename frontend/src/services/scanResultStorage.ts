import type { ScanResponse } from "../types/scan";
import { isScanResponse } from "./scanResponseValidation";

export { isScanResponse } from "./scanResponseValidation";
export const SCAN_RESULT_STORAGE_KEY = "privora.scanResponse.v1";
export const SCAN_HISTORY_STORAGE_KEY = "privora.scanHistory.v1";

export interface StoredScanEntry {
  completed_at: string;
  response: ScanResponse;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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