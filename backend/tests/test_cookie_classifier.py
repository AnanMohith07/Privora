import unittest
from unittest.mock import AsyncMock, patch

from app.api.scans import ScanRequest, ScanResponse, create_scan
from scan_test_utils import scan_dependencies
from app.scanner.cookie_classifier import (
    COOKIE_RULES,
    CookieRule,
    classify_cookie,
)


class CookieClassifierTests(unittest.TestCase):
    def test_known_analytics_cookie(self):
        result = classify_cookie({"name": "_ga"})

        self.assertEqual(result["category"], "Analytics")
        self.assertEqual(result["matched_rule_id"], "google-analytics-ga")
        self.assertIsNotNone(result["source_reference"])

    def test_known_advertising_cookie(self):
        result = classify_cookie({"name": "_fbp"})

        self.assertEqual(result["category"], "Advertising / Marketing")
        self.assertEqual(result["matched_rule_id"], "meta-pixel-fbp")
        self.assertIsNotNone(result["source_reference"])

    def test_unmatched_cookie_remains_unknown(self):
        result = classify_cookie({"name": "session_identifier_9"})

        self.assertEqual(result["category"], "Unknown / Unclassified")
        self.assertIsNone(result["matched_rule_id"])
        self.assertIsNone(result["source_reference"])

    def test_conflicting_matches_remain_unclassified(self):
        conflicting_rules = (
            COOKIE_RULES[0],
            CookieRule(
                rule_id="test-conflict",
                exact_name="_ga",
                category="Functional",
                explanation="Test-only conflicting rule.",
                source_reference=COOKIE_RULES[0].source_reference,
            ),
        )

        result = classify_cookie({"name": "_ga"}, rules=conflicting_rules)

        self.assertEqual(result["category"], "Unknown / Unclassified")
        self.assertIsNone(result["matched_rule_id"])
        self.assertIsNone(result["source_reference"])

    def test_security_attributes_do_not_change_classification(self):
        secure_cookie = {
            "name": "_ga",
            "secure": True,
            "httpOnly": True,
            "sameSite": "Strict",
        }
        insecure_cookie = {
            "name": "_ga",
            "secure": False,
            "httpOnly": False,
            "sameSite": None,
        }

        self.assertEqual(
            classify_cookie(secure_cookie),
            classify_cookie(insecure_cookie),
        )


class ScanApiClassificationTests(unittest.IsolatedAsyncioTestCase):
    async def test_scan_endpoint_enriches_existing_scanner_observations(self):
        scanner_result = {
            "website": "https://example.com",
            "title": "Example Domain",
            "meta_description": None,
            "cookies": [
                {
                    "name": "_ga",
                    "domain": ".example.com",
                    "secure": True,
                    "httpOnly": False,
                    "sameSite": "Lax",
                    "expires": -1,
                }
            ],
            "cookie_count": 1,
            "third_party_domains": ["analytics.example.net"],
            "third_party_domain_count": 1,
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
        response = ScanResponse.model_validate(result)
        output = response.model_dump(by_alias=True)
        self.assertEqual(output["cookies"][0]["name"], "_ga")
        self.assertEqual(output["cookies"][0]["httpOnly"], False)
        self.assertEqual(output["cookies"][0]["sameSite"], "Lax")
        self.assertEqual(
            output["cookies"][0]["classification"]["category"],
            "Analytics",
        )
        self.assertEqual(output["third_party_domains"], ["analytics.example.net"])
        self.assertEqual(output["status"], "completed")
        self.assertEqual(result["consent_analysis"]["interface_detected"], "unavailable")


if __name__ == "__main__":
    unittest.main()
