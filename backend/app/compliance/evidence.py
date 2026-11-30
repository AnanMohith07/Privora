"""Evidence records and cautious rule-level evidence assessment.

This layer describes observations and their limits. It never converts browser
observations into a legal violation or changes legacy scores and findings.
"""

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from hashlib import sha256
import json
from typing import Literal, Mapping, Sequence
from urllib.parse import urlparse

from app.compliance.applicability import ApplicabilityStatus
from app.compliance.catalog import CATALOG_VERSION, RegulatoryRule, get_rule
from app.compliance.rules import COMPLIANCE_RULES

EvidenceType = Literal[
    "cookie_observation",
    "tracker_observation",
    "third_party_domain",
    "consent_banner_observation",
    "consent_mechanism_observation",
    "consent_behavior_observation",
    "privacy_policy_excerpt",
    "privacy_policy_topic_detection",
    "privacy_policy_disclosure",
    "form_personal_data_collection",
    "website_metadata",
]
EvidenceStatus = Literal["observed", "not_observed", "unavailable", "insufficient"]
EvidenceConfidence = Literal["low", "medium", "high"]
EvaluationStatus = Literal[
    "supported", "potential_gap", "insufficient_evidence", "not_evaluated"
]

_TOPIC_RULES: dict[str, tuple[str, ...]] = {
    "Personal Data Collection": ("gdpr-transparency", "ccpa-notice", "dpdp-notice"),
    "Processing Purposes": ("gdpr-lawful-basis", "dpdp-consent"),
    "Third-Party Data Sharing": ("ccpa-sale-share-optout",),
    "Cookie and Tracking Disclosure": (
        "gdpr-lawful-basis", "ccpa-sale-share-optout", "dpdp-consent",
    ),
    "Data Retention": ("gdpr-retention",),
    "User Privacy Rights": ("gdpr-rights", "ccpa-rights", "dpdp-rights-grievance"),
}
_DISCLOSURE_RULES: dict[str, tuple[str, ...]] = {
    "personal_data_categories": ("gdpr-transparency", "ccpa-notice", "dpdp-notice"),
    "collection_purposes": ("gdpr-transparency", "ccpa-notice", "dpdp-notice"),
    "processing_lawful_basis": ("gdpr-lawful-basis", "dpdp-consent"),
    "third_party_sharing": ("ccpa-sale-share-optout",),
    "cookie_tracking": ("gdpr-lawful-basis", "ccpa-sale-share-optout", "dpdp-consent"),
    "retention": ("gdpr-retention",),
    "user_rights": ("gdpr-rights", "ccpa-rights", "dpdp-rights-grievance"),
    "request_procedure": ("gdpr-rights", "ccpa-rights", "dpdp-rights-grievance"),
    "contact_grievance": ("dpdp-rights-grievance",),
}
_COOKIE_RULES = ("gdpr-lawful-basis", "ccpa-sale-share-optout", "dpdp-consent")
_CONSENT_RULES = ("gdpr-lawful-basis", "dpdp-consent")
_THIRD_PARTY_RULES = ("gdpr-lawful-basis", "ccpa-sale-share-optout", "dpdp-consent")


@dataclass(frozen=True)
class EvidenceRecord:
    """A traceable scanner observation or an explicit observation limitation."""

    evidence_id: str
    evidence_type: EvidenceType
    source_url: str
    source_location: str | None
    observed_value: str
    related_rule_ids: tuple[str, ...]
    observation_timestamp: datetime
    status: EvidenceStatus
    confidence: EvidenceConfidence
    explanation: str

    def __post_init__(self) -> None:
        if not all(isinstance(value, str) for value in (
            self.evidence_id, self.evidence_type, self.source_url,
            self.observed_value, self.status, self.confidence, self.explanation,
        )):
            raise ValueError("Evidence identifiers and labels must be strings")
        valid_types = {
            "cookie_observation", "tracker_observation", "third_party_domain",
            "consent_banner_observation", "consent_mechanism_observation",
            "consent_behavior_observation", "privacy_policy_excerpt",
            "privacy_policy_topic_detection", "privacy_policy_disclosure",
            "form_personal_data_collection", "website_metadata",
        }
        if self.evidence_type not in valid_types:
            raise ValueError("Unsupported evidence type")
        if self.status not in {"observed", "not_observed", "unavailable", "insufficient"}:
            raise ValueError("Unsupported evidence status")
        if self.confidence not in {"low", "medium", "high"}:
            raise ValueError("Unsupported evidence confidence")
        if not self.evidence_id.strip() or not self.observed_value.strip():
            raise ValueError("Evidence ID and observed value are required")
        parsed = urlparse(self.source_url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("Evidence source URL must be an absolute HTTP or HTTPS URL")
        if not isinstance(self.observation_timestamp, datetime) or self.observation_timestamp.tzinfo is None:
            raise ValueError("Evidence observation timestamp must be timezone-aware")
        if not self.explanation.strip():
            raise ValueError("Evidence explanation is required")
        if not isinstance(self.related_rule_ids, (tuple, list)):
            raise ValueError("Related rule IDs must be a sequence")
        if any(not isinstance(rule_id, str) for rule_id in self.related_rule_ids):
            raise ValueError("Related rule IDs must be strings")
        if any(not rule_id.strip() for rule_id in self.related_rule_ids):
            raise ValueError("Related rule IDs cannot be empty")

    def to_dict(self) -> dict[str, object]:
        value = asdict(self)
        value["observation_timestamp"] = self.observation_timestamp.isoformat()
        value["related_rule_ids"] = list(self.related_rule_ids)
        return value


def _json_value(value: object) -> str:
    if isinstance(value, str):
        return value
    return json.dumps(value, ensure_ascii=False, sort_keys=True, default=str)


def _record(
    records: list[EvidenceRecord],
    *,
    evidence_type: EvidenceType,
    source_url: str,
    source_location: str | None,
    observed_value: object,
    related_rule_ids: Sequence[str],
    status: EvidenceStatus,
    confidence: EvidenceConfidence,
    explanation: str,
    observation_timestamp: datetime,
) -> None:
    value = _json_value(observed_value)
    identity = "|".join((
        evidence_type, source_url, source_location or "", value, status,
        ",".join(sorted(related_rule_ids)), observation_timestamp.isoformat(),
    ))
    evidence_id = f"ev_{sha256(identity.encode('utf-8')).hexdigest()[:20]}"
    records.append(EvidenceRecord(
        evidence_id=evidence_id,
        evidence_type=evidence_type,
        source_url=source_url,
        source_location=source_location,
        observed_value=value,
        related_rule_ids=tuple(related_rule_ids),
        observation_timestamp=observation_timestamp,
        status=status,
        confidence=confidence,
        explanation=explanation,
    ))


def collect_evidence(
    scan: Mapping[str, object], *, observation_timestamp: datetime | None = None
) -> list[EvidenceRecord]:
    """Normalize existing scanner output; do not perform any new website scan."""
    if not isinstance(scan, Mapping):
        raise ValueError("Scan evidence must be a mapping")
    website = scan.get("website")
    if not isinstance(website, str) or not website.strip():
        raise ValueError("Scan evidence requires a website URL")
    website_url = website.strip()
    timestamp = observation_timestamp or datetime.now(timezone.utc)
    if timestamp.tzinfo is None:
        raise ValueError("Evidence collection timestamp must be timezone-aware")
    records: list[EvidenceRecord] = []

    for field in ("title", "meta_description"):
        value = scan.get(field)
        if isinstance(value, str) and value.strip():
            _record(
                records, evidence_type="website_metadata", source_url=website_url,
                source_location=f"document metadata: {field}", observed_value=value,
                related_rule_ids=("gdpr-transparency", "ccpa-notice", "dpdp-notice"),
                status="observed", confidence="low", observation_timestamp=timestamp,
                explanation="Page metadata was observed, but it does not establish a required privacy disclosure.",
            )

    cookies = scan.get("cookies")
    if isinstance(cookies, list):
        for index, cookie in enumerate(cookies):
            if not isinstance(cookie, Mapping):
                continue
            location = "cookie store entry " + str(index)
            if cookie.get("name"):
                location = f"cookie {cookie.get('domain', 'unknown domain')} / {cookie.get('path', '/')} / {cookie['name']}"
            _record(
                records, evidence_type="cookie_observation", source_url=website_url,
                source_location=location, observed_value=cookie, related_rule_ids=_COOKIE_RULES,
                status="observed", confidence="low", observation_timestamp=timestamp,
                explanation="Cookie attributes were observed in this browser context; this does not establish purpose, personal-data processing, tracking, or consent requirements.",
            )

    domain_rows = scan.get("third_party_domain_analysis")
    if isinstance(domain_rows, list):
        for row in domain_rows:
            if not isinstance(row, Mapping):
                continue
            domain = row.get("domain")
            if not isinstance(domain, str) or not domain:
                continue
            _record(
                records, evidence_type="third_party_domain", source_url=website_url,
                source_location=f"observed network request host: {domain}", observed_value=row,
                related_rule_ids=_THIRD_PARTY_RULES, status="observed", confidence="low",
                observation_timestamp=timestamp,
                explanation="A third-party host was observed; a host or service label alone does not prove sale, sharing, tracking, or a legal purpose.",
            )
            if row.get("category") in {"Analytics", "Advertising / Marketing"}:
                _record(
                    records, evidence_type="tracker_observation", source_url=website_url,
                    source_location=f"service-associated host: {domain}", observed_value=row,
                    related_rule_ids=_THIRD_PARTY_RULES, status="observed", confidence="low",
                    observation_timestamp=timestamp,
                    explanation="The curated domain label is a tracker-related indicator only; it does not prove the specific request purpose or tracking behavior.",
                )

    consent = scan.get("consent_analysis")
    if isinstance(consent, Mapping):
        detection = consent.get("interface_detected")
        state: EvidenceStatus = {
            "detected": "observed", "not_detected": "not_observed",
            "uncertain": "insufficient", "unavailable": "unavailable",
        }.get(detection, "unavailable")
        _record(
            records, evidence_type="consent_banner_observation", source_url=website_url,
            source_location="visible DOM snapshot", observed_value=consent,
            related_rule_ids=_CONSENT_RULES, status=state, confidence="low",
            observation_timestamp=timestamp,
            explanation="Visible consent-interface observations do not establish a valid legal basis, informed consent, or consent enforcement.",
        )
        controls = consent.get("detected_controls")
        if isinstance(controls, list):
            for index, control in enumerate(controls):
                if isinstance(control, Mapping):
                    _record(
                        records, evidence_type="consent_mechanism_observation", source_url=website_url,
                        source_location=f"visible control {index}: {control.get('label', 'unlabeled')}",
                        observed_value=control, related_rule_ids=_CONSENT_RULES,
                        status="observed", confidence="low", observation_timestamp=timestamp,
                        explanation="A consent-related control was visible; visibility alone does not establish its behavior or legal validity.",
                    )

    verification = scan.get("consent_verification")
    if isinstance(verification, Mapping) and isinstance(verification.get("findings"), list):
        for index, finding in enumerate(verification["findings"]):
            if not isinstance(finding, Mapping):
                continue
            behavior = finding.get("behavior")
            state = "observed" if behavior in {"suspected", "observed_no_new_domains"} else "insufficient"
            _record(
                records, evidence_type="consent_behavior_observation", source_url=website_url,
                source_location=f"isolated consent experiment {finding.get('choice', index)}",
                observed_value=finding, related_rule_ids=_CONSENT_RULES, status=state,
                confidence="low", observation_timestamp=timestamp,
                explanation="A bounded isolated sample records observed differences only; it does not determine tracking purpose, consent validity, or legal compliance.",
            )

    policy = scan.get("privacy_policy_analysis")
    extraction: Mapping[str, object] = {}
    policy_url = website_url
    extraction_status = "unavailable"
    if isinstance(policy, Mapping):
        extracted = policy.get("extraction")
        if isinstance(extracted, Mapping):
            extraction = extracted
            if isinstance(extracted.get("policy_url"), str):
                policy_url = extracted["policy_url"]
            if isinstance(extracted.get("status"), str):
                extraction_status = extracted["status"]
        topics = policy.get("topics")
        if isinstance(topics, list):
            for topic in topics:
                if not isinstance(topic, Mapping) or not isinstance(topic.get("topic"), str):
                    continue
                topic_name = topic["topic"]
                rule_ids = _TOPIC_RULES.get(topic_name, ())
                if not rule_ids:
                    continue
                topic_status = topic.get("status")
                evidence_state: EvidenceStatus = {
                    "identified": "observed",
                    "not_identified": "not_observed" if extraction_status == "extracted" else "unavailable",
                    "uncertain": "insufficient",
                    "unavailable": "unavailable",
                }.get(topic_status, "unavailable")
                _record(
                    records, evidence_type="privacy_policy_topic_detection", source_url=policy_url,
                    source_location=f"privacy policy topic: {topic_name}", observed_value=topic,
                    related_rule_ids=rule_ids, status=evidence_state, confidence="medium",
                    observation_timestamp=timestamp,
                    explanation="Topic detection is bounded keyword/context matching; it does not establish disclosure completeness or legal adequacy.",
                )
                excerpts = topic.get("evidence")
                if isinstance(excerpts, list):
                    for excerpt_index, excerpt in enumerate(excerpts):
                        if isinstance(excerpt, str) and excerpt.strip():
                            _record(
                                records, evidence_type="privacy_policy_excerpt", source_url=policy_url,
                                source_location=f"{topic.get('section') or topic_name}, excerpt {excerpt_index + 1}",
                                observed_value=excerpt, related_rule_ids=rule_ids, status="observed",
                                confidence="medium", observation_timestamp=timestamp,
                                explanation="This excerpt was found in extracted policy text; it supports wording presence only, not completeness or operational practice.",
                            )

        disclosures = policy.get("disclosures")
        if isinstance(disclosures, list):
            for disclosure in disclosures:
                if not isinstance(disclosure, Mapping) or not isinstance(disclosure.get("name"), str):
                    continue
                rule_ids = _DISCLOSURE_RULES.get(disclosure["name"], ())
                if not rule_ids:
                    continue
                disclosure_status = disclosure.get("status")
                state = "observed" if disclosure_status == "explicitly_disclosed" else (
                    "insufficient" if disclosure_status == "vague" else
                    "not_observed" if extraction_status == "extracted" else "unavailable"
                )
                _record(
                    records, evidence_type="privacy_policy_disclosure", source_url=policy_url,
                    source_location=f"privacy policy disclosure: {disclosure['name']}",
                    observed_value=disclosure, related_rule_ids=rule_ids, status=state,
                    confidence="medium", observation_timestamp=timestamp,
                    explanation="Disclosure matching identifies wording in a bounded text sample; it cannot verify legal sufficiency or fulfillment.",
                )

        quality_findings = policy.get("quality_findings")
        if isinstance(quality_findings, list):
            for index, item in enumerate(quality_findings):
                if isinstance(item, Mapping) and item.get("topic") == "retention":
                    _record(
                        records, evidence_type="privacy_policy_excerpt", source_url=policy_url,
                        source_location=f"privacy policy quality finding {index}", observed_value=item,
                        related_rule_ids=("gdpr-retention",), status="observed", confidence="low",
                        observation_timestamp=timestamp,
                        explanation="The policy wording may describe unbounded retention; context and actual retention practices require review.",
                    )

    _record(
        records, evidence_type="form_personal_data_collection", source_url=website_url,
        source_location="scanner collection scope", observed_value="Forms, field values, and submission payloads are not collected by this scanner.",
        related_rule_ids=("gdpr-transparency", "ccpa-notice", "dpdp-notice"),
        status="not_observed", confidence="low", observation_timestamp=timestamp,
        explanation="Form and submission data were not observed because this scanner does not collect them; this is not evidence that the website does not collect personal data.",
    )

    unique: dict[str, EvidenceRecord] = {}
    for record in records:
        unique.setdefault(record.evidence_id, record)
    return list(unique.values())


def _as_mapping(value: object) -> Mapping[str, object]:
    return value if isinstance(value, Mapping) else {}


def evaluate_evidence(
    scan: Mapping[str, object],
    applicability_results: Sequence[Mapping[str, object]] | None,
    *,
    evaluation_date: datetime | None = None,
) -> dict[str, object]:
    """Evaluate existing rule requirements against traceable observations."""
    if not isinstance(scan, Mapping):
        raise ValueError("Scan data must be a mapping")
    observed_at = evaluation_date or datetime.now(timezone.utc)
    if observed_at.tzinfo is None:
        raise ValueError("Evidence assessment timestamp must be timezone-aware")
    evidence = collect_evidence(scan, observation_timestamp=observed_at)
    by_rule: dict[str, list[EvidenceRecord]] = {}
    for record in evidence:
        for rule_id in record.related_rule_ids:
            by_rule.setdefault(rule_id, []).append(record)

    applicability_by_id: dict[str, Mapping[str, object]] = {}
    if applicability_results is not None:
        if not isinstance(applicability_results, Sequence) or isinstance(applicability_results, (str, bytes)):
            raise ValueError("Applicability results must be a sequence")
        for result in applicability_results:
            if not isinstance(result, Mapping) or not isinstance(result.get("rule_id"), str):
                raise ValueError("Each applicability result needs a rule ID")
            if result["rule_id"] in applicability_by_id:
                raise ValueError(f"Duplicate applicability result for {result['rule_id']}")
            applicability_by_id[result["rule_id"]] = result

    scan_date = observed_at.date()
    evaluations = []
    recommendations = []
    for legacy_rule in COMPLIANCE_RULES:
        rule = get_rule(legacy_rule.rule_id, as_of=scan_date)
        if rule is None:
            evaluations.append(_not_evaluated(
                legacy_rule.rule_id, legacy_rule.framework, "No regulatory catalog version is valid on the evaluation date.",
                [], ["A valid regulatory catalog version"], observed_at,
            ))
            continue
        applicability = applicability_by_id.get(rule.rule_id)
        applicability_status = applicability.get("status") if applicability else "unknown"
        if applicability and (
            applicability.get("catalog_version") != CATALOG_VERSION
            or applicability.get("evaluation_date") != scan_date.isoformat()
        ):
            applicability_status = "unknown"
        related = by_rule.get(rule.rule_id, [])
        result = _evaluate_rule(rule, applicability_status, related, scan, observed_at)
        evaluations.append(result)
        if result["status"] == "potential_gap":
            linked = [record for record in related if record.evidence_id in result["evidence_ids"]]
            recommendations.append({
                "related_rule_id": rule.rule_id,
                "finding_explanation": result["explanation"],
                "supporting_evidence": [record.to_dict() for record in linked],
                "suggested_corrective_action": rule.related_recommendations[0],
                "additional_verification_required": result["additional_information_required"],
                "disclaimer": "Automated review prompt only; verify facts and legal requirements with qualified reviewers.",
            })

    return {
        "catalog_version": CATALOG_VERSION,
        "evaluated_at": observed_at.isoformat(),
        "records": [record.to_dict() for record in evidence],
        "results": evaluations,
        "recommendations": recommendations,
        "limitations": [
            "Evidence records describe a bounded browser scan and policy-text sample only.",
            "Observed wording and browser behavior do not establish legal sufficiency, personal-data processing purpose, or operational practice.",
            "The scanner does not retain event-level timestamps; record timestamps mark evidence normalization time.",
            "A potential gap is a prompt for verification, not a legal violation or compliance conclusion.",
            "Forms and submission payloads are not inspected by the existing scanner.",
        ],
    }


def _evaluate_rule(
    rule: RegulatoryRule,
    applicability_status: object,
    evidence: Sequence[EvidenceRecord],
    scan: Mapping[str, object],
    timestamp: datetime,
) -> dict[str, object]:
    linked = [record for record in evidence if record.evidence_id]
    ids = [record.evidence_id for record in linked]
    additional = list(rule.required_evidence)
    limitations = [
        "Evidence supports wording or observed behavior only; completeness and real-world practice were not verified."
    ]
    if rule.migration_note:
        limitations.append(rule.migration_note)

    if applicability_status != "applicable":
        explanation = (
            "Requirement was not evaluated because applicability is not established."
            if applicability_status == "unknown"
            else "Requirement was not evaluated because applicability was determined not applicable."
        )
        if applicability_status not in {"unknown", "not_applicable"}:
            applicability_status = "unknown"
            explanation = "Applicability result is missing or invalid; requirement was not evaluated."
        return {
            **_base_result(rule, "not_evaluated", explanation, ids, additional, limitations, timestamp),
            "applicability_status": applicability_status,
        }

    policy_topics = _policy_topics(scan)
    policy_analysis = _as_mapping(scan.get("privacy_policy_analysis"))
    extraction = _as_mapping(policy_analysis.get("extraction"))
    extraction_status = extraction.get("status")
    topic_name = legacy_rule_policy_topic(rule.rule_id)
    topic = policy_topics.get(topic_name) if topic_name else None
    topic_status = topic.get("status") if topic else None
    decision_evidence = [
        record for record in linked
        if record.evidence_type not in {"website_metadata", "form_personal_data_collection"}
        and record.status != "unavailable"
    ]
    quality = policy_analysis.get("quality_findings")
    retention_warning = rule.rule_id == "gdpr-retention" and isinstance(quality, list) and any(
        isinstance(item, Mapping) and item.get("kind") == "potentially_contradictory_or_unbounded"
        for item in quality
    )
    consent_warning = rule.rule_id in {"gdpr-lawful-basis", "dpdp-consent"} and any(
        record.evidence_type == "consent_behavior_observation"
        and record.status == "observed"
        and _value_field_equals(record.observed_value, "behavior", "suspected")
        for record in linked
    )
    relevant_topic_record = [
        record for record in linked
        if record.evidence_type == "privacy_policy_topic_detection"
        and record.source_location == f"privacy policy topic: {topic_name}"
    ]

    if retention_warning or consent_warning:
        status: EvaluationStatus = "potential_gap"
        explanation = (
            "Policy wording may describe unbounded retention; verify context and actual retention configuration."
            if retention_warning else
            "An isolated reject sample showed behavior that merits review; this does not establish tracking purpose, consent validity, or unlawful processing."
        )
        selected_ids = [record.evidence_id for record in linked if (
            record.evidence_type == "privacy_policy_excerpt" if retention_warning
            else record.evidence_type == "consent_behavior_observation"
        )]
    elif topic_status == "not_identified" and extraction_status == "extracted":
        status = "potential_gap"
        explanation = "The topic was not identified in the extracted policy sample; a disclosure elsewhere or outside the bounded sample may exist. This is not proof of a legal deficiency."
        selected_ids = [record.evidence_id for record in relevant_topic_record]
    elif topic_status == "identified" and _supports_wording_presence(rule.rule_id):
        status = "supported"
        explanation = "Related disclosure wording was found in the extracted policy text. This supports wording presence only; it does not establish completeness, legal adequacy, or operational fulfillment."
        selected_ids = [record.evidence_id for record in relevant_topic_record]
    elif extraction_status in {"not_found", "blocked", "inaccessible", "empty", "unavailable"} and not decision_evidence:
        status = "not_evaluated"
        explanation = "No usable policy text or rule-relevant scanner evidence was available to evaluate this requirement."
        selected_ids = []
    elif decision_evidence:
        status = "insufficient_evidence"
        explanation = "Available browser or policy observations do not establish the full requirement; further organizational and operational evidence is needed."
        selected_ids = ids
    else:
        status = "not_evaluated"
        explanation = "No relevant scanner evidence was available to evaluate this requirement."
        selected_ids = []

    if extraction.get("limitations") and isinstance(extraction.get("limitations"), list):
        limitations.extend(str(item) for item in extraction["limitations"] if isinstance(item, str))
    if topic_status in {"uncertain", "unavailable"}:
        additional.append(f"Resolve privacy-policy topic evidence state: {topic_status}")
    return {
        **_base_result(rule, status, explanation, selected_ids, additional, limitations, timestamp),
        "applicability_status": "applicable",
    }


def legacy_rule_policy_topic(rule_id: str) -> str | None:
    """Reuse the legacy rule's existing scanner-topic association."""
    return next((rule.policy_topic for rule in COMPLIANCE_RULES if rule.rule_id == rule_id), None)


def _policy_topics(scan: Mapping[str, object]) -> dict[str, Mapping[str, object]]:
    analysis = _as_mapping(scan.get("privacy_policy_analysis"))
    topics = analysis.get("topics")
    if not isinstance(topics, list):
        return {}
    return {
        item["topic"]: item for item in topics
        if isinstance(item, Mapping) and isinstance(item.get("topic"), str)
    }


def _supports_wording_presence(rule_id: str) -> bool:
    return rule_id in {
        "gdpr-transparency", "ccpa-notice", "dpdp-notice",
        "gdpr-rights", "ccpa-rights", "dpdp-rights-grievance",
        "gdpr-retention",
    }


def _value_field_equals(value: str, field: str, expected: str) -> bool:
    try:
        parsed = json.loads(value)
    except json.JSONDecodeError:
        return False
    return isinstance(parsed, Mapping) and parsed.get(field) == expected


def _base_result(
    rule: RegulatoryRule,
    status: EvaluationStatus,
    explanation: str,
    evidence_ids: list[str],
    additional: list[str],
    limitations: list[str],
    timestamp: datetime,
) -> dict[str, object]:
    return {
        "rule_id": rule.rule_id,
        "framework": rule.framework,
        "legal_provision": rule.legal_provision,
        "requirement": rule.requirement_description,
        "status": status,
        "explanation": explanation,
        "evidence_ids": evidence_ids,
        "additional_information_required": list(dict.fromkeys(additional)),
        "limitations": list(dict.fromkeys(limitations)),
        "confidence": "medium" if status in {"supported", "potential_gap"} else "low",
        "evaluated_at": timestamp.isoformat(),
        "catalog_version": CATALOG_VERSION,
    }


def _not_evaluated(
    rule_id: str,
    framework: str,
    explanation: str,
    evidence_ids: list[str],
    additional: list[str],
    timestamp: datetime,
) -> dict[str, object]:
    return {
        "rule_id": rule_id,
        "framework": framework,
        "legal_provision": "Unavailable in the catalog for this date",
        "requirement": "Unavailable in the catalog for this date",
        "status": "not_evaluated",
        "applicability_status": "unknown",
        "explanation": explanation,
        "evidence_ids": evidence_ids,
        "additional_information_required": additional,
        "limitations": ["No current catalog rule metadata was available."],
        "confidence": "low",
        "evaluated_at": timestamp.isoformat(),
        "catalog_version": CATALOG_VERSION,
    }
