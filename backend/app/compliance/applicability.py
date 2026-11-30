"""Evidence-bounded regulatory applicability indicators.

This module does not infer organizational facts from a public website. Callers
must provide explicit facts with provenance; absent facts remain unknown.
"""

from dataclasses import dataclass
from datetime import date, datetime
from typing import Literal, Mapping, Sequence

from app.compliance.catalog import (
    AS_OF_DATE,
    CATALOG_VERSION,
    CommencementStatus,
    RegulatoryRule,
    get_rule,
)
from app.compliance.rules import COMPLIANCE_RULES

ApplicabilityStatus = Literal["applicable", "not_applicable", "unknown"]
EvidenceState = Literal["observed", "unavailable", "not_observed", "insufficient"]

_FRAMEWORK_ALIASES = {
    "GDPR": "GDPR",
    "CCPA": "CCPA/CPRA",
    "CCPA/CPRA": "CCPA/CPRA",
    "DPDP": "DPDP Act 2023",
    "DPDP Act 2023": "DPDP Act 2023",
}


@dataclass(frozen=True)
class ApplicabilityFact:
    """One explicit fact and its provenance or observation state."""

    state: EvidenceState
    value: bool | None
    source: str
    description: str

    @classmethod
    def parse(cls, key: str, value: object) -> "ApplicabilityFact":
        if not isinstance(value, Mapping):
            raise ValueError(f"Applicability fact '{key}' must be an object")
        state = value.get("state")
        if state not in {"observed", "unavailable", "not_observed", "insufficient"}:
            raise ValueError(f"Applicability fact '{key}' has invalid state")
        source, description = value.get("source"), value.get("description")
        if not isinstance(source, str) or not source.strip():
            raise ValueError(f"Applicability fact '{key}' needs a source")
        if not isinstance(description, str) or not description.strip():
            raise ValueError(f"Applicability fact '{key}' needs a description")
        fact_value = value.get("value")
        if state == "observed" and not isinstance(fact_value, bool):
            raise ValueError(f"Observed applicability fact '{key}' needs a boolean value")
        if state != "observed" and fact_value is not None:
            raise ValueError(f"Non-observed applicability fact '{key}' cannot assert a value")
        return cls(state, fact_value, source.strip(), description.strip())

    def as_dict(self, key: str) -> dict[str, object]:
        return {
            "fact_id": key,
            "state": self.state,
            "value": self.value,
            "source": self.source,
            "description": self.description,
        }


_GDPR_FACTS = (
    "personal_data_processing",
    "gdpr_eu_establishment",
    "gdpr_processing_in_context_of_eu_establishment",
    "gdpr_offers_goods_or_services_to_eu",
    "gdpr_monitors_behavior_in_eu",
)
_CCPA_FACTS = (
    "ccpa_qualifying_business",
    "ccpa_personal_information_processing",
    "ccpa_rule_specific_exemption_applies",
)
_DPDP_FACTS = (
    "dpdp_digital_personal_data_processing",
    "dpdp_territorial_scope",
    "dpdp_rule_specific_exclusion_applies",
)
_KNOWN_FACTS = set(_GDPR_FACTS) | set(_CCPA_FACTS) | set(_DPDP_FACTS) | {"ccpa_sale_or_sharing"}


class RegulatoryApplicabilityEngine:
    """Evaluate initial scope indicators using explicit, sourced facts only."""

    def __init__(self, *, catalog_version: str = CATALOG_VERSION):
        if not isinstance(catalog_version, str) or not catalog_version.strip():
            raise ValueError("Catalog version is required")
        self.catalog_version = catalog_version

    def evaluate(
        self,
        facts: Mapping[str, object] | None = None,
        selected_frameworks: Sequence[str] | None = None,
        evaluation_date: date = AS_OF_DATE,
    ) -> dict[str, object]:
        """Return per-rule indicators; never convert missing facts into negatives."""
        if facts is None:
            facts = {}
        if not isinstance(facts, Mapping):
            raise ValueError("Applicability facts must be a mapping")
        if not isinstance(evaluation_date, date) or isinstance(evaluation_date, datetime):
            raise ValueError("Evaluation date must be a date")
        if any(not isinstance(key, str) for key in facts):
            raise ValueError("Applicability fact identifiers must be strings")
        unknown_facts = set(facts) - _KNOWN_FACTS
        if unknown_facts:
            raise ValueError(f"Unsupported applicability facts: {', '.join(sorted(unknown_facts))}")

        selected = self._normalize_frameworks(selected_frameworks)
        parsed_facts = {key: ApplicabilityFact.parse(key, value) for key, value in facts.items()}
        results = []
        for legacy_rule in COMPLIANCE_RULES:
            framework = legacy_rule.framework
            if framework not in selected:
                continue
            rule = get_rule(legacy_rule.rule_id, as_of=evaluation_date)
            if rule is None:
                result = self._result(
                    legacy_rule.rule_id, framework, "unknown",
                    "No catalog version is valid for this rule on the evaluation date.",
                    [], ["A valid historical or current catalog version"], "low", evaluation_date,
                )
            else:
                result = self._evaluate_rule(rule, parsed_facts, evaluation_date)
            results.append(result)
        return {
            "evaluation_date": evaluation_date.isoformat(),
            "catalog_version": self.catalog_version,
            "results": results,
            "limitations": [
                "These are initial applicability indicators, not legal determinations.",
                "Website scans do not establish organization location, revenue, entity status, statutory exemptions, or legal processing purposes.",
                "Observed browser artifacts alone do not establish personal-data processing or regulatory scope.",
            ],
        }

    @staticmethod
    def _normalize_frameworks(frameworks: Sequence[str] | None) -> set[str]:
        if frameworks is None:
            return {"GDPR", "CCPA/CPRA", "DPDP Act 2023"}
        if isinstance(frameworks, (str, bytes)) or not isinstance(frameworks, Sequence):
            raise ValueError("Selected frameworks must be a sequence")
        if not frameworks:
            raise ValueError("At least one framework must be selected")
        normalized: set[str] = set()
        for framework in frameworks:
            if not isinstance(framework, str) or framework not in _FRAMEWORK_ALIASES:
                raise ValueError(f"Unsupported framework: {framework!r}")
            normalized.add(_FRAMEWORK_ALIASES[framework])
        return normalized

    def _evaluate_rule(
        self,
        rule: RegulatoryRule,
        facts: Mapping[str, ApplicabilityFact],
        evaluation_date: date,
    ) -> dict[str, object]:
        rule_facts = self._facts_for(rule, facts)
        supporting = [fact.as_dict(key) for key, fact in rule_facts.items() if fact.state == "observed"]
        missing = self._missing_information(rule, facts)

        commencement_status, commencement_reason = self._commencement(rule, evaluation_date)
        if commencement_status is not None:
            commencement_evidence = {
                "fact_id": "catalog_commencement_metadata",
                "state": "observed" if rule.commencement_date else "insufficient",
                "value": rule.commencement_status.value,
                "source": rule.source_id,
                "description": commencement_reason,
            }
            return self._result(
                rule.rule_id, rule.framework, commencement_status, commencement_reason,
                [*supporting, commencement_evidence], missing,
                "medium" if rule.commencement_date else "low", evaluation_date,
                rule=rule,
                evidence_context=[fact.as_dict(key) for key, fact in rule_facts.items()],
            )

        if rule.framework == "GDPR":
            status, explanation = self._gdpr(rule_facts)
        elif rule.framework == "CCPA/CPRA":
            status, explanation = self._ccpa(rule, rule_facts)
        else:
            status, explanation = self._dpdp(rule_facts)

        if status == "unknown":
            missing = self._missing_information(rule, facts)
        return self._result(
            rule.rule_id, rule.framework, status, explanation, supporting, missing,
            "medium" if status != "unknown" else "low", evaluation_date,
            rule=rule,
            evidence_context=[fact.as_dict(key) for key, fact in rule_facts.items()],
        )

    @staticmethod
    def _commencement(
        rule: RegulatoryRule, evaluation_date: date
    ) -> tuple[ApplicabilityStatus | None, str]:
        if rule.valid_from > evaluation_date or (
            rule.valid_until is not None and evaluation_date > rule.valid_until
        ):
            return "unknown", "Catalog metadata has no rule version valid on this date."
        if rule.commencement_status == CommencementStatus.UNKNOWN:
            return "unknown", "Catalog does not establish the provision's commencement status."
        if rule.commencement_date is None:
            if rule.commencement_status == CommencementStatus.COMMENCED:
                return "unknown", "Catalog marks the rule commenced but has no commencement date."
            return "unknown", "Catalog does not provide enough commencement metadata."
        if evaluation_date < rule.commencement_date:
            if rule.commencement_status == CommencementStatus.PARTIALLY_COMMENCED:
                return "unknown", "This grouped rule is only partially commenced; the catalog does not isolate the applicable duty."
            return "not_applicable", "This provision is not commenced as of the evaluation date; this is not a future-scope determination."
        if rule.commencement_status == CommencementStatus.PARTIALLY_COMMENCED:
            return None, "Grouped commencement date has passed; evaluate remaining scope facts."
        if rule.commencement_status in {
            CommencementStatus.ENACTED,
            CommencementStatus.NOT_YET_COMMENCED,
        }:
            return None, "Commencement date has passed; evaluate remaining scope facts."
        return None, ""

    @staticmethod
    def _facts_for(
        rule: RegulatoryRule, facts: Mapping[str, ApplicabilityFact]
    ) -> dict[str, ApplicabilityFact]:
        required = (
            _GDPR_FACTS if rule.framework == "GDPR"
            else _CCPA_FACTS if rule.framework == "CCPA/CPRA"
            else _DPDP_FACTS
        )
        result = {key: facts[key] for key in required if key in facts}
        if rule.framework == "CCPA/CPRA" and rule.rule_id == "ccpa-sale-share-optout":
            if "ccpa_sale_or_sharing" in facts:
                result["ccpa_sale_or_sharing"] = facts["ccpa_sale_or_sharing"]
        return result

    @staticmethod
    def _state_value(facts: Mapping[str, ApplicabilityFact], key: str) -> bool | None:
        fact = facts.get(key)
        return fact.value if fact and fact.state == "observed" else None

    @classmethod
    def _gdpr(cls, facts: Mapping[str, ApplicabilityFact]) -> tuple[ApplicabilityStatus, str]:
        processing = cls._state_value(facts, "personal_data_processing")
        establishment = cls._state_value(facts, "gdpr_eu_establishment")
        processing_context = cls._state_value(
            facts, "gdpr_processing_in_context_of_eu_establishment"
        )
        establishment_route = (
            False if establishment is False or processing_context is False
            else True if establishment is True and processing_context is True
            else None
        )
        territory = [
            establishment_route,
            cls._state_value(facts, "gdpr_offers_goods_or_services_to_eu"),
            cls._state_value(facts, "gdpr_monitors_behavior_in_eu"),
        ]
        if processing is False:
            return "not_applicable", "Explicit evidence indicates personal-data processing is absent for this assessment context."
        if processing is True and any(value is True for value in territory):
            return "applicable", "Explicit evidence supports personal-data processing and at least one GDPR territorial-scope condition."
        if processing is True and all(value is False for value in territory):
            return "not_applicable", "Explicit evidence supports personal-data processing but excludes all represented GDPR territorial-scope conditions."
        return "unknown", "Available evidence does not establish both personal-data processing and a GDPR territorial-scope condition."

    @classmethod
    def _ccpa(
        cls, rule: RegulatoryRule, facts: Mapping[str, ApplicabilityFact]
    ) -> tuple[ApplicabilityStatus, str]:
        business = cls._state_value(facts, "ccpa_qualifying_business")
        processing = cls._state_value(facts, "ccpa_personal_information_processing")
        exemption = cls._state_value(facts, "ccpa_rule_specific_exemption_applies")
        if business is False or processing is False or exemption is True:
            return "not_applicable", "Explicit evidence excludes a qualifying business, covered personal-information processing, or shows an applicable exemption."
        if business is not True or processing is not True or exemption is not False:
            return "unknown", "Qualifying-business tests, personal-information processing, and applicable exemptions need explicit evidence."
        if rule.rule_id == "ccpa-sale-share-optout":
            sale_share = cls._state_value(facts, "ccpa_sale_or_sharing")
            if sale_share is False:
                return "not_applicable", "Explicit evidence indicates this organization does not sell or share personal information for this assessment context."
            if sale_share is not True:
                return "unknown", "Sale/share facts are needed for this rule; cookies and analytics do not establish sale or sharing."
        return "applicable", "Explicit evidence supports qualifying-business status, covered processing, and no stated applicable exemption."

    @classmethod
    def _dpdp(cls, facts: Mapping[str, ApplicabilityFact]) -> tuple[ApplicabilityStatus, str]:
        processing = cls._state_value(facts, "dpdp_digital_personal_data_processing")
        territory = cls._state_value(facts, "dpdp_territorial_scope")
        exemption = cls._state_value(facts, "dpdp_rule_specific_exclusion_applies")
        if processing is False or territory is False or exemption is True:
            return "not_applicable", "Explicit evidence excludes digital personal-data processing or territorial scope, or establishes an applicable exclusion."
        if processing is True and territory is True and exemption is False:
            return "applicable", "Explicit evidence supports digital personal-data processing within territorial scope and no stated statutory exclusion."
        return "unknown", "Digital personal-data processing, territorial scope, and statutory exclusions need explicit evidence."

    @staticmethod
    def _missing_information(
        rule: RegulatoryRule,
        facts: Mapping[str, ApplicabilityFact],
    ) -> list[str]:
        required = (
            _GDPR_FACTS if rule.framework == "GDPR"
            else _CCPA_FACTS if rule.framework == "CCPA/CPRA"
            else _DPDP_FACTS
        )
        if rule.framework == "CCPA/CPRA" and rule.rule_id == "ccpa-sale-share-optout":
            required += ("ccpa_sale_or_sharing",)
        missing = []
        for key in required:
            fact = facts.get(key)
            if fact is None:
                missing.append(f"{key}: not provided")
            elif fact.state != "observed":
                missing.append(f"{key}: evidence {fact.state} ({fact.description})")
        qualification_fact = facts.get("ccpa_qualifying_business")
        if rule.framework == "CCPA/CPRA" and (
            qualification_fact is None or qualification_fact.state != "observed"
        ):
            missing.append("Documented entity classification and the relevant statutory revenue, processing-volume, and sale/share-revenue tests")
        if rule.framework == "DPDP Act 2023" and rule.commencement_status == CommencementStatus.PARTIALLY_COMMENCED:
            missing.append("Provision-level commencement mapping for the grouped rule")
        return list(dict.fromkeys(missing))

    def _result(
        self,
        rule_id: str,
        framework: str,
        status: ApplicabilityStatus,
        explanation: str,
        supporting_evidence: list[dict[str, object]],
        missing_information: list[str],
        confidence: str,
        evaluation_date: date,
        *,
        rule: RegulatoryRule | None = None,
        evidence_context: list[dict[str, object]] | None = None,
    ) -> dict[str, object]:
        result: dict[str, object] = {
            "rule_id": rule_id,
            "framework": framework,
            "status": status,
            "explanation": explanation,
            "supporting_evidence": supporting_evidence,
            "evidence_context": evidence_context or [],
            "missing_information": missing_information,
            "confidence": confidence,
            "evaluation_date": evaluation_date.isoformat(),
            "catalog_version": self.catalog_version,
        }
        if rule is not None:
            result["rule_metadata"] = {
                "legal_provision": rule.legal_provision,
                "source_id": rule.source_id,
                "source_version": rule.source_version,
                "source_title": rule.official_source_title,
                "source_url": rule.official_source_url,
                "valid_from": rule.valid_from.isoformat(),
                "valid_until": rule.valid_until.isoformat() if rule.valid_until else None,
                "commencement_date": rule.commencement_date.isoformat() if rule.commencement_date else None,
                "commencement_status": rule.commencement_status.value,
                "supersedes_rule_id": rule.supersedes_rule_id,
            }
        return result


def evaluate_applicability(
    facts: Mapping[str, object] | None = None,
    selected_frameworks: Sequence[str] | None = None,
    evaluation_date: date = AS_OF_DATE,
) -> dict[str, object]:
    """Convenience entry point using the current catalog version."""
    return RegulatoryApplicabilityEngine().evaluate(facts, selected_frameworks, evaluation_date)
