import unittest
from unittest.mock import AsyncMock, patch

from app.api.scans import ScanRequest, ScanResponse, create_scan
from scan_test_utils import scan_dependencies
from app.scanner.third_party_analyzer import (
    analyze_domain,
    analyze_third_party_domains,
)


class ThirdPartyAnalyzerTests(unittest.TestCase):
    def test_known_service_domains(self):
        cases = [
            ("www.google-analytics.com", "Analytics", "google-analytics-host"),
            ("doubleclick.net", "Advertising / Marketing", "google-doubleclick-host"),
            ("www.googletagmanager.com", "Tag Management", "google-tag-manager-host"),
            ("connect.facebook.net", "Social Media Integration", "meta-facebook-sdk-host"),
        ]
        for domain, category, rule_id in cases:
            with self.subTest(domain=domain):
                result = analyze_domain(domain)
                self.assertEqual(result["category"], category)
                self.assertEqual(result["matched_rule_id"], rule_id)
                self.assertIsNotNone(result["service_name"])
                self.assertTrue(result["explanation"])
                self.assertTrue(result["source_reference"])

    def test_legitimate_subdomains_and_safe_normalization(self):
        result = analyze_domain("  REGION1.Google-Analytics.com.  ")
        self.assertEqual(result["domain"], "region1.google-analytics.com")
        self.assertEqual(result["matched_rule_id"], "google-analytics-host")

    def test_lookalike_domains_do_not_match(self):
        for domain in ("evil-google-analytics.com", "google-analytics.com.attacker.test"):
            with self.subTest(domain=domain):
                result = analyze_domain(domain)
                self.assertEqual(result["category"], "Unknown / Unclassified")
                self.assertIsNone(result["matched_rule_id"])
                self.assertIsNone(result["source_reference"])

    def test_unknown_domain_is_explained_without_service_claim(self):
        result = analyze_domain("unlisted.example")
        self.assertEqual(result["category"], "Unknown / Unclassified")
        self.assertIsNone(result["service_name"])
        self.assertIsNone(result["matched_rule_id"])
        self.assertIsNone(result["source_reference"])
        self.assertIn("not proof of tracking", result["explanation"])

    def test_duplicate_domains_are_deduplicated_after_normalization(self):
        results = analyze_third_party_domains(
            ["GOOGLETAGMANAGER.COM", "www.googletagmanager.com", "googletagmanager.com."]
        )
        self.assertEqual(len(results), 2)
        self.assertEqual(
            [result["domain"] for result in results],
            ["googletagmanager.com", "www.googletagmanager.com"],
        )

    def test_empty_or_missing_domain_list(self):
        self.assertEqual(analyze_third_party_domains([]), [])
        self.assertEqual(analyze_third_party_domains(None), [])

    def test_malformed_and_missing_domain_values_remain_unknown(self):
        self.assertEqual(analyze_third_party_domains([""]), [
            {
                "domain": "",
                "category": "Unknown / Unclassified",
                "service_name": None,
                "matched_rule_id": None,
                "explanation": analyze_domain("")["explanation"],
                "source_reference": None,
            }
        ])
        for value in (None, 123, "https://doubleclick.net/path", "bad domain"):
            with self.subTest(value=value):
                result = analyze_domain(value)
                self.assertEqual(result["category"], "Unknown / Unclassified")
                self.assertIsNone(result["matched_rule_id"])
                self.assertIsNone(result["source_reference"])


class ThirdPartyApiIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_scan_endpoint_adds_domain_analysis_and_preserves_observations(self):
        scanner_result = {
            "website": "https://example.com",
            "title": "Example Domain",
            "meta_description": None,
            "cookies": [{
                "name": "_ga",
                "domain": ".example.com",
                "secure": True,
                "httpOnly": False,
                "sameSite": "Lax",
                "expires": -1,
            }],
            "cookie_count": 1,
            "third_party_domains": [
                "www.google-analytics.com",
                "unknown.example",
                "www.google-analytics.com",
            ],
            "third_party_domain_count": 3,
            "privacy_policy_links": [],
            "network_request_count": 4,
            "status": "completed",
        }
        request = ScanRequest(
            website_url="https://example.com",
            regulations=["GDPR"],
        )
        db, user = scan_dependencies()
        with patch("app.services.scan_service.verify_consent_behavior", new_callable=AsyncMock, return_value={"status": "partial", "experiments": {"baseline": {"status": "failed", "choice": "none", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "accepted": {"status": "failed", "choice": "accept", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "rejected": {"status": "failed", "choice": "reject", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}}, "findings": [], "limitations": []}), patch("app.services.scan_service.scan_website", new_callable=AsyncMock) as scanner:
            scanner.return_value = scanner_result
            result = await create_scan(request, db, user)

        scanner.assert_awaited_once_with("https://example.com/")
        response = ScanResponse.model_validate(result).model_dump(by_alias=True)
        self.assertEqual(response["third_party_domains"], scanner_result["third_party_domains"])
        analyses = response["third_party_domain_analysis"]
        self.assertEqual(len(analyses), 2)
        self.assertEqual(analyses[0]["category"], "Analytics")
        self.assertEqual(analyses[0]["matched_rule_id"], "google-analytics-host")
        self.assertEqual(analyses[1]["category"], "Unknown / Unclassified")
        self.assertIsNone(analyses[1]["service_name"])
        self.assertEqual(response["cookies"][0]["classification"]["category"], "Analytics")
        self.assertEqual(response["cookies"][0]["httpOnly"], False)
        self.assertEqual(response["status"], "completed")

    async def test_scan_endpoint_handles_empty_domain_list(self):
        scanner_result = {
            "website": "https://example.com",
            "title": "Example Domain",
            "meta_description": None,
            "cookies": [],
            "cookie_count": 0,
            "third_party_domains": [],
            "third_party_domain_count": 0,
            "privacy_policy_links": [],
            "network_request_count": 1,
            "status": "completed",
        }
        request = ScanRequest(
            website_url="https://example.com",
            regulations=["GDPR"],
        )
        db, user = scan_dependencies()
        with patch("app.services.scan_service.verify_consent_behavior", new_callable=AsyncMock, return_value={"status": "partial", "experiments": {"baseline": {"status": "failed", "choice": "none", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "accepted": {"status": "failed", "choice": "accept", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "rejected": {"status": "failed", "choice": "reject", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}}, "findings": [], "limitations": []}), patch("app.services.scan_service.scan_website", new_callable=AsyncMock) as scanner:
            scanner.return_value = scanner_result
            result = await create_scan(request, db, user)

        self.assertEqual(result["third_party_domain_analysis"], [])


if __name__ == "__main__":
    unittest.main()
