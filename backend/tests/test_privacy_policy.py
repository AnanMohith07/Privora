import unittest
from unittest.mock import AsyncMock, patch

from app.api.scans import ScanRequest, ScanResponse, create_scan
from scan_test_utils import scan_dependencies
from app.scanner.privacy_policy_analyzer import analyze_privacy_policy
from app.scanner.privacy_policy_extractor import (
    MAX_EXTRACTED_CHARACTERS,
    extract_privacy_policy,
)


def extracted(text: str) -> dict:
    return {
        "policy_url": "https://example.com/privacy",
        "title": "Privacy Policy",
        "status": "extracted",
        "text_excerpt": text[:2000],
        "raw_text": text,
        "limitations": [],
    }


class FakePage:
    def __init__(self, text="Policy content", url="https://example.com/privacy", error=None):
        self.text, self.url, self.error = text, url, error
        self.closed = False
        self.route_handler = None

    def set_default_navigation_timeout(self, _timeout):
        pass

    async def goto(self, _url, **_kwargs):
        if self.error:
            raise self.error
        return FakeResponse()

    async def route(self, _pattern, handler):
        self.route_handler = handler

    async def title(self):
        return "Privacy Policy"

    async def evaluate(self, _script):
        return self.text

    async def close(self):
        self.closed = True


class FakeResponse:
    async def all_headers(self):
        return {"content-type": "text/html; charset=utf-8", "content-length": "128"}


class FakeContext:
    def __init__(self, pages):
        self.pages = iter(pages)

    async def new_page(self):
        return next(self.pages)


class PrivacyPolicyExtractorTests(unittest.IsolatedAsyncioTestCase):
    async def test_relative_policy_url_is_extracted_and_bounded(self):
        page = FakePage("A" * (MAX_EXTRACTED_CHARACTERS + 50))
        with patch("app.scanner.privacy_policy_extractor.validate_public_http_url", new_callable=AsyncMock) as validate:
            validate.side_effect = lambda value: value
            result = await extract_privacy_policy(
                FakeContext([page]), ["/privacy"], "https://example.com/page"
            )
        self.assertEqual(result["status"], "extracted")
        self.assertEqual(result["policy_url"], "https://example.com/privacy")
        self.assertEqual(len(result["raw_text"]), MAX_EXTRACTED_CHARACTERS)
        self.assertTrue(page.closed)

    async def test_invalid_url_scheme_is_blocked(self):
        result = await extract_privacy_policy(
            FakeContext([]), ["javascript:alert(1)"], "https://example.com"
        )
        self.assertEqual(result["status"], "blocked")

    async def test_private_policy_url_is_blocked(self):
        result = await extract_privacy_policy(
            FakeContext([]), ["http://127.0.0.1/privacy"], "https://example.com"
        )
        self.assertEqual(result["status"], "blocked")

    async def test_unreachable_page_does_not_raise(self):
        with patch("app.scanner.privacy_policy_extractor.validate_public_http_url", new_callable=AsyncMock) as validate:
            validate.side_effect = lambda value: value
            result = await extract_privacy_policy(FakeContext([FakePage(error=RuntimeError())]), ["https://example.com/privacy"], "https://example.com")
        self.assertEqual(result["status"], "inaccessible")

    async def test_empty_page_has_empty_status(self):
        with patch("app.scanner.privacy_policy_extractor.validate_public_http_url", new_callable=AsyncMock) as validate:
            validate.side_effect = lambda value: value
            result = await extract_privacy_policy(FakeContext([FakePage("  ")]), ["https://example.com/privacy"], "https://example.com")
        self.assertEqual(result["status"], "empty")

    async def test_non_html_policy_response_is_not_extracted(self):
        class PdfResponse(FakeResponse):
            async def all_headers(self):
                return {"content-type": "application/pdf"}

        page = FakePage()
        page.goto = AsyncMock(return_value=PdfResponse())
        with patch("app.scanner.privacy_policy_extractor.validate_public_http_url", new_callable=AsyncMock) as validate:
            validate.side_effect = lambda value: value
            result = await extract_privacy_policy(FakeContext([page]), ["https://example.com/privacy"], "https://example.com")
        self.assertEqual(result["status"], "inaccessible")
        self.assertIsNone(result["raw_text"])

    async def test_declared_oversized_response_is_not_extracted(self):
        from app.scanner.privacy_policy_extractor import MAX_POLICY_RESPONSE_BYTES

        class LargeResponse(FakeResponse):
            async def all_headers(self):
                return {"content-type": "text/html", "content-length": str(MAX_POLICY_RESPONSE_BYTES + 1)}

        page = FakePage()
        page.goto = AsyncMock(return_value=LargeResponse())
        with patch("app.scanner.privacy_policy_extractor.validate_public_http_url", new_callable=AsyncMock) as validate:
            validate.side_effect = lambda value: value
            result = await extract_privacy_policy(FakeContext([page]), ["https://example.com/privacy"], "https://example.com")
        self.assertEqual(result["status"], "inaccessible")
        self.assertIsNone(result["raw_text"])

    async def test_missing_link_and_multiple_links_are_bounded(self):
        missing = await extract_privacy_policy(FakeContext([]), [], "https://example.com")
        self.assertEqual(missing["status"], "not_found")
        first, second = FakePage(error=RuntimeError()), FakePage("Readable policy text", url="https://example.com/b")
        with patch("app.scanner.privacy_policy_extractor.validate_public_http_url", new_callable=AsyncMock) as validate:
            validate.side_effect = lambda value: value
            result = await extract_privacy_policy(FakeContext([first, second]), ["https://example.com/a", "https://example.com/b"], "https://example.com")
        self.assertEqual(result["status"], "extracted")
        self.assertEqual(result["policy_url"], "https://example.com/b")


class PrivacyPolicyAnalyzerTests(unittest.TestCase):
    def test_structured_disclosures_have_real_text_evidence_and_sections(self):
        text = "Information we collect. We collect your name and email address to provide our services. We share information with service providers. Contact privacy@example.org to submit a request."
        result = analyze_privacy_policy(extracted(text))
        categories = next(item for item in result["disclosures"] if item["name"] == "personal_data_categories")
        self.assertIn("email", categories["value"])
        self.assertTrue(categories["evidence"])
        self.assertTrue(categories["section"])
        self.assertIn("contact_grievance", [item["name"] for item in result["disclosures"]])
        self.assertGreater(result["completeness"]["identified"], 0)

    def test_unbounded_retention_is_flagged_as_review_not_a_legal_violation(self):
        result = analyze_privacy_policy(extracted("We retain information indefinitely."))
        finding = next(item for item in result["quality_findings"] if item["kind"] == "potentially_contradictory_or_unbounded")
        self.assertEqual(finding["confidence"], "low")
        self.assertTrue(finding["evidence"])

    def test_very_long_policy_is_bounded_and_reported(self):
        from app.scanner.privacy_policy_analyzer import MAX_ANALYSIS_CHARACTERS
        result = analyze_privacy_policy(extracted("x" * (MAX_ANALYSIS_CHARACTERS + 100)))
        self.assertTrue(any("limited to the first" in item for item in result["limitations"]))

    def test_each_topic_has_contextual_evidence(self):
        text = " ".join([
            "We collect personal information from you.",
            "We use personal information to provide our service.",
            "We share personal information with third party service providers.",
            "We use cookies and tracking technologies for analytics.",
            "We retain personal information for a period before we delete it.",
            "You have rights to access, delete, or correct your personal information.",
            "We use security measures to protect personal information.",
            "We transfer data internationally across borders.",
            "Our children's privacy notice explains information about children under age 13.",
            "To contact our privacy officer, email privacy@example.com.",
        ])
        result = analyze_privacy_policy(extracted(text))
        self.assertEqual(result["summary"]["identified"], 10)
        self.assertTrue(all(item["evidence"] for item in result["topics"]))

    def test_empty_and_unavailable_content_are_not_fabricated(self):
        for value in ({}, {"status": "empty", "raw_text": ""}, {"status": "extracted", "raw_text": ""}):
            result = analyze_privacy_policy(value)
            self.assertEqual(result["summary"]["unavailable"], 10)

    def test_ambiguous_text_remains_uncertain(self):
        result = analyze_privacy_policy(extracted("We value your privacy and may use information."))
        collection = next(item for item in result["topics"] if item["topic"] == "Personal Data Collection")
        self.assertEqual(collection["status"], "uncertain")


class PrivacyPolicyApiTests(unittest.IsolatedAsyncioTestCase):
    async def test_endpoint_preserves_scan_observations_when_extraction_fails(self):
        scanner_result = {
            "website": "https://example.com", "title": "Example", "meta_description": None,
            "cookies": [], "cookie_count": 0, "third_party_domains": [],
            "third_party_domain_count": 0, "privacy_policy_links": ["https://example.com/privacy"],
            "privacy_policy_extraction": {"policy_url": None, "title": None, "status": "inaccessible", "text_excerpt": None, "raw_text": None, "limitations": ["Failed."]},
            "network_request_count": 2, "status": "completed",
        }
        request = ScanRequest(website_url="https://example.com", regulations=["GDPR"])
        db, user = scan_dependencies()
        with patch("app.services.scan_service.verify_consent_behavior", new_callable=AsyncMock, return_value={"status": "partial", "experiments": {"baseline": {"status": "failed", "choice": "none", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "accepted": {"status": "failed", "choice": "accept", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "rejected": {"status": "failed", "choice": "reject", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}}, "findings": [], "limitations": []}), patch("app.services.scan_service.scan_website", new_callable=AsyncMock) as scanner:
            scanner.return_value = scanner_result
            result = await create_scan(request, db, user)
        response = ScanResponse.model_validate(result)
        self.assertEqual(response.privacy_policy_analysis.extraction.status, "inaccessible")
        self.assertEqual(response.privacy_policy_analysis.summary.unavailable, 10)
        self.assertEqual(response.privacy_policy_links, ["https://example.com/privacy"])
        self.assertNotIn("privacy_policy_extraction", result)

    async def test_endpoint_returns_successful_analysis(self):
        scanner_result = {
            "website": "https://example.com", "title": "Example", "meta_description": None,
            "cookies": [], "cookie_count": 0, "third_party_domains": [], "third_party_domain_count": 0,
            "privacy_policy_links": ["https://example.com/privacy"], "privacy_policy_extraction": extracted("We collect personal information from you."),
            "network_request_count": 2, "status": "completed",
        }
        with patch("app.services.scan_service.verify_consent_behavior", new_callable=AsyncMock, return_value={"status": "partial", "experiments": {"baseline": {"status": "failed", "choice": "none", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "accepted": {"status": "failed", "choice": "accept", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "rejected": {"status": "failed", "choice": "reject", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}}, "findings": [], "limitations": []}), patch("app.services.scan_service.scan_website", new_callable=AsyncMock, return_value=scanner_result):
            db, user = scan_dependencies()
            result = await create_scan(ScanRequest(website_url="https://example.com", regulations=["GDPR"]), db, user)
        self.assertEqual(result["privacy_policy_analysis"]["extraction"]["status"], "extracted")
        self.assertEqual(result["privacy_policy_analysis"]["topics"][0]["status"], "identified")


if __name__ == "__main__":
    unittest.main()
