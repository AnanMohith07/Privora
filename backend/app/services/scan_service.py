from app.scanner.browser import scan_website
from app.scanner.compliance_engine import evaluate_compliance
from app.scanner.consent_analyzer import analyze_consent
from app.scanner.consent_verifier import verify_consent_behavior
from app.scanner.cookie_classifier import classify_cookies
from app.scanner.privacy_policy_analyzer import analyze_privacy_policy
from app.scanner.third_party_analyzer import analyze_third_party_domains


async def run_scan(website_url: str) -> dict[str, object]:
    """Collect browser observations and apply the existing analyzers in order."""
    result = await scan_website(website_url)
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
