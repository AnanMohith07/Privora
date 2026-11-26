import type { ScanRequest, ScanResponse } from "../types/scan";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/+$/, "");

const SCAN_ENDPOINT = API_BASE_URL.endsWith("/api")
  ? `${API_BASE_URL}/scans`
  : `${API_BASE_URL}/api/scans`;

function getErrorDetail(payload: unknown): string | undefined {
  if (typeof payload !== "object" || payload === null || !("detail" in payload)) {
    return undefined;
  }

  const { detail } = payload;

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    const messages = detail.flatMap((item: unknown) => {
      if (
        typeof item === "object" &&
        item !== null &&
        "msg" in item &&
        typeof item.msg === "string"
      ) {
        return [item.msg];
      }

      return [];
    });

    if (messages.length > 0) {
      return messages.join("; ");
    }
  }

  return undefined;
}

export async function scanWebsite(
  request: ScanRequest
): Promise<ScanResponse> {
  let response: Response;

  try {
    response = await fetch(SCAN_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
    });
  } catch (error) {
    const reason = error instanceof Error ? ` ${error.message}` : "";
    throw new Error(
      `Could not reach the Privora backend at ${API_BASE_URL}.${reason}`,
      { cause: error }
    );
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }

  if (!response.ok) {
    const detail = getErrorDetail(payload);
    throw new Error(
      detail ??
        `Scan request failed with HTTP ${response.status} ${response.statusText}.`
    );
  }

  if (payload === undefined) {
    throw new Error("The Privora backend returned an invalid JSON response.");
  }

  return payload as ScanResponse;
}
