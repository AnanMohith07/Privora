import unittest
import uuid

from sqlalchemy import select
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import configure_mappers

from app.models.regulatory_chunk import RegulatoryChunk
from app.models.regulatory_document_version import RegulatoryDocumentVersion
from app.models.regulatory_provision import RegulatoryProvision


class RegulatoryStructuralModelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        configure_mappers()

    def test_empty_and_repeated_provisions_have_distinct_occurrence_identity(self) -> None:
        version_id = uuid.uuid4()
        parent = RegulatoryProvision(
            id=uuid.uuid4(), document_version_id=version_id, provision_reference="Section 3",
            provision_type="section", ordinal=0,
        )
        empty_heading = RegulatoryProvision(
            id=uuid.uuid4(), document_version_id=version_id, provision_reference="Section 3(a)",
            provision_type="subsection", ordinal=1, parent=parent,
        )
        first_occurrence = RegulatoryProvision(
            id=uuid.uuid4(), document_version_id=version_id, provision_reference="Section 3(a)(i)",
            provision_type="clause", ordinal=2, parent=empty_heading,
        )
        repeated_occurrence = RegulatoryProvision(
            id=uuid.uuid4(), document_version_id=version_id, provision_reference="Section 3(a)(i)",
            provision_type="clause", ordinal=3, parent=empty_heading,
        )

        self.assertNotEqual(first_occurrence.id, repeated_occurrence.id)
        self.assertNotEqual(first_occurrence.ordinal, repeated_occurrence.ordinal)
        self.assertEqual(empty_heading.children, [first_occurrence, repeated_occurrence])
        self.assertEqual(empty_heading.chunks, [])

    def test_chunk_provision_continuation_and_nullable_legacy_construction(self) -> None:
        version_id = uuid.uuid4()
        provision = RegulatoryProvision(
            id=uuid.uuid4(), document_version_id=version_id, provision_reference="Article 17",
            provision_type="article", ordinal=0,
        )
        previous = RegulatoryChunk(
            id=uuid.uuid4(), document_version_id=version_id, provision_type="article",
            provision_reference="Article 17", original_text="First part", content_checksum="first",
            chunk_index=0,
        )
        continuation = RegulatoryChunk(
            id=uuid.uuid4(), document_version_id=version_id, provision_type="article",
            provision_reference="Article 17", original_text="Second part", content_checksum="second",
            chunk_index=1, provision=provision, continuation_of=previous,
        )
        legacy = RegulatoryChunk(
            document_version_id=version_id, provision_type="article", provision_reference="Article 18",
            original_text="Existing shape", content_checksum="legacy", chunk_index=2,
        )

        self.assertIs(continuation.provision, provision)
        self.assertIs(continuation.continuation_of, previous)
        self.assertIn(continuation, previous.continuations)
        self.assertIsNone(legacy.provision_id)
        self.assertIsNone(legacy.continuation_of_chunk_id)
        self.assertIsNone(legacy.quality_status)
        self.assertIsNone(legacy.quality_warnings)

    def test_structural_constraints_enforce_parent_version_and_nonself_parent(self) -> None:
        table = RegulatoryProvision.__table__
        constraints = {constraint.name: constraint for constraint in table.constraints}
        parent_fk = constraints["fk_reg_provisions_parent_version"]
        self.assertEqual(
            [column.name for column in parent_fk.columns],
            ["document_version_id", "parent_provision_id"],
        )
        self.assertEqual(
            [element.column.name for element in parent_fk.elements],
            ["document_version_id", "id"],
        )
        self.assertEqual(parent_fk.ondelete, "CASCADE")
        self.assertIn("ck_regulatory_provisions_not_own_parent", constraints)

    def test_existing_regulatory_assistant_chunk_query_still_compiles(self) -> None:
        # The Assistant continues to select the existing chunk/version/document columns.
        query = select(RegulatoryChunk, RegulatoryDocumentVersion).join(
            RegulatoryDocumentVersion,
            RegulatoryChunk.document_version_id == RegulatoryDocumentVersion.id,
        )
        sql = str(query.compile(dialect=postgresql.dialect()))
        self.assertIn("regulatory_chunks", sql)
        self.assertIn("regulatory_document_versions", sql)
        self.assertIn("document_version_id", sql)


if __name__ == "__main__":
    unittest.main()
