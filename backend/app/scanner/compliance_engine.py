"""Selected, explainable regulatory indicators; not a legal compliance opinion."""

from dataclasses import asdict, dataclass
from typing import Literal

AssessmentStatus = Literal["compliant", "potential_issue", "non_compliant", "inconclusive"]


@dataclass(frozen=True)
class ComplianceRule:
    rule_id: str
    framework: str
    reference: str
    requirement: str
    applicability: str
    required_evidence: tuple[str, ...]
    assessment_criteria: str
    risk_category: str
    policy_topic: str | None = None


# A deliberately small catalogue of provisions relevant to observable notices,
# rights and consent. Applicability requires organizational/legal facts outside a scan.
COMPLIANCE_RULES: tuple[ComplianceRule, ...] = (
    ComplianceRule("gdpr-transparency", "GDPR", "Articles 12, 13 and 14", "Provide transparent information about processing and required notice details.", "GDPR applies and the organization is controller for the processing.", ("Accessible privacy notice", "Collection and processing disclosures"), "Policy topic evidence is only an indicator; missing text is not proof a notice is absent.", "Transparency", "Personal Data Collection"),
    ComplianceRule("gdpr-lawful-basis", "GDPR", "Articles 5(1)(a), 6 and 7", "Process personal data lawfully and demonstrate consent where consent is the selected basis.", "Personal data processing occurs; lawful basis and purpose must be established by the controller.", ("Processing purposes", "Lawful basis", "Consent records where applicable"), "Browser observations cannot establish the selected lawful basis or valid consent.", "Lawful processing", "Processing Purposes"),
    ComplianceRule("gdpr-rights", "GDPR", "Articles 12 and 15–22", "Facilitate applicable data subject rights.", "Data subject rights apply to the processing and no statutory exception controls.", ("Rights disclosures", "Operational request mechanisms"), "Policy text may disclose rights but cannot verify operational fulfillment.", "Individual rights", "User Privacy Rights"),
    ComplianceRule("gdpr-retention", "GDPR", "Article 5(1)(e) and Article 13(2)(a)", "Keep identifiable data no longer than necessary and inform individuals of retention periods or criteria.", "Personal data is processed under GDPR.", ("Retention periods or criteria", "Actual retention configuration"), "Policy mention is not evidence of actual deletion or retention practice.", "Retention", "Data Retention"),
    ComplianceRule("ccpa-notice", "CCPA/CPRA", "Cal. Civ. Code § 1798.100(a)–(b)", "Provide required notice at or before collection and disclose applicable collection and use practices.", "Business and personal information meet CCPA/CPRA applicability thresholds and definitions.", ("Notice at collection", "Categories and purposes of collection"), "A privacy policy scan cannot establish applicability or notice timing.", "Transparency", "Personal Data Collection"),
    ComplianceRule("ccpa-sale-share-optout", "CCPA/CPRA", "Cal. Civ. Code §§ 1798.120 and 1798.135", "Provide applicable opt-out rights and mechanisms for sale or sharing of personal information.", "Business sells or shares personal information as defined by the statute; consumer and age conditions may apply.", ("Sale/share practices", "Opt-out mechanism", "Signals and honoring opt-outs"), "A third-party request or vendor domain alone does not establish sale or sharing.", "Opt-out rights", "Third-Party Data Sharing"),
    ComplianceRule("ccpa-rights", "CCPA/CPRA", "Cal. Civ. Code §§ 1798.110, 1798.115, 1798.130 and 1798.145", "Disclose applicable access, deletion, correction and other consumer rights and provide request methods.", "Business and consumer are covered; statutory exceptions may apply.", ("Rights disclosures", "Request submission methods", "Operational response evidence"), "Policy wording cannot verify identity checks or fulfillment.", "Individual rights", "User Privacy Rights"),
    ComplianceRule("dpdp-notice", "DPDP Act 2023", "Section 5", "Give notice describing personal data and purpose, with required information for consent requests.", "The Act applies to the processing and a notice is required for the applicable processing.", ("Personal data categories", "Specified purpose", "Notice accessibility"), "Text topic matching does not establish notice sufficiency or delivery timing.", "Transparency", "Personal Data Collection"),
    ComplianceRule("dpdp-consent", "DPDP Act 2023", "Sections 6 and 7", "Use valid consent where required or establish that a specified legitimate use applies.", "Personal data processing occurs; applicable Section 7 circumstances require facts beyond browser observation.", ("Consent and purpose records", "Applicable legitimate-use facts"), "Visible controls and request changes do not establish valid consent or legitimate use.", "Lawful processing", "Processing Purposes"),
    ComplianceRule("dpdp-rights-grievance", "DPDP Act 2023", "Sections 11–14", "Support applicable data principal rights, grievance redressal and nomination rights.", "The Act applies; the specific right and statutory conditions apply.", ("Rights and grievance disclosures", "Operational request channels"), "A disclosed contact does not establish timely or effective grievance handling.", "Rights and grievance", "User Privacy Rights"),
)


def knowledge_base() -> list[dict[str, object]]:
    return [asdict(rule) for rule in COMPLIANCE_RULES]


def _policy_topic(scan: dict[str, object], topic: str) -> dict[str, object] | None:
    analysis = scan.get("privacy_policy_analysis")
    topics = analysis.get("topics") if isinstance(analysis, dict) else None
    if isinstance(topics, list):
        return next((item for item in topics if isinstance(item, dict) and item.get("topic") == topic), None)
    return None


def _consent_behavior_indicators(scan: dict[str, object]) -> list[dict[str, object]]:
    verification = scan.get("consent_verification")
    findings = verification.get("findings") if isinstance(verification, dict) else None
    return [item for item in findings if isinstance(item, dict)] if isinstance(findings, list) else []


def evaluate_compliance(scan: dict[str, object]) -> dict[str, object]:
    findings: list[dict[str, object]] = []
    for rule in COMPLIANCE_RULES:
        topic = _policy_topic(scan, rule.policy_topic) if rule.policy_topic else None
        evidence: list[str] = []
        status: AssessmentStatus = "inconclusive"
        confidence = "low"
        explanation = "The available scan evidence cannot determine organizational applicability or legal sufficiency."
        recommendation = "Confirm applicability and review the complete processing context with qualified privacy counsel."
        if topic:
            evidence = [str(item) for item in topic.get("evidence", []) if isinstance(item, str)]
            topic_status = topic.get("status")
            if topic_status == "identified":
                status, confidence = "inconclusive", "low"
                explanation = "Related wording was identified in accessible policy text; adequacy and real-world practice were not verified."
                recommendation = "Check the complete notice and operational practice against the provision and applicable facts."
            elif topic_status == "not_identified":
                status, confidence = "potential_issue", "medium"
                explanation = "The topic was not identified in the bounded accessible policy text; a disclosure elsewhere or additional context may exist."
                recommendation = "Review the applicable notice and add clear disclosures or mechanisms if required."
            elif topic_status in {"uncertain", "unavailable"}:
                status = "inconclusive"
                explanation = "Policy evidence was uncertain or unavailable, so no conclusion is drawn."
                recommendation = "Provide accessible policy content and verify the applicable requirement manually."
        behavior = _consent_behavior_indicators(scan)
        relevant_behavior = [
            item for item in behavior
            if item.get("choice") == "reject" and item.get("behavior") == "suspected"
        ]
        if rule.rule_id in {"gdpr-lawful-basis", "dpdp-consent"} and relevant_behavior:
            status, confidence = "potential_issue", "low"
            evidence = [str(text) for item in relevant_behavior for text in item.get("evidence", []) if isinstance(text, str)]
            explanation = "The isolated reject sample showed external request or cookie behavior that merits review; this does not establish tracking purpose, consent validity, or legal non-compliance."
            recommendation = "Identify the services and purposes, then verify consent configuration and applicable lawful-basis facts."
        findings.append({
            "rule_id": rule.rule_id,
            "framework": rule.framework,
            "reference": rule.reference,
            "requirement": rule.requirement,
            "status": status,
            "risk_level": "medium" if status == "potential_issue" else "undetermined",
            "evidence": evidence,
            "explanation": explanation,
            "recommended_action": recommendation,
            "confidence": confidence,
            "applicability": rule.applicability,
            "applicability_status": "unknown",
            "missing_evidence": list(rule.required_evidence) if status in {"inconclusive", "potential_issue"} else [],
            "evidence_kind": "browser behavior and/or policy text indicator" if topic or relevant_behavior else "none",
        })
    frameworks = {}
    for framework in ("GDPR", "CCPA/CPRA", "DPDP Act 2023"):
        group = [item for item in findings if item["framework"] == framework]
        frameworks[framework] = {
            "total": len(group),
            **{status: sum(item["status"] == status for item in group) for status in ("compliant", "potential_issue", "non_compliant", "inconclusive")},
        }
    scorecard = calculate_scores(findings)
    recommendations = generate_recommendations(findings)
    return {
        "assessment_scope": "Selected automated indicators only; not a legal opinion or compliance certification.",
        "framework_summaries": frameworks,
        "scores": scorecard,
        "risk_distribution": {level: sum(item["risk_level"] == level and item["status"] in {"potential_issue", "non_compliant"} for item in findings) for level in ("critical", "high", "medium", "low")},
        "recommendations": recommendations,
        "findings": findings,
        "scoring_method": "Only findings with known applicability are scored. Inconclusive and unknown-applicability findings are excluded. Potential issue penalties are weighted by risk and confidence; this is a technical indicator score, not a legal compliance measure.",
        "limitations": [
            "Only selected provisions are represented; this is not full GDPR, CCPA/CPRA or DPDP Act coverage.",
            "Scanner evidence cannot establish legal applicability, lawful basis, notice delivery, organizational practices or statutory exceptions.",
            "A potential issue is an indicator for human review, not a finding of legal non-compliance.",
        ],
    }


_RISK_WEIGHTS = {"critical": 40, "high": 25, "medium": 15, "low": 5}
_CONFIDENCE_WEIGHTS = {"high": 1.0, "medium": 0.6, "low": 0.3}


def calculate_scores(findings: list[dict[str, object]]) -> dict[str, dict[str, object]]:
    output: dict[str, dict[str, object]] = {}
    for framework in ("GDPR", "CCPA/CPRA", "DPDP Act 2023"):
        assessed = [item for item in findings if item["framework"] == framework and item.get("applicability_status") == "applicable" and item["status"] in {"compliant", "potential_issue", "non_compliant"}]
        total_weight = sum(_RISK_WEIGHTS.get(str(item["risk_level"]), 15) for item in assessed)
        penalty = sum(
            _RISK_WEIGHTS.get(str(item["risk_level"]), 15)
            * _CONFIDENCE_WEIGHTS.get(str(item["confidence"]), 0.3)
            * (1.0 if item["status"] == "non_compliant" else 0.5 if item["status"] == "potential_issue" else 0.0)
            for item in assessed
        )
        output[framework] = {
            "score": round(max(0.0, 100.0 * (1 - penalty / total_weight)), 1) if total_weight else None,
            "assessed_requirements": len(assessed),
            "excluded_inconclusive": sum(item["framework"] == framework and item["status"] == "inconclusive" for item in findings),
            "excluded_unknown_applicability": sum(item["framework"] == framework and item.get("applicability_status") == "unknown" for item in findings),
            "calculation": "100 minus confidence-weighted risk penalties divided by assessed risk weight; inconclusive and non-applicable items are excluded.",
        }
    scored_frameworks = [item["score"] for item in output.values() if item["score"] is not None]
    output["overall"] = {
        "score": round(sum(scored_frameworks) / len(scored_frameworks), 1) if scored_frameworks else None,
        "assessed_requirements": sum(int(item["assessed_requirements"]) for item in output.values()),
        "calculation": "Arithmetic mean of framework indicator scores with at least one applicable assessed requirement.",
    }
    return output


def generate_recommendations(findings: list[dict[str, object]]) -> list[dict[str, object]]:
    grouped: dict[tuple[str, str], list[dict[str, object]]] = {}
    for item in findings:
        if item["status"] in {"potential_issue", "non_compliant"}:
            key = (str(item["framework"]), str(item["recommended_action"]))
            grouped.setdefault(key, []).append(item)
    recommendations = []
    for (framework, action), group in grouped.items():
        priority = "urgent" if any(item["risk_level"] in {"critical", "high"} for item in group) else "normal"
        refs = sorted({str(item["reference"]) for item in group})
        recommendations.append({
            "id": "+".join(str(item["rule_id"]) for item in group),
            "title": f"Review {framework} {', '.join(refs)} indicators",
            "description": "; ".join(sorted({str(item["explanation"]) for item in group})),
            "corrective_action": action,
            "framework": framework,
            "provisions": refs,
            "related_finding_ids": [str(item["rule_id"]) for item in group],
            "priority": priority,
            "risk_level": max((str(item["risk_level"]) for item in group), key=lambda value: ("low", "medium", "high", "critical").index(value) if value in ("low", "medium", "high", "critical") else -1),
            "implementation_guidance": "Confirm the finding and applicability with the responsible privacy, legal and engineering owners before making changes.",
            "source": "Automated rule-based recommendation; not legal advice.",
        })
    return recommendations
