"""Shared public HTTP(S) URL validation for browser-based extraction."""

import asyncio
import ipaddress
import socket
from urllib.parse import urlparse


async def is_public_host(hostname: str) -> bool:
    """Reject localhost, private addresses, and names resolving to them."""
    if not hostname or hostname.lower() in {"localhost", "localhost.localdomain"}:
        return False

    try:
        addresses = [ipaddress.ip_address(hostname)]
    except ValueError:
        try:
            results = await asyncio.to_thread(
                socket.getaddrinfo, hostname, None, type=socket.SOCK_STREAM
            )
            addresses = list({ipaddress.ip_address(result[4][0]) for result in results})
        except socket.gaierror:
            return False

    return bool(addresses) and all(address.is_global for address in addresses)


async def validate_public_http_url(url: str, *, allow_missing_scheme: bool = False) -> str:
    """Return a safe public HTTP(S) URL or raise ValueError."""
    candidate = url.strip()
    if allow_missing_scheme and "://" not in candidate:
        candidate = "https://" + candidate

    parsed = urlparse(candidate)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Only HTTP and HTTPS websites are supported.")
    if not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Please enter a valid public website URL.")
    try:
        port = parsed.port
    except ValueError as error:
        raise ValueError("Please enter a valid public website URL.") from error
    if port and port not in {80, 443}:
        raise ValueError("Only standard web ports (80 and 443) are allowed.")
    if not await is_public_host(parsed.hostname):
        raise ValueError("This website address is not publicly accessible or is not allowed.")
    return candidate


async def is_safe_browser_request_url(url: object) -> bool:
    """Fail closed for every browser request, including redirects and subresources."""
    if not isinstance(url, str):
        return False
    try:
        await validate_public_http_url(url)
    except ValueError:
        return False
    return True


async def guard_browser_request(route: object) -> None:
    """Playwright route handler that blocks unsafe request destinations."""
    request = getattr(route, "request", None)
    url = getattr(request, "url", None)
    if await is_safe_browser_request_url(url):
        await route.continue_()
    else:
        await route.abort()
