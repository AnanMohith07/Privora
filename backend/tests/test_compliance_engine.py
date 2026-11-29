import unittest

from app.scanner.compliance_engine import COMPLIANCE_RULES, calculate_scores, evaluate_compliance, generate_recommendations, knowledge_base


class ComplianceKnowledgeBaseTests(unittest.TestCase):
    def test_catalogue_has_referenced_rules_for_all_frameworks(self):
        catalog = knowledge_base()
        self.assertEqual(len(catalog), len(COMPLIANCE_RULES))
        self.assertEqual({item["framework"] for item in catalog}, {"GDPR", "CCPA/CPRA", "DPDP Act 2023"})
        for item in catalog:
            self.assertTrue(item["reference"])
            self.assertTrue(item["applicability"])
            self.assertTrue(item["required_evidence"])
            self.assertTrue(item["assessment_criteria"])
            self.assertTrue(item["risk_category"])


class ComplianceEvaluationTests(unittest.TestCase):
    def test_missing_scan_evidence_is_inconclusive_not_noncompliant(self):
        result = evaluate_compliance({})
        self.assertTrue(all(item["status"] == "inconclusive" for item in result["findings"]))
        self.assertTrue(all(item["missing_evidence"] for item in result["findings"]))

    def test_missing_topic_in_bounded_policy_text_is_only_potential_issue(self):
        scan = {"privacy_policy_analysis": {"topics": [{
            "topic": "User Privacy Rights", "status": "not_identified", "evidence": []
        }]}}
        result = evaluate_compliance(scan)
        rights = [item for item in result["findings"] if item["framework"] == "GDPR" and item["reference"] == "Articles 12 and 15–22"][0]
        self.assertEqual(rights["status"], "potential_issue")
        self.assertEqual(rights["confidence"], "medium")

    def test_topic_mention_does_not_produce_compliant_outcome(self):
        scan = {"privacy_policy_analysis": {"topics": [{
            "topic": "Data Retention", "status": "identified", "evidence": ["We retain personal data."]
        }]}}
        result = evaluate_compliance(scan)
        retention = next(item for item in result["findings"] if item["rule_id"] == "gdpr-retention")
        self.assertEqual(retention["status"], "inconclusive")
        self.assertIn("adequacy", retention["explanation"])

    def test_inconclusive_and_unknown_applicability_do_not_reduce_score(self):
        findings = [
            {"framework": "GDPR", "status": "potential_issue", "applicability_status": "unknown", "risk_level": "high", "confidence": "high"},
            {"framework": "GDPR", "status": "inconclusive", "applicability_status": "applicable", "risk_level": "critical", "confidence": "high"},
        ]
        scores = calculate_scores(findings)
        self.assertIsNone(scores["GDPR"]["score"])
        self.assertEqual(scores["GDPR"]["excluded_unknown_applicability"], 1)
        self.assertEqual(scores["GDPR"]["excluded_inconclusive"], 1)

    def test_confidence_weighted_scoring_and_finding_based_recommendations(self):
        findings = [
            {"rule_id": "a", "framework": "GDPR", "reference": "Article 13", "status": "potential_issue", "applicability_status": "applicable", "risk_level": "high", "confidence": "low", "recommended_action": "Review notice", "explanation": "Possible gap"},
            {"rule_id": "b", "framework": "GDPR", "reference": "Article 14", "status": "potential_issue", "applicability_status": "applicable", "risk_level": "high", "confidence": "low", "recommended_action": "Review notice", "explanation": "Possible gap"},
            {"rule_id": "c", "framework": "GDPR", "reference": "Article 6", "status": "compliant", "applicability_status": "applicable", "risk_level": "low", "confidence": "high", "recommended_action": "No action", "explanation": "Mention exists"},
        ]
        scores = calculate_scores(findings)
        self.assertEqual(scores["GDPR"]["score"], 86.4)
        recommendations = generate_recommendations(findings)
        self.assertEqual(len(recommendations), 1)
        self.assertEqual(recommendations[0]["related_finding_ids"], ["a", "b"])


if __name__ == "__main__":
    unittest.main()
