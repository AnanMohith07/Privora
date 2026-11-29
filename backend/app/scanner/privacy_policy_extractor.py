"""Bounded extraction of detected privacy policy pages using an existing context."""

from urllib.parse import urljoin

from app.scanner.url_safety import validate_public_http_url

MAX_POLICY_LINKS = 2
MAX_EXTRACTED_CHARACTERS = 12_000
MAX_RESPONSE_EXCERPT_CHARACTERS = 2_000
NAVIGATION_TIMEOUT_MS = 8_000
MAX_POLICY_RESPONSE_BYTES = 2_000_000

_EXTRACT_MAIN_TEXT = """() => {
  const clean = (node) => {
    const clone = node.cloneNode(true);
    clone.querySelectorAll('script, style, noscript, nav, header, footer, aside, [role="navigation"], [aria-hidden="true"]').forEach((item) => item.remove());
    return (clone.innerText || clone.textContent || '').replace(/\\s+/g, ' ').trim();
  };
  const candidates = Array.from(document.querySelectorAll('main, article, [role="main"]'))
    .map(clean).filter(Boolean).sort((left, right) => right.length - left.length);
  return candidates[0] || clean(document.body);
}"""


def _base_result(status: str, limitations: list[str]) -> dict[str, object]:
    return {
        "policy_url": None,
        "title": None,
        "status": status,
        "text_excerpt": None,
        "raw_text": None,
        "limitations": limitations,
    }


async def extract_privacy_policy(
    context: object, policy_links: object, source_url: str
) -> dict[str, object]:
    """Try a small, ordered set of detected links without failing the main scan."""
    if not isinstance(policy_links, list) or not policy_links:
        return _base_result("not_found", ["No detected privacy policy links were available for extraction."])

    candidates: list[str] = []
    seen: set[str] = set()
    invalid_count = 0
    for link in policy_links:
        if not isinstance(link, str) or not link.strip():
            invalid_count += 1
            continue
        try:
            candidate = await validate_public_http_url(urljoin(source_url, link))
        except ValueError:
            invalid_count += 1
            continue
        if candidate not in seen:
            candidates.append(candidate)
            seen.add(candidate)
        if len(candidates) == MAX_POLICY_LINKS:
            break

    if not candidates:
        return _base_result("blocked", ["Detected privacy policy links were invalid or not publicly accessible."])

    failures: list[str] = []
    empty_page_found = False
    for candidate in candidates:
        page = None
        try:
            page = await context.new_page()
            page.set_default_navigation_timeout(NAVIGATION_TIMEOUT_MS)
            # Policy text extraction needs only the document. Blocking images,
            # scripts, frames, stylesheets and other subresources reduces both
            # private-network exposure and resource use for this page.
            await page.route("**/*", _policy_document_only_route)
            response = await page.goto(candidate, wait_until="domcontentloaded", timeout=NAVIGATION_TIMEOUT_MS)
            if response is None:
                failures.append("The policy navigation did not return an HTTP response.")
                continue
            headers = await response.all_headers()
            content_type = headers.get("content-type", "").split(";", 1)[0].strip().lower()
            if content_type not in {"text/html", "application/xhtml+xml"}:
                failures.append("The selected policy URL did not return an HTML document.")
                continue
            content_length = headers.get("content-length")
            if content_length:
                try:
                    if int(content_length) > MAX_POLICY_RESPONSE_BYTES:
                        failures.append("The policy document exceeded the allowed response size.")
                        continue
                except ValueError:
                    failures.append("The policy response included an invalid content length.")
                    continue
            final_url = await validate_public_http_url(page.url)
            title = await page.title()
            raw_text = await page.evaluate(_EXTRACT_MAIN_TEXT)
            if not isinstance(raw_text, str) or not raw_text.strip():
                empty_page_found = True
                failures.append("A policy page loaded but no readable policy text was extracted.")
                continue
            bounded_text = raw_text[:MAX_EXTRACTED_CHARACTERS]
            limits = [
                "Text is extracted from the visible page body after removing common navigation and script elements.",
                f"At most {MAX_EXTRACTED_CHARACTERS:,} characters are analyzed.",
            ]
            if len(raw_text) > MAX_EXTRACTED_CHARACTERS:
                limits.append("The policy text exceeded the extraction limit and was truncated.")
            if invalid_count:
                limits.append("Some detected policy links were skipped because they were invalid or not publicly accessible.")
            return {
                "policy_url": final_url,
                "title": title or None,
                "status": "extracted",
                "text_excerpt": bounded_text[:MAX_RESPONSE_EXCERPT_CHARACTERS],
                "raw_text": bounded_text,
                "limitations": limits,
            }
        except Exception:
            failures.append("A selected policy page could not be reached or extracted within the allowed time.")
        finally:
            if page is not None:
                try:
                    await page.close()
                except Exception:
                    # Cleanup failures must not discard the base website scan.
                    pass

    final_status = "empty" if empty_page_found else "inaccessible"
    result = _base_result(final_status, failures or ["The selected policy page could not be extracted."])
    if invalid_count:
        result["limitations"].append("Some detected policy links were skipped because they were invalid or not publicly accessible.")
    return result


async def _policy_document_only_route(route: object) -> None:
    request = getattr(route, "request", None)
    if getattr(request, "resource_type", None) == "document":
        await route.continue_()
    else:
        await route.abort()
