from urllib.parse import urlparse

from playwright.async_api import async_playwright

from app.scanner.privacy_policy_extractor import extract_privacy_policy
from app.scanner.url_safety import guard_browser_request, validate_public_http_url


CONSENT_OBSERVATION_SCRIPT = r"""() => {
    const candidateSelector = [
      'dialog', '[role="dialog"]', '[role="alertdialog"]', '[aria-modal="true"]',
      '[id*="cookie" i]', '[class*="cookie" i]', '[aria-label*="cookie" i]',
      '[id*="consent" i]', '[class*="consent" i]', '[aria-label*="consent" i]',
      '[id*="privacy" i]', '[class*="privacy" i]', '[aria-label*="privacy" i]',
      '[data-testid*="cookie" i]', '[data-testid*="consent" i]', '[data-testid*="privacy" i]',
      '[data-cy*="cookie" i]', '[data-cy*="consent" i]', '[data-cy*="privacy" i]'
    ].join(',');
    const visible = (element) => {
      if (!element || element.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
      for (let current = element; current && current !== document.documentElement; current = current.parentElement) {
        const style = window.getComputedStyle(current);
        if (style.display === 'none' || style.visibility === 'hidden' ||
            style.visibility === 'collapse' || Number(style.opacity || 1) <= 0) return false;
      }
      return element.getClientRects().length > 0;
    };
    const text = (element, max = 1600) =>
      (element.innerText || element.textContent || '').replace(/\s+/g, ' ').trim().slice(0, max);
    const identifiers = (element) => ({
      id: element.id || '',
      class_name: typeof element.className === 'string' ? element.className.slice(0, 240) : '',
      accessible_name: element.getAttribute('aria-label') || '',
      title: element.getAttribute('title') || '',
      data_testid: element.getAttribute('data-testid') || '',
      data_cy: element.getAttribute('data-cy') || '',
      role: element.getAttribute('role') || ''
    });
    const roleOf = (element) => {
      const explicit = element.getAttribute('role');
      if (explicit) return explicit.toLowerCase();
      const tag = element.tagName.toLowerCase();
      if (tag === 'button' || (tag === 'input' && ['button', 'submit'].includes(element.type))) return 'button';
      if (tag === 'a') return 'link';
      return '';
    };
    const accessibleLabel = (element) => {
      const labelledBy = (element.getAttribute('aria-labelledby') || '')
        .split(/\s+/).filter(Boolean)
        .map((id) => document.getElementById(id)?.innerText || '')
        .join(' ');
      const associatedLabels = element.labels
        ? Array.from(element.labels).map((label) => label.innerText || '').join(' ')
        : '';
      return (element.getAttribute('aria-label') || labelledBy || element.title ||
        element.innerText || element.value || associatedLabels || '').replace(/\s+/g, ' ').trim().slice(0, 180);
    };

    const candidates = Array.from(document.querySelectorAll(candidateSelector))
      .filter(visible).slice(0, 60);
    const containerIds = new WeakMap();
    const dialogs = candidates.map((element, index) => {
      containerIds.set(element, index);
      return {
        container_id: index,
        visible: true,
        text: text(element),
        ...identifiers(element)
      };
    });

    const controls = Array.from(document.querySelectorAll(
      'button, a[href], [role="button"], [role="link"], input[type="button"], input[type="submit"]'
    )).filter(visible).slice(0, 160).map((element) => {
      let ancestor = element;
      let containerId = null;
      let contextText = '';
      let contextIdentifiers = [];
      for (let depth = 0; ancestor && ancestor !== document.body && depth < 7; depth += 1, ancestor = ancestor.parentElement) {
        if (containerIds.has(ancestor)) {
          containerId = containerIds.get(ancestor);
          contextText = text(ancestor);
          const attrs = identifiers(ancestor);
          contextIdentifiers = [attrs.id, attrs.class_name, attrs.accessible_name, attrs.title, attrs.data_testid, attrs.data_cy, attrs.role].filter(Boolean);
          break;
        }
        const parentText = text(ancestor);
        if (!contextText && parentText.length <= 1800 && /cookie|consent|privacy/i.test(parentText)) {
          contextText = parentText;
          const attrs = identifiers(ancestor);
          contextIdentifiers = [attrs.id, attrs.class_name, attrs.accessible_name, attrs.title, attrs.data_testid, attrs.data_cy, attrs.role].filter(Boolean);
        }
      }
      return {
        visible: true,
        role: roleOf(element),
        label: accessibleLabel(element),
        text: text(element, 180),
        href: element.tagName.toLowerCase() === 'a' ? element.href : '',
        container_id: containerId,
        context_text: contextText,
        context_identifiers: contextIdentifiers
      };
    }).filter((item) => item.label);

    return { collection_status: 'complete', dialogs, controls };
  }"""


async def validate_url(url: str) -> str:
    """Validate a public HTTP/HTTPS URL before scanning."""
    return await validate_public_http_url(url, allow_missing_scheme=True)


async def scan_website(url: str) -> dict:
    url = await validate_url(url)

    parsed = urlparse(url)
    main_domain = parsed.hostname.lower()

    requests_seen = set()
    request_observations = {}
    external_domains = set()
    privacy_links = set()

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)

        context = await browser.new_context(
            ignore_https_errors=False,
            user_agent="Privora-Privacy-Assessment/1.0",
            # Playwright does not route requests handled by service workers.
            # Blocking them ensures the context-wide request guard also applies
            # to policy extraction pages opened from this context.
            service_workers="block",
        )

        page = await context.new_page()

        # Context-level routing covers the main page and policy pages opened later.
        # Every redirect and subresource request is revalidated before continuation.
        await context.route("**/*", guard_browser_request)

        def record_request(request):
            requests_seen.add(request.url)
            request_observations[request.url] = {
                "url": request.url,
                "resource_type": request.resource_type,
            }

        page.on("request", record_request)

        try:
            await page.goto(
                url,
                wait_until="domcontentloaded",
                timeout=30000
            )

            await page.wait_for_timeout(1500)

            try:
                consent_observations = await page.evaluate(CONSENT_OBSERVATION_SCRIPT)
            except Exception:
                # A failed optional observation must not discard the base scan.
                consent_observations = {
                    "collection_status": "unavailable",
                    "dialogs": [],
                    "controls": [],
                }

            title = await page.title()

            meta_description = await page.locator(
                'meta[name="description"]'
            ).get_attribute("content", timeout=3000) if await page.locator(
                'meta[name="description"]'
            ).count() else None

            links = await page.locator("a[href]").evaluate_all(
                """elements => elements.map(a => ({
                    text: (a.innerText || "").trim(),
                    href: a.href
                }))"""
            )

            for link in links:
                text = link["text"].lower()
                href = link["href"].lower()

                if any(word in text + " " + href for word in [
                    "privacy", "data protection", "privacy-policy"
                ]):
                    privacy_links.add(link["href"])

            privacy_policy_extraction = await extract_privacy_policy(
                context, sorted(privacy_links), url
            )

            cookies = await context.cookies()

            cookie_details = [
                {
                    "name": cookie["name"],
                    "domain": cookie["domain"],
                    "path": cookie["path"],
                    "secure": cookie["secure"],
                    "httpOnly": cookie["httpOnly"],
                    "sameSite": cookie["sameSite"],
                    "expires": cookie["expires"]
                }
                for cookie in cookies
            ]

            for cookie in cookie_details:
                cookie_domain = cookie["domain"].lstrip(".").lower()
                cookie["first_party"] = (
                    main_domain == cookie_domain or main_domain.endswith("." + cookie_domain)
                )

            for request_url in requests_seen:
                hostname = urlparse(request_url).hostname

                if hostname:
                    hostname = hostname.lower()

                    if hostname != main_domain:
                        external_domains.add(hostname)

            return {
                "website": url,
                "title": title,
                "meta_description": meta_description,
                "cookies": cookie_details,
                "cookie_count": len(cookie_details),
                "third_party_domains": sorted(external_domains),
                "third_party_domain_count": len(external_domains),
                "third_party_requests": [
                    {"domain": hostname, "resource_type": item["resource_type"]}
                    for item in request_observations.values()
                    if (hostname := (urlparse(item["url"]).hostname or "").lower()) in external_domains
                ],
                "privacy_policy_links": sorted(privacy_links),
                "privacy_policy_extraction": privacy_policy_extraction,
                "consent_observations": consent_observations,
                "network_request_count": len(requests_seen),
                "status": "completed"
            }

        finally:
            await context.close()
            await browser.close()
