import socket
import unittest
from unittest.mock import AsyncMock, patch

from app.scanner import browser
from app.scanner.url_safety import (
    guard_browser_request,
    is_public_host,
    is_safe_browser_request_url,
)


class FakeRequest:
    def __init__(self, url):
        self.url = url


class FakeRoute:
    def __init__(self, url):
        self.request = FakeRequest(url)
        self.continued = False
        self.aborted = False

    async def continue_(self):
        self.continued = True

    async def abort(self):
        self.aborted = True


class UrlSafetyTests(unittest.IsolatedAsyncioTestCase):
    async def test_guard_allows_a_legitimate_public_https_request(self):
        with patch("app.scanner.url_safety.is_public_host", new_callable=AsyncMock, return_value=True):
            route = FakeRoute("https://www.example.com/privacy")
            await guard_browser_request(route)
        self.assertTrue(route.continued)
        self.assertFalse(route.aborted)

    async def test_guard_blocks_unsafe_schemes_and_credentials(self):
        for url in (
            "file:///etc/hosts",
            "data:text/html,hello",
            "javascript:alert(1)",
            "https://user:password@example.com/privacy",
        ):
            with self.subTest(url=url):
                route = FakeRoute(url)
                await guard_browser_request(route)
                self.assertTrue(route.aborted)
                self.assertFalse(route.continued)

    async def test_guard_blocks_localhost_and_private_destinations(self):
        for url in (
            "http://localhost/privacy",
            "http://127.0.0.1/privacy",
            "http://10.0.0.1/privacy",
            "http://169.254.169.254/latest/meta-data",
            "http://[::1]/privacy",
            "http://[fe80::1]/privacy",
        ):
            with self.subTest(url=url):
                route = FakeRoute(url)
                await guard_browser_request(route)
                self.assertTrue(route.aborted)
                self.assertFalse(route.continued)

    async def test_guard_blocks_redirect_and_subresource_private_targets(self):
        # A route handler sees redirect and subresource requests individually.
        for url in (
            "http://127.0.0.1/redirect-target",
            "http://192.168.1.20/embedded-frame",
        ):
            with self.subTest(url=url):
                route = FakeRoute(url)
                await guard_browser_request(route)
                self.assertTrue(route.aborted)

    async def test_guard_rejects_nonstandard_ports(self):
        route = FakeRoute("https://example.com:8443/privacy")
        await guard_browser_request(route)
        self.assertTrue(route.aborted)

    async def test_dns_resolution_to_private_address_is_rejected(self):
        private_result = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.1.2.3", 0))]
        with patch("app.scanner.url_safety.socket.getaddrinfo", return_value=private_result):
            self.assertFalse(await is_public_host("public-looking.example"))

    async def test_malformed_or_non_string_request_is_rejected(self):
        self.assertFalse(await is_safe_browser_request_url(None))
        self.assertFalse(await is_safe_browser_request_url("https://[invalid"))


class FakeLocator:
    async def count(self):
        return 0

    async def evaluate_all(self, _script):
        return []


class FakePage:
    def __init__(self):
        self.handlers = {}

    def on(self, event, handler):
        self.handlers[event] = handler

    async def goto(self, _url, **_kwargs):
        return None

    async def wait_for_timeout(self, _timeout):
        return None

    async def evaluate(self, _script):
        return {"collection_status": "complete", "dialogs": [], "controls": []}

    async def title(self):
        return "Example"

    def locator(self, _selector):
        return FakeLocator()


class FakeContext:
    def __init__(self):
        self.route_handler = None

    async def new_page(self):
        return FakePage()

    async def route(self, _pattern, handler):
        self.route_handler = handler

    async def cookies(self):
        return []

    async def close(self):
        return None


class FakeBrowser:
    def __init__(self):
        self.context = FakeContext()
        self.context_options = None

    async def new_context(self, **kwargs):
        self.context_options = kwargs
        return self.context

    async def close(self):
        return None


class FakePlaywrightManager:
    def __init__(self, fake_browser):
        self.chromium = type("Chromium", (), {"launch": AsyncMock(return_value=fake_browser)})()

    async def __aenter__(self):
        return self

    async def __aexit__(self, _exc_type, _exc, _traceback):
        return None


class BrowserRoutingConfigurationTests(unittest.IsolatedAsyncioTestCase):
    async def test_scanner_blocks_service_workers_and_registers_the_guard(self):
        fake_browser = FakeBrowser()
        manager = FakePlaywrightManager(fake_browser)
        with patch("app.scanner.browser.validate_url", new_callable=AsyncMock, return_value="https://example.com"), patch(
            "app.scanner.browser.async_playwright", return_value=manager
        ):
            await browser.scan_website("https://example.com")

        self.assertEqual(fake_browser.context_options["service_workers"], "block")
        self.assertIs(fake_browser.context.route_handler, browser.guard_browser_request)

        # Invoke the actual handler registered by the scanner, as Playwright does.
        unsafe_route = FakeRoute("http://127.0.0.1/from-redirect")
        await fake_browser.context.route_handler(unsafe_route)
        self.assertTrue(unsafe_route.aborted)
        self.assertFalse(unsafe_route.continued)


if __name__ == "__main__":
    unittest.main()
