"""Conservative, rule-based cookie-name classification.

Matches are indicators from public vendor documentation, not verification of a
cookie's actual purpose on the scanned website.
"""

from dataclasses import dataclass
from typing import Literal, Mapping, Sequence


CookieCategory = Literal[
    "Strictly Necessary",
    "Analytics",
    "Advertising / Marketing",
    "Functional",
    "Unknown / Unclassified",
]

GOOGLE_ANALYTICS_SOURCE = (
    "https://support.google.com/analytics/answer/11397207"
)
META_PIXEL_SOURCE = (
    "https://developers.facebook.com/documentation/ads-commerce/"
    "conversions-api/parameters/fbp-and-fbc"
)


@dataclass(frozen=True)
class CookieRule:
    rule_id: str
    category: CookieCategory
    explanation: str
    source_reference: str
    exact_name: str | None = None
    name_prefix: str | None = None

    def matches(self, name: str) -> bool:
        return (
            (self.exact_name is not None and name == self.exact_name)
            or (self.name_prefix is not None and name.startswith(self.name_prefix))
        )


COOKIE_RULES: tuple[CookieRule, ...] = (
    CookieRule(
        rule_id="google-analytics-ga",
        exact_name="_ga",
        category="Analytics",
        explanation=(
            "Google documents _ga as a GA4 cookie used to distinguish users. "
            "The name match is an indicator and does not verify this cookie's setup or purpose."
        ),
        source_reference=GOOGLE_ANALYTICS_SOURCE,
    ),
    CookieRule(
        rule_id="google-analytics-ga-container",
        name_prefix="_ga_",
        category="Analytics",
        explanation=(
            "Google documents _ga_<container-id> as a GA4 cookie used to persist session state. "
            "The name match is an indicator and does not verify this cookie's setup or purpose."
        ),
        source_reference=GOOGLE_ANALYTICS_SOURCE,
    ),
    CookieRule(
        rule_id="meta-pixel-fbp",
        exact_name="_fbp",
        category="Advertising / Marketing",
        explanation=(
            "Meta documents _fbp as a browser cookie set by Meta Pixel when it uses "
            "first-party cookies. The name match does not verify that Pixel is installed here."
        ),
        source_reference=META_PIXEL_SOURCE,
    ),
    CookieRule(
        rule_id="meta-pixel-fbc",
        exact_name="_fbc",
        category="Advertising / Marketing",
        explanation=(
            "Meta documents _fbc as a browser cookie that can store an ad click identifier. "
            "The name match does not verify that Pixel is installed here."
        ),
        source_reference=META_PIXEL_SOURCE,
    ),
)


def classify_cookie(
    cookie: Mapping[str, object],
    rules: Sequence[CookieRule] = COOKIE_RULES,
) -> dict[str, str | None]:
    """Classify by cookie name only; security attributes are intentionally ignored."""
    raw_name = cookie.get("name")
    name = raw_name if isinstance(raw_name, str) else ""
    matches = [rule for rule in rules if rule.matches(name)]
    categories = {rule.category for rule in matches}

    if not matches:
        return {
            "category": "Unknown / Unclassified",
            "matched_rule_id": None,
            "explanation": "No curated cookie-name rule matched; the purpose remains unknown.",
            "source_reference": None,
            "confidence": "unknown",
            "evidence": [],
        }

    if len(categories) > 1:
        return {
            "category": "Unknown / Unclassified",
            "matched_rule_id": None,
            "explanation": (
                "Conflicting curated rules matched this cookie name; its purpose remains unclassified."
            ),
            "source_reference": None,
            "confidence": "unknown",
            "evidence": [],
        }

    rule = matches[0]
    return {
        "category": rule.category,
        "matched_rule_id": rule.rule_id,
        "explanation": rule.explanation,
        "source_reference": rule.source_reference,
        "confidence": "rule_match",
        "evidence": [f"Cookie name matched curated rule {rule.rule_id}; purpose is an estimate."],
    }


def classify_cookies(cookies: Sequence[Mapping[str, object]]) -> list[dict[str, object]]:
    """Return copied cookie observations enriched with classification data."""
    return [
        {**cookie, "classification": classify_cookie(cookie)}
        for cookie in cookies
    ]
