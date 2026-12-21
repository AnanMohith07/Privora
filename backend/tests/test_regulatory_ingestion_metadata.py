import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import MagicMock

from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

from app.api import regulatory_assistant
from app.models.regulatory_chunk import RegulatoryChunk
from app.models.regulatory_document import RegulatoryDocument
from app.models.regulatory_document_version import RegulatoryDocumentVersion
from app.models.regulatory_provision import RegulatoryProvision
from app.schemas.regulatory_assistant import AskResponse
from app.services.regulatory.chunking import ChunkingResult, StructuralProvision, parse_pages
from app.services.regulatory.document_processor import (
    PreparedRegulatoryDocument,
    ingest_pdf,
    validate_chunking_result,
)
from regulatory_chunk_fixtures import ccpa_heading_only_sections, ccpa_sections, gdpr_long_article


class RegulatoryParserIdentityTests(unittest.TestCase):
    def test_repeated_references_and_empty_heading_have_distinct_occurrences(self):
        result = parse_pages(ccpa_heading_only_sections())
        heading_nodes = [item for item in result.provisions if item.provision_reference == "Section 1798.121"]
        self.assertTrue(heading_nodes)
        self.assertTrue(any(chunk.provision_occurrence_index == heading_nodes[0].occurrence_index for chunk in result.chunks))

        repeated = parse_pages([(1, "Section 3\nFirst occurrence text.\nSection 3\nSecond occurrence text.")])
        occurrences = [item for item in repeated.provisions if item.provision_reference == "Section 3"]
        self.assertEqual(len(occurrences), 2)
        self.assertNotEqual(occurrences[0].occurrence_index, occurrences[1].occurrence_index)
        self.assertNotEqual(occurrences[0].ordinal, occurrences[1].ordinal)

    def test_nested_nodes_keep_direct_parent_occurrence_identity(self):
        result = parse_pages(ccpa_sections())
        by_id = {item.occurrence_index: item for item in result.provisions}
        nested = next(item for item in result.provisions if item.provision_reference.endswith("(a)(1)"))
        parent = by_id[nested.parent_occurrence_index]
        self.assertTrue(parent.provision_reference.endswith("(a)"))
        self.assertTrue(any(chunk.provision_occurrence_index == nested.occurrence_index for chunk in result.chunks))

    def test_character_split_continuations_are_immediate_and_order_is_unchanged(self):
        result = parse_pages(gdpr_long_article(), max_chars=300)
        article_chunks = [chunk for chunk in result.chunks if chunk.provision_reference == "Article 17"]
        self.assertGreater(len(article_chunks), 1)
        self.assertEqual([chunk.chunk_index for chunk in result.chunks], list(range(len(result.chunks))))
        self.assertIsNone(article_chunks[0].continuation_of_chunk_index)
        self.assertEqual(
            [chunk.continuation_of_chunk_index for chunk in article_chunks[1:]],
            [chunk.chunk_index for chunk in article_chunks[:-1]],
        )

    def test_validation_rejects_missing_occurrences_and_non_predecessor_links(self):
        result = parse_pages(gdpr_long_article(), max_chars=300)
        first, second = result.chunks[:2]
        bad = type(result)(
            provisions=result.provisions,
            chunks=(first, second.__class__(
                **{**second.__dict__, "continuation_of_chunk_index": first.chunk_index - 1}
            ), *result.chunks[2:]),
        )
        with self.assertRaisesRegex(ValueError, "immediately preceding"):
            validate_chunking_result(bad)


class RegulatoryPersistenceMappingTests(unittest.TestCase):
    def test_occurrences_chunks_legacy_parent_continuations_and_warnings_are_mapped(self):
        parsed = parse_pages([(1, "Article 17\n1. " + " ".join(f"term{i:03}" for i in range(100)))], max_chars=300)
        db = MagicMock()
        db.query.return_value.filter_by.return_value.first.return_value = None
        db.query.return_value.filter_by.return_value.order_by.return_value.first.return_value = None
        prepared = PreparedRegulatoryDocument(checksum="a" * 64, parsed=parsed)

        version, created = ingest_pdf(db, Path("synthetic.pdf"), "GDPR", prepared=prepared)

        self.assertTrue(created)
        self.assertEqual(version.id is not None, True)
        self.assertEqual(db.commit.call_count, 0)
        rows = [call.args[0] for call in db.add.call_args_list]
        provisions = [row for row in rows if isinstance(row, RegulatoryProvision)]
        chunks = [row for row in rows if isinstance(row, RegulatoryChunk)]
        self.assertEqual(len(provisions), len(parsed.provisions))
        self.assertEqual(len(chunks), len(parsed.chunks))
        provision_by_ordinal = {row.ordinal: row for row in provisions}
        for source in parsed.provisions:
            row = provision_by_ordinal[source.ordinal]
            if source.parent_occurrence_index is not None:
                parent = next(item for item in parsed.provisions if item.occurrence_index == source.parent_occurrence_index)
                self.assertEqual(row.parent.id, provision_by_ordinal[parent.ordinal].id)
        chunk_by_index = {row.chunk_index: row for row in chunks}
        for source in parsed.chunks:
            row = chunk_by_index[source.chunk_index]
            provision = next(item for item in parsed.provisions if item.occurrence_index == source.provision_occurrence_index)
            self.assertEqual(row.provision_id, provision_by_ordinal[provision.ordinal].id)
            if source.continuation_of_chunk_index is not None:
                self.assertEqual(row.continuation_of_chunk_id, chunk_by_index[source.continuation_of_chunk_index].id)
            self.assertEqual(row.quality_status, source.quality_status)
            self.assertEqual(row.quality_warnings, list(source.quality_warnings))
        article_chunk = chunk_by_index[0]
        subsection_chunks = [row for row in chunks if row.provision_reference == "Article 17(1)"]
        self.assertTrue(subsection_chunks)
        self.assertEqual(subsection_chunks[0].parent_chunk_id, article_chunk.id)

    def test_empty_structural_provision_persists_without_a_chunk(self):
        empty_occurrence = StructuralProvision(
            occurrence_index=0, parent_occurrence_index=None,
            provision_reference="Section 1798.121", provision_type="section", ordinal=0,
        )
        parsed_without_heading_text_chunk = ChunkingResult(provisions=(empty_occurrence,), chunks=())
        db = MagicMock()
        db.query.return_value.filter_by.return_value.first.return_value = None
        db.query.return_value.filter_by.return_value.order_by.return_value.first.return_value = None
        prepared = PreparedRegulatoryDocument(checksum="b" * 64, parsed=parsed_without_heading_text_chunk)

        ingest_pdf(db, Path("synthetic.pdf"), "CCPA", prepared=prepared)

        provisions = [call.args[0] for call in db.add.call_args_list if isinstance(call.args[0], RegulatoryProvision)]
        chunks = [call.args[0] for call in db.add.call_args_list if isinstance(call.args[0], RegulatoryChunk)]
        self.assertTrue(any(row.provision_reference == empty_occurrence.provision_reference for row in provisions))
        self.assertEqual(chunks, [])

    def test_invalid_parser_mapping_fails_before_database_writes(self):
        parsed = parse_pages(gdpr_long_article(), max_chars=300)
        chunks = list(parsed.chunks)
        chunks[0] = chunks[0].__class__(**{**chunks[0].__dict__, "provision_occurrence_index": 9999})
        invalid = type(parsed)(provisions=parsed.provisions, chunks=tuple(chunks))
        db = MagicMock()

        with self.assertRaisesRegex(ValueError, "missing provision occurrence"):
            ingest_pdf(
                db, Path("synthetic.pdf"), "GDPR",
                prepared=PreparedRegulatoryDocument(checksum="c" * 64, parsed=invalid),
            )
        db.add.assert_not_called()


class RegulatoryIngestionTransactionTests(unittest.TestCase):
    def test_existing_ask_response_contract_is_unchanged(self):
        route = next(route for route in regulatory_assistant.router.routes if route.path.endswith("/ask"))
        self.assertIs(route.response_model, AskResponse)
        self.assertEqual(
            set(AskResponse.model_fields),
            {
                "answer", "framework", "relevant_provisions", "citations",
                "source_excerpts", "sufficient_information", "disclaimer",
            },
        )

    def _upload(self):
        return UploadFile(
            filename="synthetic.pdf", file=BytesIO(b"%PDF-synthetic"),
            headers=Headers({"content-type": "application/pdf"}),
        )

    def test_embedding_failure_occurs_before_ingestion_writes(self):
        parsed = parse_pages([(1, "Article 17\nA short provision.")])
        prepared = PreparedRegulatoryDocument(checksum="d" * 64, parsed=parsed)
        db = MagicMock()
        with (
            unittest.mock.patch.object(regulatory_assistant, "prepare_pdf", return_value=prepared),
            unittest.mock.patch.object(regulatory_assistant, "find_existing_version", return_value=None),
            unittest.mock.patch.object(regulatory_assistant, "embed_texts", side_effect=RuntimeError("embedding failed")),
            unittest.mock.patch.object(regulatory_assistant, "ingest_pdf") as persist,
        ):
            with self.assertRaises(HTTPException) as raised:
                regulatory_assistant.ingest_document(
                    framework="GDPR", file=self._upload(), title=None, version_label=None,
                    source_url="https://example.org/regulation.pdf", db=db, _user=object(),
                )
        self.assertEqual(raised.exception.status_code, 502)
        persist.assert_not_called()
        db.rollback.assert_called()

    def test_persistence_or_commit_failure_rolls_back_request_transaction(self):
        parsed = parse_pages([(1, "Article 17\nA short provision.")])
        prepared = PreparedRegulatoryDocument(checksum="e" * 64, parsed=parsed)
        version = MagicMock(id="version-id", version_label="v1")
        db = MagicMock()
        db.commit.side_effect = RuntimeError("commit failed")
        with (
            unittest.mock.patch.object(regulatory_assistant, "prepare_pdf", return_value=prepared),
            unittest.mock.patch.object(regulatory_assistant, "find_existing_version", return_value=None),
            unittest.mock.patch.object(regulatory_assistant, "embed_texts", return_value=[[0.0] * 768]),
            unittest.mock.patch.object(regulatory_assistant, "ingest_pdf", return_value=(version, True)),
        ):
            with self.assertRaises(HTTPException) as raised:
                regulatory_assistant.ingest_document(
                    framework="GDPR", file=self._upload(), title=None, version_label=None,
                    source_url="https://example.org/regulation.pdf", db=db, _user=object(),
                )
        self.assertEqual(raised.exception.status_code, 502)
        db.rollback.assert_called()


if __name__ == "__main__":
    unittest.main()
