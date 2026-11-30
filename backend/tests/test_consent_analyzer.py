import unittest
from unittest.mock import AsyncMock, patch

from app.api.scans import ScanRequest, ScanResponse, create_scan
from scan_test_utils import scan_dependencies
from app.scanner.consent_analyzer import analyze_consent


def observations(dialogs=None, controls=None):
    return {
        "collection_status": "complete",
        "dialogs": dialogs or [],
        "controls": controls or [],
    }


def consent_dialog(text="We use cookies to improve your experience.", container_id="cookie-consent"):
    return {
        "container_id": 1,
        "visible": True,
        "role": "dialog",
        "id": container_id,
        "class_name": "consent-modal",
        "accessible_name": "Cookie preferences",
        "text": text,
    }


def control(label, role="button", **kwargs):
    return {
        "visible": True,
        "label": label,
        "role": role,
        "href": kwargs.get("href", ""),
        "container_id": 1,
        "context_text": "We use cookies to improve your experience. Accept or reject.",
        "context_identifiers": ["cookie-consent", "consent-modal", "dialog"],
    }


class ConsentAnalyzerTests(unittest.TestCase):
    def test_interface_with_accept_and_reject(self):
        result = analyze_consent(observations(
            [consent_dialog()], [control("Accept all"), control("Reject all")]
        ))
        self.assertEqual(result["interface_detected"], "detected")
        self.assertEqual(result["interface_type"], "dialog")
        self.assertTrue(result["accept_option"])
        self.assertTrue(result["reject_option"])
        self.assertEqual(len(result["detected_controls"]), 2)

    def test_accept_without_reject(self):
        result = analyze_consent(observations(
            [consent_dialog()], [control("Accept cookies")]
        ))
        self.assertTrue(result["accept_option"])
        self.assertFalse(result["reject_option"])

    def test_reject_without_accept(self):
        result = analyze_consent(observations(
            [consent_dialog()], [control("Reject non-essential cookies")]
        ))
        self.assertFalse(result["accept_option"])
        self.assertTrue(result["reject_option"])

    def test_preferences_and_cookie_settings_link(self):
        result = analyze_consent(observations(
            [consent_dialog()], [
                control("Manage preferences"),
                control("Cookie settings", role="link", href="https://example.test/cookies"),
            ]
        ))
        self.assertTrue(result["preferences_option"])
        self.assertTrue(result["settings_link"])
        self.assertEqual(
            [item["kind"] for item in result["detected_controls"]],
            ["preferences", "settings_link"],
        )

    def test_explicit_privacy_settings_link_is_reported_without_a_banner(self):
        settings_link = {
            "visible": True,
            "label": "Privacy settings",
            "role": "link",
            "href": "https://example.test/privacy-settings",
        }
        result = analyze_consent(observations(controls=[settings_link]))
        self.assertEqual(result["interface_detected"], "detected")
        self.assertIsNone(result["interface_type"])
        self.assertTrue(result["settings_link"])

    def test_unrelated_dialog_is_not_assumed_to_be_consent(self):
        result = analyze_consent(observations(
            [{"visible": True, "container_id": 4, "role": "dialog", "text": "Sign in to continue"}],
            [{"visible": True, "label": "Accept invitation", "role": "button",
              "container_id": 4, "context_text": "Sign in to continue"}],
        ))
        self.assertEqual(result["interface_detected"], "not_detected")
        self.assertFalse(result["accept_option"])
        self.assertEqual(result["detected_controls"], [])

    def test_ambiguous_privacy_dialog_remains_uncertain(self):
        result = analyze_consent(observations(
            [{"visible": True, "container_id": 5, "role": "dialog", "text": "Your privacy matters to us."}],
            [
                {"visible": True, "label": "Continue", "role": "button", "container_id": 5,
                 "context_text": "Your privacy matters to us."}
            ],
        ))
        self.assertEqual(result["interface_detected"], "uncertain")
        self.assertIsNone(result["accept_option"])
        self.assertIsNone(result["reject_option"])

    def test_hidden_controls_are_not_returned_as_available_options(self):
        hidden_reject = control("Reject cookies")
        hidden_reject["visible"] = False
        result = analyze_consent(observations(
            [consent_dialog()], [control("Accept cookies"), hidden_reject]
        ))
        self.assertTrue(result["accept_option"])
        self.assertFalse(result["reject_option"])
        self.assertEqual(len(result["detected_controls"]), 1)

    def test_empty_complete_observations_report_not_detected(self):
        result = analyze_consent(observations())
        self.assertEqual(result["interface_detected"], "not_detected")
        self.assertFalse(result["accept_option"])
        self.assertFalse(result["reject_option"])

    def test_missing_or_malformed_observations_are_unavailable(self):
        for value in (None, {}, {"collection_status": "complete", "dialogs": "bad", "controls": []}):
            with self.subTest(value=value):
                result = analyze_consent(value)
                self.assertEqual(result["interface_detected"], "unavailable")
                self.assertIsNone(result["accept_option"])


class ConsentApiIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_endpoint_analyzes_mocked_visible_dom_observations(self):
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
            "consent_observations": observations(
                [consent_dialog()], [control("Accept cookies"), control("Reject cookies")]
            ),
            "status": "completed",
        }
        request = ScanRequest(website_url="https://example.com", regulations=["GDPR"])
        db, user = scan_dependencies()
        with patch("app.services.scan_service.verify_consent_behavior", new_callable=AsyncMock, return_value={"status": "partial", "experiments": {"baseline": {"status": "failed", "choice": "none", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "accepted": {"status": "failed", "choice": "accept", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}, "rejected": {"status": "failed", "choice": "reject", "choice_result": "inconclusive", "control_label": None, "cookies": [], "third_party_domains": []}}, "findings": [], "limitations": []}), patch("app.services.scan_service.scan_website", new_callable=AsyncMock) as scanner:
            scanner.return_value = scanner_result
            result = await create_scan(request, db, user)

        scanner.assert_awaited_once_with("https://example.com/")
        response = ScanResponse.model_validate(result)
        self.assertEqual(response.consent_analysis.interface_detected, "detected")
        self.assertTrue(response.consent_analysis.accept_option)
        self.assertTrue(response.consent_analysis.reject_option)
        self.assertNotIn("consent_observations", result)


if __name__ == "__main__":
    unittest.main()
