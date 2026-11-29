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