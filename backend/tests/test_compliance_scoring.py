import unittest
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

from app.compliance.catalog import AS_OF_DATE, CATALOG_VERSION, get_rule
from app.compliance.engine import evaluate_compliance
from app.compliance.scoring import ComplianceScoringEngine, score_compliance
from app.schemas.scans import ScanResponse
from app.services.scan_service import run_scan


EVALUATED_AT = datetime.combine(AS_OF_DATE, datetime.min.time(), tzinfo=timezone.utc).isoformat()


def result(
    rule_id: str,
    status: str,
    *,
    applicability: str = "applicable",
    confidence: str = "medium",
) -> dict[str, object]:
    rule = get_rule(rule_id, as_of=AS_OF_DATE)
    if rule is None:
        raise AssertionError(f"Test rule missing from catalog: {rule_id}")
    return {
        "rule_id": rule_id,
        "framework": rule.framework,
        "status": status,
        "applicability_status": applicability,
        "confidence": confidence,
        "evaluated_at": EVALUATED_AT,
        "catalog_version": CATALOG_VERSION,
    }


def assessment(*results: dict[str, object]) -> dict[str, object]:
    return {
        "catalog_version": CATALOG_VERSION,
        "evaluated_at": EVALUATED_AT,
        "results": list(results),
    }


class ComplianceScoringTests(unittest.TestCase):
    def test_fully_supported_applicable_requirements_score_full_indicator(self):
        output = score_compliance(assessment(
            result("gdpr-transparency", "supported", confidence="high"),
            result("gdpr-rights", "supported", confidence="high"),
        ))["frameworks"]["GDPR"]
        self.assertEqual(output["compliance_score"], 100.0)
        self.assertEqual(output["risk_level"], "Low")
        self.assertEqual(output["applicable_requirements"], 2)
        self.assertEqual(output["evaluated_requirements"], 2)

    def test_potential_gaps_reduce_score_and_raise_risk(self):
        output = score_compliance(assessment(
            result("gdpr-transparency", "supported"),
            result("gdpr-rights", "potential_gap"),
        ))["frameworks"]["GDPR"]
        self.assertEqual(output["compliance_score"], 50.0)
        self.assertEqual(output["potential_gaps"], 1)
        self.assertEqual(output["risk_level"], "High")

    def test_unknown_applicability_is_excluded(self):
        output = score_compliance(assessment(
            result("gdpr-transparency", "potential_gap", applicability="unknown"),
        ))["frameworks"]["GDPR"]
        self.assertIsNone(output["compliance_score"])
        self.assertEqual(output["applicable_requirements"], 0)
        self.assertEqual(output["not_evaluated_requirements"], 1)
        self.assertEqual(output["risk_level"], "Insufficient data")

    def test_not_applicable_requirements_are_excluded(self):
        output = score_compliance(assessment(
            result("gdpr-transparency", "not_evaluated", applicability="not_applicable"),
        ))["frameworks"]["GDPR"]
        self.assertIsNone(output["compliance_score"])
        self.assertEqual(output["applicable_requirements"], 0)
        self.assertEqual(output["not_evaluated_rule_ids"], ["gdpr-transparency"])

    def test_insufficient_evidence_is_not_scored(self):
        output = score_compliance(assessment(
            result("gdpr-transparency", "insufficient_evidence"),
        ))["frameworks"]["GDPR"]
        self.assertIsNone(output["compliance_score"])
        self.assertEqual(output["applicable_requirements"], 1)
        self.assertEqual(output["assessment_coverage"], 0.0)
        self.assertEqual(output["evaluated_requirements"], 0)

    def test_zero_evaluated_requirements_return_insufficient_data(self):
        output = score_compliance(assessment(
            result("gdpr-transparency", "not_evaluated"),
        ))["frameworks"]["GDPR"]
        self.assertIsNone(output["compliance_score"])
        self.assertEqual(output["risk_level"], "Insufficient data")
        self.assertIsNone(output["confidence"])

    def test_framework_specific_scores_and_weighted_overall(self):
        scored = score_compliance(assessment(
            result("gdpr-transparency", "supported", confidence="high"),
            result("gdpr-rights", "potential_gap", confidence="high"),
            result("ccpa-notice", "supported", confidence="high"),
            result("dpdp-notice", "not_evaluated", applicability="not_applicable"),
        ))
        self.assertEqual(scored["frameworks"]["GDPR"]["compliance_score"], 50.0)
        self.assertEqual(scored["frameworks"]["CCPA/CPRA"]["compliance_score"], 100.0)
        self.assertIsNone(scored["frameworks"]["DPDP"]["compliance_score"])
        self.assertEqual(scored["overall"]["compliance_score"], 66.7)

    def test_rule_importance_and_category_severity_weights_affect_result(self):
        fixture = assessment(
            result("gdpr-transparency", "potential_gap", confidence="high"),
            result("gdpr-lawful-basis", "supported", confidence="high"),
        )
        neutral = score_compliance(fixture)["frameworks"]["GDPR"]
        weighted = ComplianceScoringEngine(
            importance_weights={"gdpr-transparency": 2.0},
            severity_weights={"Transparency": 2.0},
        ).evaluate(fixture)["frameworks"]["GDPR"]
        self.assertEqual(neutral["compliance_score"], 50.0)
        self.assertEqual(weighted["compliance_score"], 20.0)
        self.assertEqual(weighted["risk_level"], "Critical")

    def test_coverage_counts_only_evaluated_applicable_rules(self):
        output = score_compliance(assessment(
            result("gdpr-transparency", "supported"),
            result("gdpr-rights", "insufficient_evidence"),
            result("gdpr-retention", "not_evaluated", applicability="unknown"),
        ))["frameworks"]["GDPR"]
        self.assertEqual(output["applicable_requirements"], 2)
        self.assertEqual(output["evaluated_requirements"], 1)
        self.assertEqual(output["assessment_coverage"], 50.0)
        self.assertEqual(output["not_evaluated_requirements"], 2)

    def test_confidence_uses_evidence_confidence_and_coverage(self):
        output = score_compliance(assessment(
            result("gdpr-transparency", "supported", confidence="medium"),
            result("gdpr-rights", "potential_gap", confidence="low"),
            result("gdpr-retention", "insufficient_evidence"),
        ))["frameworks"]["GDPR"]
        self.assertEqual(output["assessment_coverage"], 66.7)
        self.assertEqual(output["confidence"], 36.7)
        self.assertEqual(output["confidence_level"], "Low")

    def test_low_coverage_returns_insufficient_data_risk(self):
        output = score_compliance(assessment(
            result("gdpr-transparency", "potential_gap"),
            result("gdpr-rights", "insufficient_evidence"),
            result("gdpr-retention", "insufficient_evidence"),
            result("gdpr-lawful-basis", "insufficient_evidence"),
        ))["frameworks"]["GDPR"]
        self.assertEqual(output["assessment_coverage"], 25.0)
        self.assertEqual(output["risk_level"], "Insufficient data")

    def test_risk_severity_bands_cover_medium_and_critical(self):
        medium = score_compliance(assessment(
            result("gdpr-transparency", "potential_gap"),
            result("gdpr-rights", "supported"),
            result("gdpr-retention", "supported"),
            result("gdpr-lawful-basis", "supported"),
        ))["frameworks"]["GDPR"]
        self.assertEqual(medium["risk_level"], "Medium")

    def test_invalid_inputs_and_weights_raise_clear_errors(self):
        with self.assertRaises(ValueError):
            score_compliance([])  # type: ignore[arg-type]
        with self.assertRaises(ValueError):
            score_compliance({"catalog_version": "wrong", "evaluated_at": EVALUATED_AT, "results": []})
        with self.assertRaises(ValueError):
            score_compliance(assessment(result("gdpr-transparency", "unexpected")))
        with self.assertRaises(ValueError):
            score_compliance(assessment(result("gdpr-transparency", "supported", confidence="certain")))
        with self.assertRaises(ValueError):
            ComplianceScoringEngine(importance_weights={"gdpr-transparency": 0})

    def test_legacy_assessment_scores_and_recommendations_are_unchanged(self):
        legacy = evaluate_compliance({})
        score_compliance(assessment(result("gdpr-transparency", "supported")))
        current = evaluate_compliance({})
        self.assertEqual(legacy["scores"], current["scores"])
        self.assertEqual(legacy["recommendations"], current["recommendations"])


class ScoringIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_additive_scoring_output_preserves_api_response_and_legacy_fields(self):
        scan = {
            "website": "https://example.test/", "title": "Example", "meta_description": None,
            "cookies": [], "cookie_count": 0, "third_party_domains": [],
            "third_party_domain_count": 0, "third_party_requests": [],
            "privacy_policy_links": [], "privacy_policy_extraction": {"status": "not_found", "limitations": []},
            "consent_observations": {"collection_status": "complete", "dialogs": [], "controls": []},
            "network_request_count": 1, "status": "completed",
        }
        async def run():
            with patch("app.services.scan_service.scan_website", new_callable=AsyncMock, return_value=scan), \
                 patch("app.services.scan_service.verify_consent_behavior", new_callable=AsyncMock, return_value={"status": "completed", "experiments": {}, "findings": [], "limitations": []}):
                return await run_scan("https://example.test", regulations=["GDPR"])

        result_data = await run()
        assessment_data = result_data["compliance_assessment"]
        legacy = evaluate_compliance(result_data)
        self.assertIn("scoring_assessment", assessment_data)
        self.assertEqual(assessment_data["scores"], legacy["scores"])
        self.assertEqual(assessment_data["recommendations"], legacy["recommendations"])
        response = ScanResponse.model_validate(result_data)
        self.assertEqual(response.status, "completed")
        self.assertTrue(response.compliance_assessment)


if __name__ == "__main__":
    unittest.main()
