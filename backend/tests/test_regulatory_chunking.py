import unittest
from pathlib import Path
from unittest.mock import patch

from app.services.regulatory import document_processor
from app.services.regulatory.chunking import chunk_pages
from regulatory_chunk_fixtures import (
    ccpa_sections,
    ccpa_heading_only_sections,
    dpdp_nested_sections,
    dpdp_section_33_mixed_text,
    gdpr_article_pages,
    gdpr_long_article,
)


class RegulatoryPdfExtractionTests(unittest.TestCase):
    def test_extract_pdf_preserves_page_numbers_and_skips_empty_pages(self):
        pages = [
            type("Page", (), {"extract_text": lambda self: "First page"})(),
            type("Page", (), {"extract_text": lambda self: "   "})(),
            type("Page", (), {"extract_text": lambda self: "Third page"})(),
        ]
        reader = type("Reader", (), {"pages": pages})()
        with patch.object(document_processor, "PdfReader", return_value=reader):
            extracted = document_processor.extract_pdf("synthetic.pdf")
        self.assertEqual(extracted, [(1, "First page"), (3, "Third page")])


class OriginalSourcePdfValidationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        docs = Path(__file__).resolve().parents[2] / "docs"
        cls.gdpr_chunks = chunk_pages(document_processor.extract_pdf(docs / "GDPR.pdf"))
        cls.ccpa_chunks = chunk_pages(document_processor.extract_pdf(docs / "ccpa_statute.pdf"))
        cls.dpdp_chunks = chunk_pages(document_processor.extract_pdf(docs / "DPDP.pdf"))

    def test_gdpr_articles_3_and_17_parse_without_losing_article_paragraph_structure(self):
        for article, expected in (("Article 3", {"Article 3(1)", "Article 3(2)", "Article 3(3)"}),
                                  ("Article 17", {"Article 17(1)", "Article 17(1)(a)", "Article 17(1)(b)"})):
            references = {chunk.provision_reference for chunk in self.gdpr_chunks}
            self.assertTrue(expected.issubset(references), article)
            self.assertTrue(any(chunk.page_number in {32, 33, 43, 44} for chunk in self.gdpr_chunks if chunk.provision_reference == article))

    def test_ccpa_empty_intermediate_subsection_preserves_structural_parent(self):
        children = [chunk for chunk in self.ccpa_chunks if chunk.provision_reference in {
            "Section 1798.120(a)(1)", "Section 1798.120(a)(2)"
        }]
        self.assertEqual(len(children), 2)
        self.assertTrue(all(chunk.parent_provision_reference == "Section 1798.120(a)" for chunk in children))
        self.assertTrue(all(chunk.parent_chunk_index is not None for chunk in children))

    def test_dpdp_section_33_retains_text_and_flags_page_layout_contamination(self):
        chunks = [chunk for chunk in self.dpdp_chunks if chunk.provision_reference.startswith("Section 33")]
        first_subsection = next(chunk for chunk in chunks if chunk.provision_reference == "Section 33(1)" and chunk.page_number == 16)
        continuation = next(chunk for chunk in chunks if chunk.provision_reference == "Section 33(1)" and chunk.page_number == 17)
        self.assertIn("Orders passed", first_subsection.text)
        self.assertIn("possible_mixed_layout_text", first_subsection.quality_warnings)
        self.assertEqual(continuation.continuation_of_chunk_index, first_subsection.chunk_index)
        self.assertIn("Section 33(2)(a)", {chunk.provision_reference for chunk in chunks})

    def test_valid_semicolon_list_ending_is_not_marked_as_incomplete(self):
        clause = next(chunk for chunk in self.dpdp_chunks if chunk.provision_reference == "Section 3(a)(ii)")
        self.assertTrue(clause.text.rstrip().endswith(";"))
        self.assertNotIn("text_may_be_incomplete", clause.quality_warnings)


class GdprChunkingTests(unittest.TestCase):
    def test_article_continuation_across_pages_keeps_reference_order_and_pages(self):
        pages = [
            (32, "Article 3\n(1) The territorial scope begins here."),
            (33, "(2) The scope continues on the next page."),
        ]
        chunks = chunk_pages(pages)
        article_chunks = [chunk for chunk in chunks if chunk.provision_reference.startswith("Article 3")]
        self.assertEqual([chunk.provision_reference for chunk in article_chunks], ["Article 3", "Article 3(1)", "Article 3(2)"])
        self.assertEqual([chunk.page_number for chunk in article_chunks], [32, 32, 33])
        self.assertEqual([chunk.chunk_index for chunk in article_chunks], sorted(chunk.chunk_index for chunk in article_chunks))
        self.assertEqual(article_chunks[1].paragraph_reference, "Article 3(1)")
        self.assertEqual(article_chunks[2].paragraph_reference, "Article 3(2)")
        self.assertEqual(article_chunks[2].parent_chunk_index, 0)

    def test_long_article_chunks_reconstruct_in_order_without_losing_or_repeating_heading(self):
        chunks = chunk_pages(gdpr_long_article(), max_chars=300)
        article_chunks = [chunk for chunk in chunks if chunk.provision_reference == "Article 17"]
        self.assertGreater(len(article_chunks), 1)
        self.assertEqual([chunk.chunk_index for chunk in article_chunks], sorted(chunk.chunk_index for chunk in article_chunks))
        self.assertEqual(sum(chunk.text.count("Article 17") for chunk in article_chunks), 1)
        reconstructed = " ".join(chunk.text for chunk in article_chunks)
        self.assertTrue(all(f"term{index:03d}" in reconstructed for index in range(90)))
        self.assertTrue(all(len(chunk.text) <= 300 for chunk in article_chunks))
        self.assertTrue(all(chunk.parent_chunk_index is None for chunk in article_chunks))
        self.assertEqual([chunk.continuation_of_chunk_index for chunk in article_chunks[1:]], [chunk.chunk_index for chunk in article_chunks[:-1]])

    def test_page_continuations_do_not_duplicate_article_heading(self):
        chunks = chunk_pages(gdpr_article_pages())
        article_chunks = [chunk for chunk in chunks if chunk.provision_reference == "Article 3"]
        self.assertEqual(len(article_chunks), 2)
        self.assertEqual(article_chunks[0].text.count("Article 3"), 1)
        self.assertNotIn("Article 3", article_chunks[1].text)
        self.assertEqual([chunk.page_number for chunk in article_chunks], [32, 33])
        self.assertEqual(article_chunks[1].continuation_of_chunk_index, article_chunks[0].chunk_index)

    def test_character_split_then_consecutive_page_continuations_form_one_chain(self):
        body = " ".join(f"word{index:03d}" for index in range(100))
        chunks = chunk_pages([
            (1, f"Article 3\n{body}"),
            (2, "Continuation on page two " + "second " * 40),
            (3, "Continuation on page three."),
        ], max_chars=300)
        article = [chunk for chunk in chunks if chunk.provision_reference == "Article 3"]
        self.assertGreaterEqual(len(article), 4)
        self.assertEqual(article[0].continuation_of_chunk_index, None)
        self.assertEqual(
            [chunk.continuation_of_chunk_index for chunk in article[1:]],
            [chunk.chunk_index for chunk in article[:-1]],
        )
        self.assertEqual([chunk.page_number for chunk in article[-2:]], [2, 3])
        self.assertTrue(all(chunk.parent_chunk_index is None for chunk in article))

    def test_nested_subsection_page_continuation_keeps_section_parent(self):
        chunks = chunk_pages([
            (1, "Article 7\n(1) The first paragraph begins.\n(2) A sibling paragraph."),
            (2, "The paragraph continues on this page."),
            (3, "And continues once more."),
        ])
        paragraph = [chunk for chunk in chunks if chunk.provision_reference == "Article 7(2)"]
        self.assertEqual(len(paragraph), 3)
        self.assertEqual(paragraph[1].continuation_of_chunk_index, paragraph[0].chunk_index)
        self.assertEqual(paragraph[2].continuation_of_chunk_index, paragraph[1].chunk_index)
        self.assertTrue(all(chunk.parent_chunk_index == 0 for chunk in paragraph))


class CcpaChunkingTests(unittest.TestCase):
    def test_duplicate_headings_are_not_returned_as_duplicate_section_nodes(self):
        chunks = chunk_pages(ccpa_sections())
        headings = [chunk for chunk in chunks if chunk.provision_type == "section" and chunk.provision_reference == "Section 1798.120"]
        self.assertEqual(len(headings), 1)

    def test_same_reference_after_substantive_text_remains_separate(self):
        chunks = chunk_pages([(3, "California Consumer Privacy Act\n1798.120. First heading.\nSubstantive clause.\n1798.120. Second heading.")])
        sections = [chunk for chunk in chunks if chunk.provision_type == "section" and chunk.provision_reference == "Section 1798.120"]
        self.assertEqual(len(sections), 2)

    def test_different_adjacent_heading_text_is_not_consolidated(self):
        chunks = chunk_pages([(3, "California Consumer Privacy Act\n1798.120. First title.\n1798.120. Different title.")])
        sections = [chunk for chunk in chunks if chunk.provision_type == "section" and chunk.provision_reference == "Section 1798.120"]
        self.assertEqual(len(sections), 2)
        self.assertIn("First title", sections[0].text)
        self.assertIn("Different title", sections[1].text)

    def test_inline_and_whitespace_separated_marker_paths_are_preserved(self):
        chunks = chunk_pages([(3, "California Consumer Privacy Act\n1798.120. Consumers\n(a)   (1)   First nested clause.\n(c)(ii)(A) Another nested clause.")])
        references = {chunk.provision_reference for chunk in chunks}
        self.assertIn("Section 1798.120(a)(1)", references)
        self.assertIn("Section 1798.120(c)(ii)(A)", references)

    def test_ordinary_ccpa_parenthetical_prose_is_not_assigned_a_subsection(self):
        chunks = chunk_pages([(3, "California Consumer Privacy Act\n1798.120. Consumers\n(a) This is ordinary parenthetical prose.")])
        section = next(chunk for chunk in chunks if chunk.provision_type == "section")
        self.assertIn("(a) This is ordinary parenthetical prose.", section.text)
        self.assertIn("ambiguous_subsection_marker", section.quality_warnings)

    def test_section_reference_trailing_punctuation_is_normalized(self):
        chunks = chunk_pages(ccpa_sections())
        references = {chunk.provision_reference for chunk in chunks}
        self.assertIn("Section 1798.120", references)
        self.assertFalse(any(reference.endswith(".") for reference in references))

    def test_heading_only_section_is_separate_from_following_substantive_section(self):
        chunks = chunk_pages(ccpa_heading_only_sections())
        bare = [chunk for chunk in chunks if chunk.provision_reference == "Section 1798.121"]
        substantive = [chunk for chunk in chunks if chunk.provision_reference == "Section 1798.122"]
        self.assertEqual([chunk.text for chunk in bare], ["1798.121."])
        self.assertEqual([chunk.text for chunk in substantive], ["1798.122. Notice and disclosure."])

    def test_nested_markers_are_parsed_as_distinct_hierarchy_levels(self):
        chunks = chunk_pages(ccpa_sections())
        references = {chunk.provision_reference for chunk in chunks}
        self.assertIn("Section 1798.120(a)(1)", references)
        self.assertIn("Section 1798.120(a)(2)", references)

    def test_sibling_subsections_share_section_parent(self):
        chunks = chunk_pages(ccpa_sections())
        siblings = [chunk for chunk in chunks if chunk.provision_reference in {
            "Section 1798.120(b)", "Section 1798.120(c)", "Section 1798.120(d)"
        }]
        self.assertEqual(len(siblings), 3)
        parent_indices = {chunk.parent_chunk_index for chunk in siblings}
        self.assertEqual(len(parent_indices), 1)
        self.assertNotIn(None, parent_indices)
        parent = chunks[next(iter(parent_indices))]
        self.assertEqual(parent.provision_reference, "Section 1798.120")


class DpdpChunkingTests(unittest.TestCase):
    def test_nested_markers_keep_their_full_reference_path(self):
        chunks = chunk_pages(dpdp_nested_sections())
        references = {chunk.provision_reference for chunk in chunks}
        self.assertTrue({
            "Section 3(a)",
            "Section 3(a)(i)",
            "Section 3(a)(ii)",
            "Section 3(a)(ii)(A)",
            "Section 3(a)(ii)(B)",
        }.issubset(references))

    def test_bare_and_substantive_sections_remain_distinguishable(self):
        chunks = chunk_pages(dpdp_nested_sections())
        section_four = [chunk for chunk in chunks if chunk.provision_reference == "Section 4"]
        section_five = [chunk for chunk in chunks if chunk.provision_reference == "Section 5"]
        self.assertEqual([chunk.text for chunk in section_four], ["4."])
        self.assertEqual([chunk.text for chunk in section_five], ["5. This section contains its complete substantive text."])

    def test_page_continuation_is_kept_in_source_order_with_page_metadata(self):
        chunks = chunk_pages(dpdp_section_33_mixed_text())
        section_33 = [chunk for chunk in chunks if chunk.provision_reference.startswith("Section 33")]
        self.assertGreaterEqual(len(section_33), 2)
        self.assertEqual([chunk.chunk_index for chunk in section_33], sorted(chunk.chunk_index for chunk in section_33))
        self.assertEqual(section_33[-1].page_number, 2)
        self.assertEqual(section_33[-1].continuation_of_chunk_index, section_33[-2].chunk_index)
        self.assertEqual(section_33[-1].parent_chunk_index, section_33[-2].parent_chunk_index)

    def test_section_33_mixed_text_is_marked_uncertain(self):
        chunks = chunk_pages(dpdp_section_33_mixed_text())
        section_33 = [chunk for chunk in chunks if chunk.provision_reference.startswith("Section 33")]
        self.assertTrue(section_33)
        self.assertTrue(all(getattr(chunk, "quality_status", None) == "uncertain" for chunk in section_33))

    def test_marker_only_line_is_retained_as_a_structural_marker(self):
        chunks = chunk_pages([(1, "Digital Personal Data Protection Act\n1. First section.\n2. Second section.\n3. Third section.\n(a)\n(i) Nested item.")])
        clause = next(chunk for chunk in chunks if chunk.provision_reference == "Section 3(a)")
        self.assertEqual(clause.text, "(a)")

    def test_ordinary_parenthetical_prose_is_retained_and_flagged(self):
        chunks = chunk_pages([(1, "Digital Personal Data Protection Act\n1. First.\n2. Second.\n3. Third.\n(a) This is ordinary parenthetical prose.\n(1) This is also ordinary prose.")])
        section = next(chunk for chunk in chunks if chunk.provision_reference == "Section 3")
        self.assertIn("(a) This is ordinary parenthetical prose.", section.text)
        self.assertIn("(1) This is also ordinary prose.", section.text)
        self.assertIn("ambiguous_subsection_marker", section.quality_warnings)

    def test_roman_marker_is_nested_but_root_roman_is_reviewed(self):
        chunks = chunk_pages([(1, "Digital Personal Data Protection Act\n1. First.\n2. Second.\n3. Third.\n(a) Parent clause.\n(i) Nested Roman clause.\n4. Fourth.\n(i) Alphabetic or Roman ambiguity.")])
        self.assertIn("Section 3(a)(i)", {chunk.provision_reference for chunk in chunks})
        ambiguous = [chunk for chunk in chunks if "ambiguous_subsection_marker" in chunk.quality_warnings]
        self.assertTrue(ambiguous)


class GeneralChunkingTests(unittest.TestCase):
    def test_chunk_indices_are_sequential_and_character_limit_is_respected(self):
        chunks = chunk_pages(gdpr_long_article(), max_chars=300)
        self.assertEqual([chunk.chunk_index for chunk in chunks], list(range(len(chunks))))
        self.assertTrue(all(len(chunk.text) <= 300 for chunk in chunks))

    def test_character_limit_splitting_preserves_source_text_when_reassembled(self):
        source = "First paragraph has words.\n\nSecond paragraph has additional words. " * 18
        chunks = chunk_pages([(1, "Article 3. " + source)], max_chars=300)
        article_text = "".join(chunk.text for chunk in chunks)
        self.assertEqual(article_text, ("Article 3. " + source).strip())

    def test_same_node_continuation_pieces_can_have_no_parent_relationship(self):
        chunks = chunk_pages(gdpr_long_article(), max_chars=300)
        article_chunks = [chunk for chunk in chunks if chunk.provision_reference == "Article 17"]
        self.assertGreater(len(article_chunks), 1)
        self.assertTrue(all(chunk.parent_chunk_index is None for chunk in article_chunks))

    def test_whitespace_normalization_does_not_overwrite_source_formatting(self):
        chunks = chunk_pages([(1, "Article 3\nFirst line.\n\nSecond line.")])
        article = next(chunk for chunk in chunks if chunk.provision_reference == "Article 3")
        self.assertIn("\n", article.text)

    def test_duplicate_text_is_identified_without_silently_dropping_it(self):
        chunks = chunk_pages([(1, "Article 3\nSame sentence.\nSame sentence.")])
        article = next(chunk for chunk in chunks if chunk.provision_reference == "Article 3")
        self.assertEqual(article.text.count("Same sentence."), 2)
        self.assertTrue(getattr(article, "has_duplicate_text", False))


if __name__ == "__main__":
    unittest.main()
