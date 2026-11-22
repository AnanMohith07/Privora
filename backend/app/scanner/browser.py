import asyncio
import ipaddress
import socket
from urllib.parse import urlparse, urljoin

from playwright.async_api import async_playwright


async def is_public_host(hostname: str) -> bool:
    """Reject localhost, private IPs, and hosts resolving to non-public IPs."""
    if not hostname:
        return False

    if hostname.lower() in {"localhost", "localhost.localdomain"}:
        return False

    try:
        addresses = [ipaddress.ip_address(hostname)]
    except ValueError:
        try:
            results = await asyncio.to_thread(
                socket.getaddrinfo, hostname, None, type=socket.SOCK_STREAM
            )
            addresses = list({
                ipaddress.ip_address(result[4][0])
                for result in results
            })
        except socket.gaierror:
            return False

    return bool(addresses) and all(address.is_global for address in addresses)


async def validate_url(url: str) -> str:
    """Validate a public HTTP/HTTPS URL before scanning."""
    url = url.strip()

    if "://" not in url:
        url = "https://" + url

    parsed = urlparse(url)

    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Only HTTP and HTTPS websites are supported.")

    if not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Please enter a valid public website URL.")

    if parsed.port and parsed.port not in {80, 443}:
        raise ValueError("Only standard web ports (80 and 443) are allowed.")

    if not await is_public_host(parsed.hostname):
        raise ValueError("This website address is not publicly accessible or is not allowed.")

    return url


async def scan_website(url: str) -> dict:
    url = await validate_url(url)

    parsed = urlparse(url)
    main_domain = parsed.hostname.lower()

    requests_seen = set()
    external_domains = set()
    privacy_links = set()

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)

        context = await browser.new_context(
            ignore_https_errors=False,
            user_agent="Privora-Privacy-Assessment/1.0"
        )

        page = await context.new_page()

        async def check_request(route):
            request_url = route.request.url
            request_parsed = urlparse(request_url)

            if request_parsed.scheme not in {"http", "https"}:
                await route.abort()
                return

            if request_parsed.port and request_parsed.port not in {80, 443}:
                await route.abort()
                return

            if not await is_public_host(request_parsed.hostname):
                await route.abort()
                return

            await route.continue_()

        await page.route("**/*", check_request)

        page.on(
            "request",
            lambda request: requests_seen.add(request.url)
        )

        try:
            await page.goto(
                url,
                wait_until="domcontentloaded",
                timeout=30000
            )

            await page.wait_for_timeout(1500)

            title = await page.title()

            meta_description = await page.locator(
                'meta[name="description"]'
            ).get_attribute("content", timeout=3000) if await page.locator(
                'meta[name="description"]'
            ).count() > 0 else None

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

            cookies = await context.cookies()

            cookie_details = [
                {
                    "name": cookie["name"],
                    "domain": cookie["domain"],
                    "secure": cookie["secure"],
                    "httpOnly": cookie["httpOnly"],
                    "sameSite": cookie["sameSite"],
                    "expires": cookie["expires"]
                }
                for cookie in cookies
            ]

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
                "privacy_policy_links": sorted(privacy_links),
                "network_request_count": len(requests_seen),
                "status": "completed"
            }

        finally:
            await context.close()
            await browser.close()