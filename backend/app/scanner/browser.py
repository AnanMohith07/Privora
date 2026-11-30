import asyncio
from urllib.parse import urlparse

from playwright.async_api import async_playwright

from app.scanner.consent_observation import CONSENT_OBSERVATION_SCRIPT
from app.scanner.privacy_policy_extractor import extract_privacy_policy
from app.scanner.url_safety import guard_browser_request, validate_public_http_url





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
