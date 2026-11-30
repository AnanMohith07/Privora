"""Validated, versioned metadata for the existing compliance-rule catalog.

This catalog intentionally mirrors the nine current rules without changing
their assessment behavior or asserting that their legal interpretation was
validated. Historical versions should be appended, never overwritten.
"""

from dataclasses import dataclass
from datetime import date
from enum import StrEnum

from app.compliance.rules import COMPLIANCE_RULES, ComplianceRule
from app.compliance.sources import source_by_id


class CommencementStatus(StrEnum):
    ENACTED = "enacted"
    COMMENCED = "commenced"
    PARTIALLY_COMMENCED = "partially_commenced"
    NOT_YET_COMMENCED = "not_yet_commenced"
    UNKNOWN = "unknown"


@dataclass(frozen=True)
class RegulatoryRule:
    rule_id: str
    framework: str
    regulation_name: str
    jurisdiction: str
    legal_provision: str
    requirement_title: str
    requirement_description: str
    category: str
    source_id: str
    source_version: str
    enactment_date: date
    amendment_date: date | None
    amendment_source_id: str | None
    commencement_date: date | None
    commencement_status: CommencementStatus
    supersedes_rule_id: str | None
    valid_from: date
    valid_until: date | None
    applicability_conditions: str
    required_evidence: tuple[str, ...]
    evaluation_criteria: str
    related_recommendations: tuple[str, ...]
    migration_note: str | None = None

    @property
    def official_source_title(self) -> str:
        return source_by_id(self.source_id).title

    @property
    def official_source_url(self) -> str:
        return source_by_id(self.source_id).url

    def __post_init__(self) -> None:
        required = (
            self.rule_id, self.framework, self.regulation_name, self.jurisdiction,
            self.legal_provision, self.requirement_title,
            self.requirement_description, self.category, self.source_id,
            self.source_version, self.applicability_conditions,
            self.evaluation_criteria,
        )
        if any(not value.strip() for value in required):
            raise ValueError("Required regulatory rule metadata is missing")
        if not self.required_evidence or not self.related_recommendations:
            raise ValueError("Required evidence and recommendations cannot be empty")
        if self.valid_until is not None and self.valid_until < self.valid_from:
            raise ValueError("Rule validity end cannot precede its start")
        if not isinstance(self.commencement_status, CommencementStatus):
            raise ValueError("Invalid commencement status")
        if self.framework not in {"GDPR", "CCPA/CPRA", "DPDP Act 2023"}:
            raise ValueError("Unknown regulatory framework")
        source = source_by_id(self.source_id)
        if source.framework != self.framework or source.jurisdiction != self.jurisdiction:
            raise ValueError("Rule framework and jurisdiction must match its source")
        if self.commencement_date and self.commencement_date > AS_OF_DATE:
            if self.commencement_status not in {
                CommencementStatus.NOT_YET_COMMENCED,
                CommencementStatus.PARTIALLY_COMMENCED,
            }:
                raise ValueError("Future commencement date must use not_yet_commenced status")
        if self.commencement_status in {
            CommencementStatus.COMMENCED,
            CommencementStatus.PARTIALLY_COMMENCED,
        } and self.commencement_date is None:
            raise ValueError("Commenced rules require a commencement date")
        if self.amendment_source_id:
            amendment_source = source_by_id(self.amendment_source_id)
            if amendment_source.framework != self.framework:
                raise ValueError("Amendment source framework must match its rule")


CATALOG_VERSION = "privora-regulatory-catalog-2026-11-30.1"
AS_OF_DATE = date(2026, 11, 30)


_RULE_METADATA: dict[str, dict[str, object]] = {
    "gdpr-transparency": {
        "source_id": "eu-gdpr-2016-679-original", "enactment_date": date(2016, 4, 27),
        "commencement_date": date(2018, 5, 25), "status": CommencementStatus.COMMENCED,
        "category": "Transparency", "title": "Processing transparency and notices",
        "recommendation": "Check the complete notice and operational practice against the provision and applicable facts.",
        "note": "Combined Articles 12, 13 and 14 remain grouped; provision-specific criteria require later review.",
    },
    "gdpr-lawful-basis": {
        "source_id": "eu-gdpr-2016-679-original", "enactment_date": date(2016, 4, 27),
        "commencement_date": date(2018, 5, 25), "status": CommencementStatus.COMMENCED,
        "category": "Lawful processing", "title": "Lawful processing and selected legal basis",
        "recommendation": "Identify the services and purposes, then verify consent configuration and applicable lawful-basis facts.",
        "note": "Articles 5(1)(a), 6 and 7 combine distinct duties and alternative lawful bases; split during legal review.",
    },
    "gdpr-rights": {
        "source_id": "eu-gdpr-2016-679-original", "enactment_date": date(2016, 4, 27),
        "commencement_date": date(2018, 5, 25), "status": CommencementStatus.COMMENCED,
        "category": "Individual rights", "title": "Data subject rights",
        "recommendation": "Check the complete notice and operational practice against the provision and applicable facts.",
        "note": "Articles 12 and 15–22 group response procedure and multiple distinct rights.",
    },
    "gdpr-retention": {
        "source_id": "eu-gdpr-2016-679-original", "enactment_date": date(2016, 4, 27),
        "commencement_date": date(2018, 5, 25), "status": CommencementStatus.COMMENCED,
        "category": "Retention", "title": "Storage limitation and retention information",
        "recommendation": "Check the complete notice and operational practice against the provision and applicable facts.",
        "note": "Combines Article 5(1)(e) storage limitation with Article 13(2)(a) information duty.",
    },
    "ccpa-notice": {
        "source_id": "us-ca-ccpa-civil-code-current", "enactment_date": date(2018, 6, 28),
        "amendment_date": date(2020, 11, 3), "amendment_source_id": "us-ca-cpra-proposition-24",
        "commencement_date": date(2023, 1, 1),
        "status": CommencementStatus.COMMENCED, "category": "Transparency",
        "title": "Notice at collection and collection/use disclosures",
        "recommendation": "Check the complete notice and operational practice against the provision and applicable facts.",
        "note": "Civil Code section 1798.100(a)–(b) contains multiple notice/disclosure duties; validate pinpoint scope.",
    },
    "ccpa-sale-share-optout": {
        "source_id": "us-ca-ccpa-civil-code-current", "enactment_date": date(2018, 6, 28),
        "amendment_date": date(2020, 11, 3), "amendment_source_id": "us-ca-cpra-proposition-24",
        "commencement_date": date(2023, 1, 1),
        "status": CommencementStatus.COMMENCED, "category": "Opt-out rights",
        "title": "Opt-out of sale or sharing",
        "recommendation": "Identify the services and purposes, then verify consent configuration and applicable lawful-basis facts.",
        "note": "Sections 1798.120 and 1798.135 group opt-out rights and methods; individual applicability varies.",
    },
    "ccpa-rights": {
        "source_id": "us-ca-ccpa-civil-code-current", "enactment_date": date(2018, 6, 28),
        "amendment_date": date(2020, 11, 3), "amendment_source_id": "us-ca-cpra-proposition-24",
        "commencement_date": date(2023, 1, 1),
        "status": CommencementStatus.COMMENCED, "category": "Individual rights",
        "title": "Consumer disclosure rights and request methods",
        "recommendation": "Check the complete notice and operational practice against the provision and applicable facts.",
        "note": "Sections 1798.110, 1798.115, 1798.130 and 1798.145 span multiple duties and exceptions.",
    },
    "dpdp-notice": {
        "source_id": "in-dpdp-act-2023", "enactment_date": date(2023, 8, 11),
        "commencement_date": date(2027, 5, 13), "status": CommencementStatus.NOT_YET_COMMENCED,
        "category": "Transparency", "title": "Notice to data principal",
        "recommendation": "Check the complete notice and operational practice against the provision and applicable facts.",
        "note": "Section 5 commencement follows the 18-month phase in G.S.R. 843(E); date is calculated from notification publication.",
    },
    "dpdp-consent": {
        "source_id": "in-dpdp-act-2023", "enactment_date": date(2023, 8, 11),
        "commencement_date": date(2027, 5, 13), "status": CommencementStatus.PARTIALLY_COMMENCED,
        "category": "Lawful processing", "title": "Consent and specified legitimate uses",
        "recommendation": "Identify the services and purposes, then verify consent configuration and applicable lawful-basis facts.",
        "note": "Sections 6 and 7 are combined. Section 6(9) falls in the one-year phase; other cited provisions fall in the 18-month phase. Separate them and verify the notification schedule.",
    },
    "dpdp-rights-grievance": {
        "source_id": "in-dpdp-act-2023", "enactment_date": date(2023, 8, 11),
        "commencement_date": date(2027, 5, 13), "status": CommencementStatus.NOT_YET_COMMENCED,
        "category": "Rights and grievance", "title": "Data principal rights and grievance redressal",
        "recommendation": "Check the complete notice and operational practice against the provision and applicable facts.",
        "note": "Sections 11–14 combine rights, grievance, and nomination duties; split after provision-by-provision review.",
    },
}


def _migrate_rule(rule: ComplianceRule) -> RegulatoryRule:
    meta = _RULE_METADATA[rule.rule_id]
    source = source_by_id(str(meta["source_id"]))
    return RegulatoryRule(
        rule_id=rule.rule_id,
        framework=rule.framework,
        regulation_name=source.regulation_name,
        jurisdiction=source.jurisdiction,
        legal_provision=rule.reference,
        requirement_title=str(meta["title"]),
        requirement_description=rule.requirement,
        category=str(meta["category"]),
        source_id=source.source_id,
        source_version=source.version,
        enactment_date=meta["enactment_date"],
        amendment_date=meta.get("amendment_date"),
        amendment_source_id=meta.get("amendment_source_id"),
        commencement_date=meta["commencement_date"],
        commencement_status=meta["status"],
        supersedes_rule_id=None,
        valid_from=(
            source_by_id(str(meta["amendment_source_id"])).effective_date
            if meta.get("amendment_source_id")
            else source.publication_date
        ) or AS_OF_DATE,
        valid_until=None,
        applicability_conditions=rule.applicability,
        required_evidence=rule.required_evidence,
        evaluation_criteria=rule.assessment_criteria,
        related_recommendations=(str(meta["recommendation"]),),
        migration_note=str(meta["note"]),
    )


REGULATORY_RULES: tuple[RegulatoryRule, ...] = tuple(
    _migrate_rule(rule) for rule in COMPLIANCE_RULES
)
RULE_VERSIONS: dict[str, tuple[RegulatoryRule, ...]] = {
    rule.rule_id: (rule,) for rule in REGULATORY_RULES
}


def get_rule(rule_id: str, *, as_of: date = AS_OF_DATE) -> RegulatoryRule | None:
    """Return catalog version active on date; historical versions are append-only."""
    versions = RULE_VERSIONS.get(rule_id, ())
    return next((rule for rule in reversed(versions) if
                 rule.valid_from <= as_of and
                 (rule.valid_until is None or as_of <= rule.valid_until)), None)


def knowledge_base() -> list[dict[str, object]]:
    """Return structured rule metadata without changing the legacy serializer."""
    from dataclasses import asdict

    return [
        {
            **asdict(rule),
            "official_source_title": rule.official_source_title,
            "official_source_url": rule.official_source_url,
        }
        for rule in REGULATORY_RULES
    ]
