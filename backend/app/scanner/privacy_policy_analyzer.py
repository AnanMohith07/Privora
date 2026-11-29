"""Explainable, conservative topic matching for extracted privacy policy text."""

import re
from typing import Literal

TopicStatus = Literal["identified", "not_identified", "uncertain", "unavailable"]

TOPICS: tuple[tuple[str, tuple[str, ...], tuple[str, ...]], ...] = (
    ("Personal Data Collection", (r"(?:collect|receive|obtain|gather).{0,120}(?:personal (?:data|information)|information about you|your data)", r"(?:personal (?:data|information)|information about you|your data).{0,120}(?:collect|receive|obtain|gather)"), (r"information",)),
    ("Processing Purposes", (r"(?:use|process).{0,120}(?:personal (?:data|information)|your data|information).{0,140}(?:for|to)", r"(?:for|to).{0,100}(?:provide|improve|operate|deliver).{0,100}(?:services|service)"), (r"(?:use|process).{0,80}(?:data|information)",)),
    ("Third-Party Data Sharing", (r"(?:share|disclose|provide).{0,120}(?:personal (?:data|information)|your data|information).{0,140}(?:third part(?:y|ies)|service providers?|partners?)", r"(?:third part(?:y|ies)|service providers?|partners?).{0,140}(?:share|disclose|receive)"), (r"third part(?:y|ies)|service providers?",)),
    ("Cookie and Tracking Disclosure", (r"(?:cookies?|tracking technologies?|web beacons?|pixels?).{0,160}(?:use|collect|track|analytics|advertising)", r"(?:use|collect|track).{0,160}(?:cookies?|tracking technologies?|web beacons?|pixels?)"), (r"cookies?|tracking",)),
    ("Data Retention", (r"(?:retain|retention|store).{0,160}(?:personal (?:data|information)|your data|information).{0,160}(?:for|until|period|longer than|delete)", r"(?:delete|erase).{0,160}(?:personal (?:data|information)|your data|information)"), (r"retain|retention",)),
    ("User Privacy Rights", (r"(?:right|rights).{0,180}(?:access|delete|erasure|correct|rectif|opt[ -]?out|object).{0,180}(?:personal (?:data|information)|your data|information)?", r"(?:access|delete|erasure|correct|rectif|opt[ -]?out|object).{0,180}(?:your|personal) (?:data|information)"), (r"your rights|privacy rights",)),
    ("Data Security", (r"(?:security measures?|safeguards?|protect).{0,160}(?:personal (?:data|information)|your data|information)", r"(?:personal (?:data|information)|your data|information).{0,160}(?:security measures?|safeguards?|protect)"), (r"security",)),
    ("International Data Transfers", (r"(?:international|cross[ -]?border).{0,180}(?:transfer|process|data)", r"(?:transfer).{0,180}(?:international|cross[ -]?border|outside|countries|EEA|European Economic Area)"), (r"international transfer|cross[ -]?border",)),
    ("Children's Privacy", (r"(?:children|child|minor).{0,180}(?:privacy|personal (?:data|information)|information|under (?:the age of )?13)", r"under (?:the age of )?13.{0,180}(?:collect|information|data)"), (r"children|minor",)),
    ("Privacy Contact Information", (r"(?:contact|email).{0,160}(?:privacy|data protection|privacy officer|data protection officer)", r"(?:privacy officer|data protection officer).{0,160}(?:contact|email)"), (r"contact us.{0,80}privacy",)),
)

DISCLOSURES: tuple[tuple[str, tuple[str, ...], tuple[str, ...]], ...] = (
    ("personal_data_categories", (r"(?:collect|process|use|receive).{0,100}(?:name|email|phone|address|location|device|payment|account|identifier)", r"(?:name|email|phone|address|location|device|payment|account).{0,80}(?:information|data)"), (r"personal (?:data|information)",)),
    ("collection_purposes", (r"(?:use|process|collect).{0,100}(?:to|for).{2,100}(?:provide|operate|improve|secure|personalize|communicate|service)", r"purpose[s]?(?: of)? (?:the )?(?:collection|processing|use)"), (r"purpose",)),
    ("processing_lawful_basis", (r"(?:legal|lawful) basis", r"consent|legitimate interests?|contractual necessity|legal obligation"), (r"process(?:ing)? personal data",)),
    ("third_party_sharing", (r"(?:share|disclose|sell|provide).{0,100}(?:information|data).{0,100}(?:service providers?|third parties|partners?|vendors?)", r"(?:service providers?|third parties|partners?|vendors?).{0,100}(?:receive|process|access|information|data)"), (r"third parties|service providers?",)),
    ("cookie_tracking", (r"(?:cookies?|pixels?|web beacons?|tracking technologies).{0,100}(?:use|collect|analytics|advertising|track)", r"(?:use|track).{0,100}(?:cookies?|pixels?|tracking technologies)"), (r"cookies?|tracking",)),
    ("retention", (r"(?:retain|retention|store).{0,120}(?:data|information).{0,100}(?:period|until|necessary|delete|erase)", r"(?:delete|erase).{0,100}(?:data|information)"), (r"retain|retention",)),
    ("user_rights", (r"(?:right|rights).{0,140}(?:access|delete|correct|object|portability|opt.?out|withdraw)", r"(?:access|delete|correct|object|portability).{0,100}(?:personal|your) (?:data|information)"), (r"your rights|privacy rights",)),
    ("request_procedure", (r"(?:submit|send|make|exercise).{0,100}(?:request|rights request)", r"(?:request|rights request).{0,100}(?:email|contact|form|submit|online)"), (r"contact us",)),
    ("contact_grievance", (r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", r"(?:privacy officer|data protection officer|grievance officer|privacy team).{0,100}(?:contact|email|write)"), (r"contact.{0,60}privacy|grievance",)),
)

SECTION_MARKERS = (
    "information we collect", "personal information", "how we use", "purposes",
    "sharing", "third parties", "cookies", "retention", "your rights",
    "data subject rights", "contact us", "grievance", "security",
)
MAX_ANALYSIS_CHARACTERS = 12_000


def _normalise(value: object) -> str:
    return re.sub(r"\s+", " ", value).strip() if isinstance(value, str) else ""


def _excerpt(text: str, match: re.Match[str]) -> str:
    start = max(0, text.rfind(".", 0, match.start()) + 1)
    end = text.find(".", match.end())
    if end == -1:
        end = min(len(text), match.end() + 220)
    return text[start:end + 1].strip()[:420]


def _section_for(text: str, position: int) -> str | None:
    lowered = text.casefold()
    found = [(lowered.rfind(marker, 0, min(len(lowered), position + len(marker))), marker) for marker in SECTION_MARKERS]
    index, marker = max(found, default=(-1, ""))
    return marker.title() if index >= 0 else None


def _extract_disclosures(text: str) -> list[dict[str, object]]:
    disclosures = []
    for name, strong_patterns, weak_patterns in DISCLOSURES:
        match = next((candidate for pattern in strong_patterns if (candidate := re.search(pattern, text, re.IGNORECASE))), None)
        status = "explicitly_disclosed" if match else "vague" if any(re.search(pattern, text, re.IGNORECASE) for pattern in weak_patterns) else "not_identified"
        excerpt = _excerpt(text, match) if match else None
        value: str | list[str] | None = excerpt
        if name == "personal_data_categories" and match:
            categories = ("name", "email", "phone", "address", "location", "device", "payment", "account", "identifier")
            value = sorted({category for category in categories if re.search(rf"\b{category}\b", text, re.IGNORECASE)})
        disclosures.append({
            "name": name,
            "status": status,
            "value": value,
            "section": _section_for(text, match.start()) if match else None,
            "evidence": [excerpt] if excerpt else [],
            "confidence": "medium" if match else "low",
            "basis": "explicit_text_match" if match else "inferred_topic_match" if status == "vague" else "no_supporting_text",
        })
    return disclosures


def _quality_findings(text: str, disclosures: list[dict[str, object]]) -> list[dict[str, object]]:
    findings = []
    for disclosure in disclosures:
        if disclosure["status"] == "vague":
            findings.append({"kind": "vague_disclosure", "topic": disclosure["name"], "section": disclosure["section"], "explanation": "Related words appear, but the text does not provide enough contextual detail for an explicit disclosure.", "evidence": disclosure["evidence"], "confidence": "low"})
    retain_matches = list(re.finditer(r"(?:retain|store).{0,100}(?:indefinitely|permanently|forever)", text, re.IGNORECASE))
    for match in retain_matches[:3]:
        findings.append({"kind": "potentially_contradictory_or_unbounded", "topic": "retention", "section": _section_for(text, match.start()), "explanation": "The policy wording may describe unbounded retention; context and any stated exceptions require review.", "evidence": [_excerpt(text, match)], "confidence": "low"})
    return findings


def _topic_result(topic: str, patterns: tuple[str, ...], weak_patterns: tuple[str, ...], text: str) -> dict[str, object]:
    for pattern in patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            return {"topic": topic, "status": "identified", "explanation": "Relevant contextual language was found in the extracted policy text; this does not assess whether the disclosure is complete or adequate.", "evidence": [_excerpt(text, match)], "section": _section_for(text, match.start()), "confidence": "medium", "basis": "contextual_text_match"}
    for pattern in weak_patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            return {"topic": topic, "status": "uncertain", "explanation": "Related language was found, but the accessible text did not provide enough context to identify this topic confidently.", "evidence": [_excerpt(text, match)], "section": _section_for(text, match.start()), "confidence": "low", "basis": "weak_contextual_match"}
    return {"topic": topic, "status": "not_identified", "explanation": "No sufficiently specific supporting language was identified in the accessible extracted text.", "evidence": [], "section": None, "confidence": "low", "basis": "no_supporting_text"}


def analyze_privacy_policy(extraction: object) -> dict[str, object]:
    """Analyze only actual extracted text and retain bounded source excerpts."""
    source = extraction if isinstance(extraction, dict) else {}
    raw_text = _normalise(source.get("raw_text"))
    truncated_for_analysis = len(raw_text) > MAX_ANALYSIS_CHARACTERS
    raw_text = raw_text[:MAX_ANALYSIS_CHARACTERS]
    extraction_info = {
        "policy_url": source.get("policy_url") if isinstance(source.get("policy_url"), str) else None,
        "title": source.get("title") if isinstance(source.get("title"), str) else None,
        "status": source.get("status") if isinstance(source.get("status"), str) else "unavailable",
        "text_excerpt": source.get("text_excerpt") if isinstance(source.get("text_excerpt"), str) else None,
        "limitations": source.get("limitations") if isinstance(source.get("limitations"), list) else ["Policy extraction information was unavailable."],
    }
    if extraction_info["status"] != "extracted" or not raw_text:
        topics = [{"topic": topic, "status": "unavailable", "explanation": "No accessible privacy policy text was available for analysis.", "evidence": []} for topic, _, _ in TOPICS]
        disclosures = []
        quality_findings = []
    else:
        topics = [_topic_result(topic, patterns, weak, raw_text) for topic, patterns, weak in TOPICS]
        disclosures = _extract_disclosures(raw_text)
        quality_findings = _quality_findings(raw_text, disclosures)

    summary = {status: sum(item["status"] == status for item in topics) for status in ("identified", "not_identified", "uncertain", "unavailable")}
    limitations = [
        "Topic matching is based on accessible extracted text and does not assess the completeness, accuracy, or legal adequacy of a disclosure.",
        "An identified topic is not a GDPR, CCPA/CPRA, or DPDP compliance conclusion.",
        "No AI provider or NLP model is configured; deterministic contextual rules are used as a transparent fallback.",
    ]
    if truncated_for_analysis:
        limitations.append(f"Analysis was limited to the first {MAX_ANALYSIS_CHARACTERS:,} characters of the extracted policy.")
    return {
        "extraction": extraction_info,
        "topics": topics,
        "sections": [{"title": marker.title(), "evidence": [_excerpt(raw_text, match) for match in re.finditer(re.escape(marker), raw_text, re.IGNORECASE) if match.start() < len(raw_text)][:3]} for marker in SECTION_MARKERS if raw_text and re.search(re.escape(marker), raw_text, re.IGNORECASE)],
        "disclosures": disclosures,
        "quality_findings": quality_findings,
        "completeness": {
            "identified": sum(item["status"] == "explicitly_disclosed" for item in disclosures),
            "vague": sum(item["status"] == "vague" for item in disclosures),
            "not_identified": sum(item["status"] == "not_identified" for item in disclosures),
            "coverage": round(100 * sum(item["status"] == "explicitly_disclosed" for item in disclosures) / len(DISCLOSURES)) if disclosures else None,
            "note": "Text coverage indicator only; not a measure of legal completeness or adequacy.",
        },
        "summary": summary,
        "limitations": limitations,
    }
