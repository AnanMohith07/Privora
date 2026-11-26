"""Bounded, isolated consent-choice experiments based on detected controls."""

from urllib.parse import urlparse

from playwright.async_api import async_playwright

from app.scanner.consent_analyzer import analyze_consent
from app.scanner.url_safety import guard_browser_request

NAVIGATION_TIMEOUT_MS = 12_000
CHOICE_TIMEOUT_MS = 2_500
OBSERVATION_WINDOW_MS = 1_000


def _capture_context(context: object, main_host: str) -> tuple[set[str], dict[str, str]]:
    requests: set[str] = set()
    cookies: dict[str, str] = {}
    context.on("request", lambda request: _record_request(requests, request, main_host))
    return requests, cookies


def _record_request(requests: set[str], request: object, main_host: str) -> None:
    host = (urlparse(getattr(request, "url", "")).hostname or "").lower()
    if host and host != main_host and not host.endswith("." + main_host):
        requests.add(host)


async def _experiment(browser: object, url: str, action: str | None) -> dict[str, object]:
    context = None
    try:
        context = await browser.new_context(service_workers="block", ignore_https_errors=False)
        await context.route("**/*", guard_browser_request)
        host = (urlparse(url).hostname or "").lower()
        requests, _ = _capture_context(context, host)
        page = await context.new_page()
        await page.goto(url, wait_until="domcontentloaded", timeout=NAVIGATION_TIMEOUT_MS)
        await page.wait_for_timeout(OBSERVATION_WINDOW_MS)
        observations = await page.evaluate(__import__("app.scanner.browser", fromlist=["CONSENT_OBSERVATION_SCRIPT"]).CONSENT_OBSERVATION_SCRIPT)
        detected = analyze_consent(observations)
        choice_result = "baseline" if action is None else "controls_unavailable"
        clicked_label = None
        if action is not None:
            exact = {
                control["label"] for control in detected["detected_controls"]
                if control["kind"] == action and control.get("role") == "button"
            }
            if len(exact) == 1:
                clicked_label = next(iter(exact))
                try:
                    locator = page.get_by_role("button", name=clicked_label, exact=True)
                    if await locator.count() != 1:
                        choice_result = "ambiguous_controls"
                    else:
                        safe_action = await locator.evaluate(
                            "element => !element.closest('form') && element.getAttribute('type') !== 'submit'"
                        )
                        if not safe_action:
                            choice_result = "unsafe_control_skipped"
                            clicked_label = None
                        else:
                            await locator.click(timeout=CHOICE_TIMEOUT_MS)
                            choice_result = "clicked"
                except Exception:
                    choice_result = "click_failed"
            elif len(exact) > 1:
                choice_result = "ambiguous_controls"
        await page.wait_for_timeout(OBSERVATION_WINDOW_MS)
        cookie_items = await context.cookies()
        cookie_keys = {f"{item.get('domain', '')}|{item.get('name', '')}" for item in cookie_items}
        return {
            "status": "completed",
            "choice": action or "none",
            "choice_result": choice_result,
            "control_label": clicked_label,
            "cookies": sorted(cookie_keys),
            "third_party_domains": sorted(requests),
        }
    except Exception as error:
        return {
            "status": "failed",
            "choice": action or "none",
            "choice_result": "inconclusive",
            "control_label": None,
            "cookies": [],
            "third_party_domains": [],
            "limitation": f"Experiment could not be completed ({type(error).__name__}).",
        }
    finally:
        if context is not None:
            try:
                await context.close()
            except Exception:
                pass


def _compare(runs: dict[str, dict[str, object]]) -> list[dict[str, object]]:
    baseline, accepted, rejected = (runs[name] for name in ("baseline", "accepted", "rejected"))
    findings = []
    if baseline["status"] != "completed":
        return [{"behavior": "inconclusive", "evidence": ["Baseline experiment failed; comparisons cannot be made."]}]
    baseline_domains = set(baseline["third_party_domains"])
    for run_name, action in (("accepted", "accept"), ("rejected", "reject")):
        run = runs[run_name]
        if run["status"] != "completed" or run["choice_result"] != "clicked":
            findings.append({"behavior": "controls_unavailable" if run["choice_result"] == "controls_unavailable" else "inconclusive", "choice": action, "evidence": [f"{run['choice_result']} in isolated {run_name} context."]})
            continue
        domains = set(run["third_party_domains"])
        new_domains = sorted(domains - baseline_domains)
        persistent = sorted(domains & baseline_domains)
        findings.append({
            "behavior": "suspected" if new_domains and action == "accept" else "inconclusive" if new_domains else "observed_no_new_domains",
            "choice": action,
            "evidence": ([f"Third-party domains observed: {', '.join(new_domains)}."] if new_domains else ["No new third-party request domains appeared in this sample."]),
        })
        if action == "reject":
            baseline_cookies = set(baseline["cookies"])
            remaining = sorted(set(run["cookies"]) - baseline_cookies)
            if persistent or remaining:
                findings.append({"behavior": "suspected", "choice": "reject", "evidence": [f"Third-party request domains continued: {', '.join(persistent)}." if persistent else "No baseline cookie comparison difference.", *([f"Cookies newly present after reject: {', '.join(remaining)}."] if remaining else [])]})
    return findings


async def verify_consent_behavior(url: str) -> dict[str, object]:
    """Run three clean contexts; never infer compliance from request differences."""
    runs: dict[str, dict[str, object]] = {}
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                runs["baseline"] = await _experiment(browser, url, None)
                runs["accepted"] = await _experiment(browser, url, "accept")
                runs["rejected"] = await _experiment(browser, url, "reject")
            finally:
                await browser.close()
    except Exception as error:
        for name, choice in (("baseline", None), ("accepted", "accept"), ("rejected", "reject")):
            runs.setdefault(name, {"status": "failed", "choice": choice or "none", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": [], "limitation": f"Browser unavailable ({type(error).__name__})."})
    return {
        "status": "completed" if all(run["status"] == "completed" for run in runs.values()) else "partial",
        "experiments": runs,
        "findings": _compare(runs),
        "limitations": [
            "Only exact visible button labels classified by the consent detector are eligible for clicks.",
            "Third-party requests are evidence of external communication, not proof of tracking.",
            "Cookie and request snapshots are bounded samples; no legal compliance conclusion is made.",
        ],
    }
