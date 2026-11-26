import unittest

from app.scanner.consent_verifier import _compare


class ConsentVerifierComparisonTests(unittest.TestCase):
    def test_compares_three_isolated_observation_sets(self):
        runs = {
            "baseline": {"status": "completed", "choice_result": "baseline", "cookies": ["site|session"], "third_party_domains": []},
            "accepted": {"status": "completed", "choice_result": "clicked", "cookies": ["site|session"], "third_party_domains": ["analytics.example"]},
            "rejected": {"status": "completed", "choice_result": "clicked", "cookies": ["site|session", "site|ad"], "third_party_domains": ["analytics.example"]},
        }
        findings = _compare(runs)
        self.assertEqual(findings[0]["behavior"], "suspected")
        self.assertTrue(any(item.get("choice") == "reject" and item["behavior"] == "suspected" for item in findings))

    def test_missing_reject_control_is_not_reported_as_success(self):
        runs = {
            "baseline": {"status": "completed", "choice_result": "baseline", "cookies": [], "third_party_domains": []},
            "accepted": {"status": "completed", "choice_result": "clicked", "cookies": [], "third_party_domains": []},
            "rejected": {"status": "completed", "choice_result": "controls_unavailable", "cookies": [], "third_party_domains": []},
        }
        findings = _compare(runs)
        reject = next(item for item in findings if item.get("choice") == "reject")
        self.assertEqual(reject["behavior"], "controls_unavailable")

    def test_failed_baseline_makes_comparison_inconclusive(self):
        runs = {
            "baseline": {"status": "failed", "choice_result": "inconclusive", "cookies": [], "third_party_domains": []},
            "accepted": {"status": "failed", "choice_result": "inconclusive", "cookies": [], "third_party_domains": []},
            "rejected": {"status": "failed", "choice_result": "inconclusive", "cookies": [], "third_party_domains": []},
        }
        self.assertEqual(_compare(runs)[0]["behavior"], "inconclusive")


if __name__ == "__main__":
    unittest.main()
