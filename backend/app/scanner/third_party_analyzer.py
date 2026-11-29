"""Conservative identification rules for observed third-party hostnames.

Domain matches identify documented service-associated hosts only. They do not
prove that a request tracked a user or establish the purpose of a specific hit.
"""

from dataclasses import dataclass
import re
from typing import Iterable, Literal


DomainCategory = Literal[
    "Analytics",
    "Advertising / Marketing",
    "Tag Management",
    "Social Media Integration",
    "Content Delivery Network",
    "Unknown / Unclassified",
]


@dataclass(frozen=True)
class DomainRule:
    rule_id: str
    base_domain: str
    category: DomainCategory
    service_name: str
    explanation: str
    source_reference: str


DOMAIN_RULES: tuple[DomainRule, ...] = (
    DomainRule(
        rule_id="google-analytics-host",
        base_domain="google-analytics.com",
        category="Analytics",
        service_name="Google Analytics",
        explanation=(
            "Google documents this domain as a Google Analytics data collection endpoint. "
            "A matching request does not prove that the particular request tracked a user."
        ),
        source_reference=(
            "https://developers.google.com/analytics/devguides/collection/protocol/ga4/reference"
        ),
    ),
    DomainRule(
        rule_id="google-doubleclick-host",
        base_domain="doubleclick.net",
        category="Advertising / Marketing",
        service_name="Google advertising products (DoubleClick domain)",
        explanation=(
            "Google lists doubleclick.net among domains associated with its advertising products. "
            "A matching request does not prove that the particular request served or measured an ad."
        ),
        source_reference="https://business.safety.google/adscookies/",
    ),
    DomainRule(
        rule_id="google-tag-manager-host",
        base_domain="googletagmanager.com",
        category="Tag Management",
        service_name="Google Tag Manager / Google tag",
        explanation=(
            "Google documents googletagmanager.com as a host for Google Tag Manager and Google tag scripts. "
            "The host alone does not identify which tags or destinations were configured."
        ),
        source_reference="https://developers.google.com/tag-platform/devguides/existing",
    ),
    DomainRule(
        rule_id="meta-facebook-sdk-host",
        base_domain="connect.facebook.net",
        category="Social Media Integration",
        service_name="Meta / Facebook JavaScript SDK and social plugins",
        explanation=(
            "Meta documents loading its JavaScript SDK and embedded social plugins from this host. "
            "A matching request does not establish that a plugin was used to track a visitor."
        ),
        source_reference="https://developers.facebook.com/docs/plugins/embedded-video-player/",
    ),
)

_LABEL = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")


def _normalize_domain(value: object) -> str | None:
    if not isinstance(value, str):
        return None

    candidate = value.strip()
    if not candidate or any(char in candidate for char in "/\\:@?#"):
        return None

    # One final dot is valid hostname notation; malformed empty labels are rejected.
    if candidate.endswith("."):
        candidate = candidate[:-1]
    if not candidate or candidate.endswith("."):
        return None

    try:
        normalized = candidate.encode("idna").decode("ascii").lower()
    except (UnicodeError, ValueError):
        return None

    if len(normalized) > 253:
        return None
    labels = normalized.split(".")
    if len(labels) < 2 or any(not _LABEL.fullmatch(label) for label in labels):
        return None
    return normalized


def analyze_domain(domain: object) -> dict[str, str | None]:
    """Return service analysis for one observed hostname, without network access."""
    normalized = _normalize_domain(domain)
    display_domain = normalized if normalized is not None else (
        domain.strip() if isinstance(domain, str) else None
    )

    if normalized is not None:
        for rule in DOMAIN_RULES:
            if normalized == rule.base_domain or normalized.endswith("." + rule.base_domain):
                return {
                    "domain": display_domain,
                    "category": rule.category,
                    "service_name": rule.service_name,
                    "matched_rule_id": rule.rule_id,
                    "explanation": rule.explanation,
                    "source_reference": rule.source_reference,
                }

    return {
        "domain": display_domain,
        "category": "Unknown / Unclassified",
        "service_name": None,
        "matched_rule_id": None,
        "explanation": (
            "No curated service-domain rule matched; the service and purpose remain unknown. "
            "A detected domain alone is not proof of tracking."
        ),
        "source_reference": None,
    }


def analyze_third_party_domains(
    domains: Iterable[object] | None,
) -> list[dict[str, str | None]]:
    """Analyze domains once each, deduplicating canonical hostnames safely."""
    if domains is None:
        return []
    if isinstance(domains, (str, bytes)):
        candidates: Iterable[object] = [domains]
    else:
        try:
            candidates = iter(domains)
        except TypeError:
            candidates = [domains]

    analyses: list[dict[str, str | None]] = []
    seen: set[str] = set()
    for domain in candidates:
        analysis = analyze_domain(domain)
        normalized = _normalize_domain(domain)
        if normalized is not None:
            key = normalized
        elif isinstance(domain, str):
            key = domain.strip().casefold()
        else:
            key = f"<invalid:{type(domain).__name__}:{domain!r}>"

        if key in seen:
            continue
        seen.add(key)
        analyses.append(analysis)

    return analyses
