import unittest
from datetime import date, datetime
from unittest.mock import AsyncMock, patch

from app.compliance.applicability import RegulatoryApplicabilityEngine, evaluate_applicability
from app.compliance.catalog import CATALOG_VERSION
from app.compliance.engine import evaluate_compliance
from app.compliance.rules import COMPLIANCE_RULES
from app.services.scan_service import run_scan


def fact(value: bool, description: str | None = None) -> dict[str, object]:
    return {
        "state": "observed",
        "value": value,
        "source": "isolated applicability test fixture",
        "description": description or "Explicitly recorded test fact.",
    }


def unavailable(state: str = "unavailable") -> dict[str, object]:
    return {
        "state": state,
        "value": None,
        "source": "test fixture",
        "description": "The organization-level fact was not available to this scan.",
    }


def gdpr_positive_facts() -> dict[str, object]:
    return {
        "personal_data_processing": fact(True),
        "gdpr_eu_establishment": fact(True, "Verified establishment in the EU."),
        "gdpr_processing_in_context_of_eu_establishment": fact(True),
        "gdpr_offers_goods_or_services_to_eu": fact(False),
        "gdpr_monitors_behavior_in_eu": fact(False),
    }


def ccpa_positive_facts() -> dict[str, object]:
    return {
        "ccpa_qualifying_business": fact(
            True,
            "Qualified business status verified against current statutory tests by project reviewer.",
        ),
        "ccpa_personal_information_processing": fact(True),
        "ccpa_rule_specific_exemption_applies": fact(False),
        "ccpa_sale_or_sharing": fact(True),
    }


def dpdp_positive_facts() -> dict[str, object]:
    return {
        "dpdp_digital_personal_data_processing": fact(True),
        "dpdp_territorial_scope": fact(True),
        "dpdp_rule_specific_exclusion_applies": fact(False),
    }


def results_by_id(result: dict[str, object]) -> dict[str, dict[str, object]]:
    return {item["rule_id"]: item for item in result["results"]}


class RegulatoryApplicabilityTests(unittest.TestCase):
    def test_gdpr_applies_with_explicit_processing_and_territorial_evidence(self):
        result = evaluate_applicability(gdpr_positive_facts(), ["GDPR"])
        self.assertEqual({item["status"] for item in result["results"]}, {"applicable"})
        self.assertTrue(all(item["supporting_evidence"] for item in result["results"]))

    def test_gdpr_is_unknown_when_geographic_information_is_missing(self):
        facts = {"personal_data_processing": fact(True)}
        result = evaluate_applicability(facts, ["GDPR"])
        self.assertEqual({item["status"] for item in result["results"]}, {"unknown"})
        self.assertTrue(all(item["missing_information"] for item in result["results"]))

    def test_gdpr_not_applicable_when_all_territorial_triggers_are_excluded(self):
        facts = {
            "personal_data_processing": fact(True),
            "gdpr_eu_establishment": fact(False),
            "gdpr_processing_in_context_of_eu_establishment": fact(False),
            "gdpr_offers_goods_or_services_to_eu": fact(False),
            "gdpr_monitors_behavior_in_eu": fact(False),
        }
        result = evaluate_applicability(facts, ["GDPR"])
        self.assertEqual({item["status"] for item in result["results"]}, {"not_applicable"})

    def test_ccpa_applies_when_qualification_processing_and_sale_share_are_supported(self):
        result = evaluate_applicability(ccpa_positive_facts(), ["CCPA"])
        self.assertEqual(len(result["results"]), 3)
        self.assertEqual({item["status"] for item in result["results"]}, {"applicable"})

    def test_ccpa_is_unknown_when_business_or_revenue_information_is_unavailable(self):
        facts = {
            "ccpa_qualifying_business": unavailable(),
            "ccpa_personal_information_processing": fact(True),
            "ccpa_rule_specific_exemption_applies": fact(False),
        }
        result = evaluate_applicability(facts, ["CCPA"])
        self.assertEqual({item["status"] for item in result["results"]}, {"unknown"})
        self.assertTrue(any("revenue" in text for item in result["results"] for text in item["missing_information"]))

    def test_dpdp_applies_after_commencement_with_territorial_facts(self):
        result = evaluate_applicability(
            dpdp_positive_facts(), ["DPDP"], date(2027, 5, 14)
        )
        self.assertEqual({item["status"] for item in result["results"]}, {"applicable"})

    def test_dpdp_staged_commencement_is_not_treated_as_enforceable(self):
        by_id = results_by_id(evaluate_applicability(dpdp_positive_facts(), ["DPDP"]))
        self.assertEqual(by_id["dpdp-notice"]["status"], "not_applicable")
        self.assertIn("not commenced", by_id["dpdp-notice"]["explanation"])
        self.assertEqual(by_id["dpdp-consent"]["status"], "unknown")
        self.assertIn("partially commenced", by_id["dpdp-consent"]["explanation"])

    def test_unknown_when_catalog_version_or_commencement_metadata_is_insufficient(self):
        historical = evaluate_applicability(
            ccpa_positive_facts(), ["CCPA"], date(2022, 12, 31)
        )
        self.assertEqual({item["status"] for item in historical["results"]}, {"unknown"})
        facts = {"dpdp_digital_personal_data_processing": fact(True)}
        future = evaluate_applicability(facts, ["DPDP"], date(2027, 5, 14))
        self.assertTrue(any(item["status"] == "unknown" for item in future["results"]))

    def test_missing_evidence_is_unknown_not_negative(self):
        result = evaluate_applicability({}, ["GDPR"])
        self.assertTrue(all(item["status"] == "unknown" for item in result["results"]))
        self.assertTrue(all(item["missing_information"] for item in result["results"]))
        self.assertTrue(all(not item["supporting_evidence"] for item in result["results"]))

    def test_unobserved_evidence_is_not_used_as_negative_evidence(self):
        facts = {
            "personal_data_processing": fact(True),
            "gdpr_eu_establishment": unavailable("not_observed"),
            "gdpr_offers_goods_or_services_to_eu": fact(False),
            "gdpr_monitors_behavior_in_eu": fact(False),
        }
        result = evaluate_applicability(facts, ["GDPR"])
        self.assertTrue(all(item["status"] == "unknown" for item in result["results"]))
        self.assertTrue(all(any("not_observed" in info for info in item["missing_information"]) for item in result["results"]))

    def test_invalid_or_incomplete_inputs_are_handled_explicitly(self):
        self.assertEqual({item["status"] for item in evaluate_applicability({}, ["GDPR"])["results"]}, {"unknown"})
        with self.assertRaises(ValueError):
            evaluate_applicability({}, ["US-PRIVACY"])
        with self.assertRaises(ValueError):
            evaluate_applicability({"personal_data_processing": {"state": "observed"}}, ["GDPR"])
        with self.assertRaises(ValueError):
            evaluate_applicability({"bad": "input"}, ["GDPR"])
        with self.assertRaises(ValueError):
            evaluate_applicability({"gdpr_eu_establishment": fact(True)}, ["GDPR"], datetime(2026, 1, 1))

    def test_all_legacy_rule_ids_are_supported(self):
        result = evaluate_applicability()
        self.assertEqual(
            {item["rule_id"] for item in result["results"]},
            {rule.rule_id for rule in COMPLIANCE_RULES},
        )

    def test_each_result_contains_required_provenance_fields(self):
        result = evaluate_applicability(gdpr_positive_facts(), ["GDPR"])
        for item in result["results"]:
            self.assertEqual(item["catalog_version"], CATALOG_VERSION)
            self.assertEqual(item["evaluation_date"], date.today().isoformat())
            self.assertTrue(item["explanation"])
            self.assertIn(item["confidence"], {"low", "medium", "high"})

    def test_legacy_assessment_output_is_unchanged(self):
        assessment = evaluate_compliance({})
        self.assertEqual(
            set(assessment),
            {
                "assessment_scope", "framework_summaries", "scores", "risk_distribution",
                "recommendations", "findings", "scoring_method", "limitations",
            },
        )

    def test_scan_orchestration_adds_applicability_without_changing_legacy_fields(self):
        scan = {
            "website": "https://example.test", "title": "Example", "meta_description": None,
            "cookies": [], "third_party_domains": [], "privacy_policy_links": [],
            "privacy_policy_extraction": {"status": "not_found"},
            "consent_observations": {"collection_status": "complete", "dialogs": [], "controls": []},
            "status": "completed",
        }

        async def run():
            with patch("app.services.scan_service.scan_website", new_callable=AsyncMock, return_value=scan), \
                 patch("app.services.scan_service.verify_consent_behavior", new_callable=AsyncMock, return_value={"findings": []}):
                return await run_scan("https://example.test", regulations=["GDPR"])

        import asyncio
        result = asyncio.run(run())
        assessment = result["compliance_assessment"]
        self.assertEqual(assessment["applicability"]["catalog_version"], CATALOG_VERSION)
        self.assertEqual({item["framework"] for item in assessment["applicability"]["results"]}, {"GDPR"})
        self.assertEqual(
        set(assessment) - {"applicability", "evidence_assessment", "scoring_assessment"},
            {
                "assessment_scope", "framework_summaries", "scores", "risk_distribution",
                "recommendations", "findings", "scoring_method", "limitations",
            },
        )


if __name__ == "__main__":
    unittest.main()
