import traceback
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field, field_validator
from playwright.async_api import Error as PlaywrightError
from playwright.async_api import TimeoutError as PlaywrightTimeoutError

from app.scanner.browser import scan_website
from app.scanner.cookie_classifier import classify_cookies
from app.scanner.consent_analyzer import analyze_consent
from app.scanner.privacy_policy_analyzer import analyze_privacy_policy
from app.scanner.third_party_analyzer import analyze_third_party_domains
from app.scanner.consent_verifier import verify_consent_behavior
from app.scanner.compliance_engine import evaluate_compliance

router = APIRouter()


Regulation = Literal["GDPR", "CCPA", "DPDP"]


class ScanRequest(BaseModel):
    website_url: AnyHttpUrl
    regulations: list[Regulation] = Field(min_length=1)

    @field_validator("website_url", mode="before")
    @classmethod
    def add_default_scheme(cls, value: object) -> object:
        """Keep accepting bare domains, as the scanner has always done."""
        if isinstance(value, str) and "://" not in value:
            return f"https://{value.strip()}"
        return value


class CookieClassification(BaseModel):
    category: Literal[
        "Strictly Necessary",
        "Analytics",
        "Advertising / Marketing",
        "Functional",
        "Unknown / Unclassified",
    ]
    matched_rule_id: str | None
    explanation: str
    source_reference: str | None
    confidence: Literal["rule_match", "unknown"]
    evidence: list[str]


class CookieObservation(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: str
    domain: str
    path: str = "/"
    first_party: bool = False
    secure: bool
    http_only: bool = Field(alias="httpOnly")
    same_site: str | None = Field(alias="sameSite")
    expires: float
    classification: CookieClassification


class ThirdPartyDomainAnalysis(BaseModel):
    domain: str | None
    category: Literal[
        "Analytics",
        "Advertising / Marketing",
        "Tag Management",
        "Social Media Integration",
        "Content Delivery Network",
        "Unknown / Unclassified",
    ]
    service_name: str | None
    matched_rule_id: str | None
    explanation: str
    source_reference: str | None


class ConsentControlObservation(BaseModel):
    kind: Literal["accept", "reject", "preferences", "settings_link"]
    label: str
    role: str | None
    href: str | None
    evidence: list[str]


class ConsentAnalysis(BaseModel):
    interface_detected: Literal["detected", "not_detected", "uncertain", "unavailable"]
    interface_type: Literal["dialog", "banner", "other"] | None
    accept_option: bool | None
    reject_option: bool | None
    preferences_option: bool | None
    settings_link: bool | None
    detected_controls: list[ConsentControlObservation]
    evidence: list[str]
    limitations: list[str]


class PrivacyPolicyExtraction(BaseModel):
    policy_url: str | None
    title: str | None
    status: Literal["extracted", "not_found", "blocked", "inaccessible", "empty", "unavailable"]
    text_excerpt: str | None
    limitations: list[str]


class PrivacyPolicyTopic(BaseModel):
    topic: str
    status: Literal["identified", "not_identified", "uncertain", "unavailable"]
    explanation: str
    evidence: list[str]
    section: str | None = None
    confidence: Literal["low", "medium", "high"] = "low"
    basis: str = "no_supporting_text"


class PrivacyPolicySection(BaseModel):
    title: str
    evidence: list[str]


class PrivacyPolicyDisclosure(BaseModel):
    name: str
    status: Literal["explicitly_disclosed", "vague", "not_identified"]
    value: str | list[str] | None
    section: str | None
    evidence: list[str]
    confidence: Literal["low", "medium", "high"]
    basis: str


class PrivacyPolicyQualityFinding(BaseModel):
    kind: str
    topic: str
    section: str | None
    explanation: str
    evidence: list[str]
    confidence: Literal["low", "medium", "high"]


class PrivacyPolicySummary(BaseModel):
    identified: int
    not_identified: int
    uncertain: int
    unavailable: int


class PrivacyPolicyAnalysis(BaseModel):
    extraction: PrivacyPolicyExtraction
    topics: list[PrivacyPolicyTopic]
    summary: PrivacyPolicySummary
    limitations: list[str]
    sections: list[PrivacyPolicySection] = Field(default_factory=list)
    disclosures: list[PrivacyPolicyDisclosure] = Field(default_factory=list)
    quality_findings: list[PrivacyPolicyQualityFinding] = Field(default_factory=list)
    completeness: dict[str, object] = Field(default_factory=dict)


class ScanResponse(BaseModel):
    website: str
    title: str
    meta_description: str | None
    cookies: list[CookieObservation]
    cookie_count: int
    third_party_domains: list[str]
    third_party_domain_count: int
    third_party_requests: list[dict[str, str]] = Field(default_factory=list)
    third_party_domain_analysis: list[ThirdPartyDomainAnalysis]
    consent_analysis: ConsentAnalysis
    consent_verification: dict[str, object] = Field(default_factory=dict)
    privacy_policy_links: list[str]
    privacy_policy_analysis: PrivacyPolicyAnalysis
    compliance_assessment: dict[str, object] = Field(default_factory=dict)
    network_request_count: int
    status: Literal["completed"]


@router.post("/scans", response_model=ScanResponse)
async def create_scan(request: ScanRequest):
    try:
        result = await scan_website(str(request.website_url))
        result["cookies"] = classify_cookies(result["cookies"])
        result["third_party_domain_analysis"] = analyze_third_party_domains(
            result["third_party_domains"]
        )
        result["consent_analysis"] = analyze_consent(
            result.pop("consent_observations", None)
        )
        result["consent_verification"] = await verify_consent_behavior(result["website"])
        result["privacy_policy_analysis"] = analyze_privacy_policy(
            result.pop("privacy_policy_extraction", None)
        )
        result["compliance_assessment"] = evaluate_compliance(result)
        return result

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except PlaywrightTimeoutError as error:
        raise HTTPException(
            status_code=504,
            detail="The website did not finish loading before the scan timed out.",
        ) from error

    except PlaywrightError as error:
        raise HTTPException(
            status_code=502,
            detail="The website could not be reached or scanned by the browser.",
        ) from error

    except Exception as error:
        print("SCAN ERROR TYPE:", type(error))
        print("SCAN ERROR DETAILS:", repr(error))
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail="Website scanning failed. Check backend terminal."
        )
