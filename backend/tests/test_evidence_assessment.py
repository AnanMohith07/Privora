import unittest
from datetime import date, datetime, timezone
from unittest.mock import AsyncMock, patch

from app.compliance.applicability import evaluate_applicability
from app.compliance.catalog import CATALOG_VERSION
from app.compliance.engine import evaluate_compliance
from app.compliance.evidence import EvidenceRecord, collect_evidence, evaluate_evidence
from app.compliance.rules import COMPLIANCE_RULES
from app.schemas.scans import ScanResponse
from app.services.scan_service import run_scan


def fact(value: bool) -> dict[str, object]:
    return {
        "state": "observed", "value": value, "source": "test fixture",
        "description": "Explicit, sourced test fact.",
    }


def all_applicable() -> list[dict[str, object]]:
    facts = {
        "personal_data_processing": fact(True),
        "gdpr_eu_establishment": fact(True),
        "gdpr_processing_in_context_of_eu_establishment": fact(True),
        "gdpr_offers_goods_or_services_to_eu": fact(False),
        "gdpr_monitors_behavior_in_eu": fact(False),
        "ccpa_qualifying_business": fact(True),
        "ccpa_personal_information_processing": fact(True),
        "ccpa_rule_specific_exemption_applies": fact(False),
        "ccpa_sale_or_sharing": fact(True),
        "dpdp_digital_personal_data_processing": fact(True),
        "dpdp_territorial_scope": fact(True),
        "dpdp_rule_specific_exclusion_applies": fact(False),
    }
    return evaluate_applicability(facts, evaluation_date=date(2027, 5, 14))["results"]


def applicability_for(rule_id: str, status: str) -> list[dict[str, object]]:
    return [{
        "rule_id": rule_id, "status": status,
        "evaluation_date": date.today().isoformat(),
        "catalog_version": CATALOG_VERSION,
    }]


def base_scan() -> dict[str, object]:
    return {
        "website": "https://example.test/",
        "title": "Example privacy information",
        "meta_description": "Example site description",
        "cookies": [],
        "third_party_domains": [],
        "third_party_domain_analysis": [],
        "consent_analysis": {
            "interface_detected": "unavailable", "detected_controls": [],
            "evidence": [], "limitations": [],
        },
        "consent_verification": {"findings": []},
        "privacy_policy_analysis": {
            "extraction": {"status": "extracted", "policy_url": "https://example.test/privacy"},
            "topics": [], "disclosures": [], "quality_findings": [],
        },
    }


class EvidenceRecordTests(unittest.TestCase):
    def record(self, **overrides: object) -> EvidenceRecord:
        values: dict[str, object] = {
            "evidence_id": "ev_test",
            "evidence_type": "cookie_observation",
            "source_url": "https://example.test/",
            "source_location": "cookie store",
            "observed_value": "session cookie",
            "related_rule_ids": ("gdpr-lawful-basis",),
            "observation_timestamp": datetime.now(timezone.utc),
            "status": "observed",
            "confidence": "low",
            "explanation": "Observed in browser context.",
        }
        values.update(overrides)
        return EvidenceRecord(**values)  # type: ignore[arg-type]

    def test_record_validates_required_fields_and_types(self):
        self.assertEqual(self.record().to_dict()["evidence_id"], "ev_test")
        with self.assertRaises(ValueError):
            self.record(source_url="file:///private")
        with self.assertRaises(ValueError):
            self.record(evidence_type="unsupported")
        with self.assertRaises(ValueError):
            self.record(status="bad_status")
        with self.assertRaises(ValueError):
            self.record(observation_timestamp=datetime.now())
        with self.assertRaises(ValueError):
            self.record(related_rule_ids=None)


class EvidenceCollectionTests(unittest.TestCase):
    def test_cookie_evidence_maps_to_relevant_rules_with_limits(self):
        scan = base_scan()
        scan["cookies"] = [{"name": "_ga", "domain": ".example.test", "classification": {"category": "Analytics"}}]
        records = collect_evidence(scan)
        cookie = next(item for item in records if item.evidence_type == "cookie_observation")
        self.assertIn("gdpr-lawful-basis", cookie.related_rule_ids)
        self.assertIn("does not establish purpose", cookie.explanation)

    def test_third_party_and_tracker_evidence_are_traceable(self):
        scan = base_scan()
        scan["third_party_domain_analysis"] = [{
            "domain": "www.google-analytics.com", "category": "Analytics",
            "service_name": "Google Analytics",
        }]
        records = collect_evidence(scan)
        self.assertTrue(any(item.evidence_type == "third_party_domain" for item in records))
        tracker = next(item for item in records if item.evidence_type == "tracker_observation")
        self.assertEqual(tracker.status, "observed")
        self.assertIn("does not prove", tracker.explanation)

    def test_consent_banner_and_mechanism_evidence_are_supported(self):
        scan = base_scan()
        scan["consent_analysis"] = {
            "interface_detected": "detected",
            "detected_controls": [{"kind": "reject", "label": "Reject optional cookies"}],
            "evidence": ["Visible consent controls."],
        }
        records = collect_evidence(scan)
        self.assertTrue(any(item.evidence_type == "consent_banner_observation" for item in records))
        control = next(item for item in records if item.evidence_type == "consent_mechanism_observation")
        self.assertIn("gdpr-lawful-basis", control.related_rule_ids)
        self.assertIn("does not establish", control.explanation)

    def test_policy_topic_and_excerpt_evidence_map_to_rules(self):
        scan = base_scan()
        scan["privacy_policy_analysis"]["topics"] = [{
            "topic": "User Privacy Rights", "status": "identified",
            "evidence": ["You may request access to your personal information."],
            "section": "Your Rights",
        }]
        records = collect_evidence(scan)
        topic = next(item for item in records if item.evidence_type == "privacy_policy_topic_detection")
        excerpt = next(item for item in records if item.evidence_type == "privacy_policy_excerpt")
        self.assertIn("ccpa-rights", topic.related_rule_ids)
        self.assertIn("dpdp-rights-grievance", excerpt.related_rule_ids)

    def test_form_collection_is_marked_not_observed_not_absent(self):
        records = collect_evidence(base_scan())
        form = next(item for item in records if item.evidence_type == "form_personal_data_collection")
        self.assertEqual(form.status, "not_observed")
        self.assertIn("not evidence", form.explanation)


class EvidenceAssessmentTests(unittest.TestCase):
    def test_supported_result_links_disclosure_evidence(self):
        scan = base_scan()
        scan["privacy_policy_analysis"]["topics"] = [{
            "topic": "Personal Data Collection", "status": "identified",
            "evidence": ["We collect personal information to provide services."],
        }]
        result = evaluate_evidence(scan, applicability_for("gdpr-transparency", "applicable"))
        finding = next(item for item in result["results"] if item["rule_id"] == "gdpr-transparency")
        self.assertEqual(finding["status"], "supported")
        self.assertTrue(finding["evidence_ids"])
        self.assertTrue(finding["additional_information_required"])

    def test_missing_topic_in_extracted_policy_is_only_a_potential_gap(self):
        scan = base_scan()
        scan["privacy_policy_analysis"]["topics"] = [{
            "topic": "Personal Data Collection", "status": "not_identified", "evidence": [],
        }]
        result = evaluate_evidence(scan, applicability_for("gdpr-transparency", "applicable"))
        finding = next(item for item in result["results"] if item["rule_id"] == "gdpr-transparency")
        self.assertEqual(finding["status"], "potential_gap")
        self.assertIn("not proof", finding["explanation"])

    def test_cookie_only_evidence_is_insufficient_for_lawful_basis(self):
        scan = base_scan()
        scan["cookies"] = [{"name": "session", "domain": "example.test"}]
        result = evaluate_evidence(scan, applicability_for("gdpr-lawful-basis", "applicable"))
        finding = next(item for item in result["results"] if item["rule_id"] == "gdpr-lawful-basis")
        self.assertEqual(finding["status"], "insufficient_evidence")

    def test_suspected_reject_behavior_is_a_potential_gap_not_a_violation(self):
        scan = base_scan()
        scan["consent_verification"]["findings"] = [{
            "choice": "reject", "behavior": "suspected",
            "evidence": ["External request continued in this sample."],
        }]
        result = evaluate_evidence(scan, applicability_for("gdpr-lawful-basis", "applicable"))
        finding = next(item for item in result["results"] if item["rule_id"] == "gdpr-lawful-basis")
        self.assertEqual(finding["status"], "potential_gap")
        self.assertNotIn("violation", finding["explanation"].lower())

    def test_unknown_applicability_is_not_evaluated(self):
        result = evaluate_evidence(base_scan(), applicability_for("gdpr-transparency", "unknown"))
        finding = next(item for item in result["results"] if item["rule_id"] == "gdpr-transparency")
        self.assertEqual(finding["status"], "not_evaluated")
        self.assertEqual(finding["applicability_status"], "unknown")

    def test_stale_or_wrong_catalog_applicability_is_unknown(self):
        result = evaluate_evidence(
            base_scan(),
            [{
                "rule_id": "gdpr-transparency", "status": "applicable",
                "evaluation_date": "2020-01-01", "catalog_version": "old-catalog",
            }],
        )
        finding = next(item for item in result["results"] if item["rule_id"] == "gdpr-transparency")
        self.assertEqual(finding["status"], "not_evaluated")
        self.assertEqual(finding["applicability_status"], "unknown")

    def test_not_applicable_rule_is_not_evaluated(self):
        result = evaluate_evidence(base_scan(), applicability_for("gdpr-transparency", "not_applicable"))
        finding = next(item for item in result["results"] if item["rule_id"] == "gdpr-transparency")
        self.assertEqual(finding["status"], "not_evaluated")
        self.assertIn("not applicable", finding["explanation"])

    def test_results_and_recommendations_are_traceable(self):
        scan = base_scan()
        scan["privacy_policy_analysis"]["topics"] = [{
            "topic": "Personal Data Collection", "status": "not_identified", "evidence": [],
        }]
        result = evaluate_evidence(scan, applicability_for("gdpr-transparency", "applicable"))
        records = {item["evidence_id"]: item for item in result["records"]}
        finding = next(item for item in result["results"] if item["rule_id"] == "gdpr-transparency")
        self.assertTrue(all(evidence_id in records for evidence_id in finding["evidence_ids"]))
        self.assertTrue(all("gdpr-transparency" in records[evidence_id]["related_rule_ids"] for evidence_id in finding["evidence_ids"]))
        recommendation = result["recommendations"][0]
        self.assertEqual(recommendation["related_rule_id"], "gdpr-transparency")
        self.assertTrue(recommendation["supporting_evidence"])
        self.assertTrue(recommendation["additional_verification_required"])

    def test_all_nine_rule_ids_receive_results(self):
        result = evaluate_evidence(base_scan(), all_applicable())
        self.assertEqual(
            {item["rule_id"] for item in result["results"]},
            {rule.rule_id for rule in COMPLIANCE_RULES},
        )

    def test_assessment_uses_catalog_version_and_timestamp(self):
        result = evaluate_evidence(base_scan(), all_applicable())
        self.assertEqual(result["catalog_version"], CATALOG_VERSION)
        self.assertTrue(result["evaluated_at"].endswith("+00:00"))

    def test_existing_scores_and_recommendations_remain_unchanged(self):
        scan = base_scan()
        legacy = evaluate_compliance(scan)
        evaluate_evidence(scan, all_applicable())
        self.assertEqual(legacy["scores"], evaluate_compliance(scan)["scores"])
        self.assertEqual(legacy["recommendations"], evaluate_compliance(scan)["recommendations"])

    def test_invalid_applicability_input_fails_explicitly(self):
        with self.assertRaises(ValueError):
            evaluate_evidence(base_scan(), [{"status": "unknown"}])


class EvidenceIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_scan_adds_evidence_assessment_without_removing_api_fields(self):
        scan = {
            **base_scan(),
            "cookie_count": 0,
            "third_party_domains": [],
            "third_party_domain_count": 0,
            "third_party_requests": [],
            "privacy_policy_links": [],
            "privacy_policy_extraction": {"status": "not_found", "limitations": []},
            "consent_observations": {"collection_status": "complete", "dialogs": [], "controls": []},
            "network_request_count": 1,
            "status": "completed",
        }
        scan["privacy_policy_analysis"] = None
        async def run():
            with patch("app.services.scan_service.scan_website", new_callable=AsyncMock, return_value=scan), \
                 patch("app.services.scan_service.verify_consent_behavior", new_callable=AsyncMock, return_value={"status": "completed", "experiments": {}, "findings": [], "limitations": []}):
                return await run_scan("https://example.test", regulations=["GDPR"])

        result = await run()
        assessment = result["compliance_assessment"]
        self.assertIn("applicability", assessment)
        self.assertIn("evidence_assessment", assessment)
        self.assertIn("scores", assessment)
        self.assertIn("recommendations", assessment)
        self.assertEqual(assessment["scores"], evaluate_compliance(result)["scores"])
        response = ScanResponse.model_validate(result)
        self.assertEqual(response.status, "completed")
        self.assertTrue(response.compliance_assessment)


if __name__ == "__main__":
    unittest.main()
