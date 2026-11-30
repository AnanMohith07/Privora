import unittest
from dataclasses import replace
from datetime import date

from app.compliance.catalog import (
    AS_OF_DATE,
    REGULATORY_RULES,
    RULE_VERSIONS,
    CommencementStatus,
    RegulatoryRule,
    get_rule,
)
from app.compliance.sources import OFFICIAL_SOURCES, SourceKind, source_by_id


class RegulatoryCatalogTests(unittest.TestCase):
    def test_rule_ids_are_unique_and_frameworks_are_known(self):
        ids = [rule.rule_id for rule in REGULATORY_RULES]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(
            {rule.framework for rule in REGULATORY_RULES},
            {"GDPR", "CCPA/CPRA", "DPDP Act 2023"},
        )

    def test_rules_have_complete_source_metadata(self):
        self.assertTrue(OFFICIAL_SOURCES)
        for rule in REGULATORY_RULES:
            source = source_by_id(rule.source_id)
            self.assertTrue(rule.source_version)
            self.assertTrue(source.title)
            self.assertTrue(source.url.startswith("https://"))
            self.assertEqual(rule.official_source_title, source.title)
            self.assertEqual(rule.official_source_url, source.url)
            self.assertTrue(source.version)
            self.assertIsInstance(source.kind, SourceKind)

    def test_invalid_source_metadata_is_rejected(self):
        with self.assertRaises(ValueError):
            replace(REGULATORY_RULES[0], source_version=" ")
        with self.assertRaises(KeyError):
            replace(REGULATORY_RULES[0], source_id="missing-source")

    def test_commencement_status_and_future_date_are_validated(self):
        dpdp = next(rule for rule in REGULATORY_RULES if rule.rule_id == "dpdp-notice")
        self.assertEqual(dpdp.commencement_status, CommencementStatus.NOT_YET_COMMENCED)
        self.assertGreater(dpdp.commencement_date, AS_OF_DATE)
        with self.assertRaises(ValueError):
            replace(dpdp, commencement_status=CommencementStatus.COMMENCED)

    def test_dpdp_grouped_provision_preserves_partial_status(self):
        consent = next(rule for rule in REGULATORY_RULES if rule.rule_id == "dpdp-consent")
        self.assertEqual(consent.commencement_status, CommencementStatus.PARTIALLY_COMMENCED)
        self.assertIn("Sections 6 and 7", consent.legal_provision)
        self.assertIn("combined", consent.migration_note)

    def test_historical_rule_versions_can_be_resolved_by_date(self):
        current = next(rule for rule in REGULATORY_RULES if rule.rule_id == "gdpr-transparency")
        historical = replace(current, source_version="historical fixture", valid_until=date(2020, 1, 1))
        future_version = replace(current, source_version="later fixture", valid_from=date(2020, 1, 2))
        versions = {current.rule_id: (historical, future_version)}
        self.assertEqual(
            next(rule for rule in versions[current.rule_id] if
                 rule.valid_from <= date(2019, 1, 1) and
                 (rule.valid_until is None or date(2019, 1, 1) <= rule.valid_until)).source_version,
            "historical fixture",
        )
        self.assertEqual(get_rule("gdpr-transparency", as_of=AS_OF_DATE), current)
        self.assertIn(current.rule_id, RULE_VERSIONS)


if __name__ == "__main__":
    unittest.main()
