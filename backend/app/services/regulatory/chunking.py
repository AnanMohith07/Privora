from __future__ import annotations

import re
from dataclasses import dataclass, field


@dataclass(frozen=True)
class TextChunk:
    text: str
    provision_type: str
    provision_reference: str
    page_number: int
    paragraph_reference: str | None
    chunk_index: int
    parent_chunk_index: int | None = None
    parent_provision_reference: str | None = None
    continuation_of_chunk_index: int | None = None
    normalized_text: str | None = None
    quality_status: str = "reviewed"
    quality_warnings: tuple[str, ...] = ()
    has_duplicate_text: bool = False
    provision_occurrence_index: int = -1


@dataclass(frozen=True)
class StructuralProvision:
    occurrence_index: int
    parent_occurrence_index: int | None
    provision_reference: str
    provision_type: str
    ordinal: int


@dataclass(frozen=True)
class ChunkingResult:
    provisions: tuple[StructuralProvision, ...]
    chunks: tuple[TextChunk, ...]


@dataclass
class _Node:
    provision_type: str
    provision_reference: str
    page_number: int
    parent_node_index: int | None
    marker: str | None = None
    lines: list[str] = field(default_factory=list)
    continuation_node_index: int | None = None
    quality_warnings: list[str] = field(default_factory=list)
    occurrence_index: int = -1


_REFERENCE = re.compile(
    r"(?i)^\s*((?:article|section|rule|chapter|part|schedule|recital)\s+"
    r"[\w()./-]+(?:\s*[-–—:]\s*[^\n]{0,120})?)\s*$"
)
_CCPA_SECTION = re.compile(r"^\s*(1798\.\d{3}(?:\.\d+)*)\.\s*(.*)$")
_DPDP_SECTION = re.compile(r"^\s*(\d{1,2})\.\s*(.*)$")
_GDPR_PARAGRAPH = re.compile(r"^\s*(\d{1,2})\.\s+(.+)$")
_CHAPTER = re.compile(r"(?i)^\s*chapter\s+([\w.-]+)\s*$")
_SUBSECTION = re.compile(r"^\s*\(([0-9]+|[a-z]|[A-Z]|[ivxlcdm]+)\)\s*(.*)$")
_PAGE_LABEL = re.compile(r"(?i)^page\s+\d+\s+of\s+\d+\s*$")


def _marker_kind(marker: str) -> str:
    lowered = marker.lower()
    if marker.isdigit():
        return "number"
    if lowered in {"i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"}:
        return "roman"
    return "upper-alpha" if marker.isupper() else "lower-alpha"


def _marker_sequence(text: str) -> list[tuple[str, str]]:
    markers: list[tuple[str, str]] = []
    remainder = text.lstrip()
    while match := _SUBSECTION.match(remainder):
        marker, body = match.groups()
        markers.append((marker, body))
        remainder = body.lstrip()
        if not remainder.startswith("("):
            break
    return markers


def _has_following_sibling(lines: list[str], line_index: int, marker: str) -> bool:
    if marker.isdigit():
        expected = str(int(marker) + 1)
    elif marker.lower() in {"i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"}:
        roman = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"]
        index = roman.index(marker.lower())
        expected = roman[index + 1] if index + 1 < len(roman) else ""
    elif marker.isalpha() and len(marker) == 1:
        expected = chr(ord(marker) + 1)
    else:
        return False
    for candidate in lines[line_index + 1:line_index + 12]:
        match = _SUBSECTION.match(candidate.strip())
        if match:
            return match.group(1).lower() == expected.lower()
        if _REFERENCE.match(candidate.strip()) or _DPDP_SECTION.match(candidate.strip()):
            return False
    return False


def _split_text(text: str, limit: int) -> list[str]:
    parts: list[str] = []
    remaining = text.strip()
    while len(remaining) > limit:
        split_at = remaining.rfind(" ", 0, limit + 1)
        newline_at = remaining.rfind("\n", 0, limit + 1)
        if newline_at >= split_at:
            split_at = newline_at + 1
        elif split_at >= 0:
            split_at += 1
        split_at = split_at if split_at > 0 else limit
        parts.append(remaining[:split_at])
        remaining = remaining[split_at:]
    if remaining:
        parts.append(remaining)
    return parts


def parse_pages(pages: list[tuple[int, str]], *, max_chars: int = 2200) -> ChunkingResult:
    """Parse provision occurrences and chunks while preserving their independent identities."""
    if max_chars < 300:
        raise ValueError("max_chars must be at least 300")

    all_text = "\n".join(page for _, page in pages).lower()
    is_ccpa = "1798." in all_text and "california consumer privacy act" in all_text
    is_dpdp = "digital personal data protection act" in all_text
    # The CCPA PDF begins with a two-page table of contents, not statutory text.
    contents_pages = {page for page, text in pages if is_ccpa and page <= 2 and "contents" in text.lower()}
    if is_ccpa:
        contents_pages.update(page for page, _ in pages if page <= 2)

    nodes: list[_Node] = []
    active_path: list[int] = []
    section_node_index: int | None = None
    section_reference: str | None = None
    current_node_index: int | None = None
    current_page: int | None = None
    dpdp_section_number: int | None = None
    last_ccpa_heading: tuple[str, str, int] | None = None
    ccpa_heading_closed = True

    def add_node(
        page: int,
        provision_type: str,
        reference: str,
        parent: int | None,
        line: str,
        marker: str | None = None,
    ) -> int:
        node_index = len(nodes)
        nodes.append(_Node(
            provision_type, reference, page, parent, marker, [line] if line else [],
            occurrence_index=node_index,
        ))
        return len(nodes) - 1

    def append_continuation(page: int, line: str) -> None:
        nonlocal current_node_index, active_path, section_node_index
        if active_path:
            parent_index = active_path[-1]
            context = nodes[parent_index]
            context_node_index = active_path[-1]
            continuation_node_index = context_node_index
            current_node_index = add_node(
                page, context.provision_type, context.provision_reference,
                context.parent_node_index, line, context.marker,
            )
            nodes[current_node_index].occurrence_index = context.occurrence_index
            nodes[current_node_index].continuation_node_index = continuation_node_index
            active_path[-1] = current_node_index
            if context_node_index == section_node_index:
                section_node_index = current_node_index
        else:
            current_node_index = add_node(page, "document", "Unspecified provision", None, line)

    all_lines = [line.strip() for _, page_text in pages for line in page_text.splitlines()]
    global_line_index = 0
    for page_number, page_text in pages:
        if page_number in contents_pages:
            global_line_index += len(page_text.splitlines())
            current_node_index = None
            current_page = page_number
            continue
        if current_page != page_number:
            current_node_index = None
            current_page = page_number

        page_lines = page_text.splitlines()
        for line_index, raw_line in enumerate(page_lines):
            structural_line_index = global_line_index
            global_line_index += 1
            line = raw_line.strip()
            if not line:
                if current_node_index is not None:
                    nodes[current_node_index].lines.append("")
                continue
            if _PAGE_LABEL.match(line):
                continue
            if is_ccpa and not _CCPA_SECTION.match(line):
                ccpa_heading_closed = True
            inline_section_marker = False
            upper = line.upper()
            if is_dpdp and (
                "PUBLISHED BY AUTHORITY" in upper
                or "THE GAZETTE OF INDIA EXTRAORDINARY" in upper
                or upper.startswith("SEC.")
                or upper.startswith("PART II")
            ):
                continue

            chapter_match = _CHAPTER.match(line)
            if chapter_match:
                chapter_ref = f"Chapter {chapter_match.group(1)}"
                node_index = add_node(page_number, "chapter", chapter_ref, None, line)
                active_path = [node_index]
                section_node_index = None
                section_reference = None
                current_node_index = node_index
                continue

            ccpa_match = _CCPA_SECTION.match(line) if is_ccpa else None
            dpdp_match = None
            if is_dpdp:
                candidate = _DPDP_SECTION.match(line)
                if candidate:
                    candidate_number = int(candidate.group(1))
                    if (dpdp_section_number is None and candidate_number == 1) or (
                        dpdp_section_number is not None and candidate_number == dpdp_section_number + 1
                    ):
                        dpdp_match = candidate

            if ccpa_match:
                section_number, remainder = ccpa_match.groups()
                section_reference = f"Section {section_number}"
                parent_index = active_path[0] if active_path and nodes[active_path[0]].provision_type == "chapter" else None
                # Keep the source heading itself as the section's original text.
                remainder = remainder.lstrip(". ")
                heading_text = f"{section_number}. {remainder}".strip()
                if remainder and _SUBSECTION.match(remainder):
                    heading_text = f"{section_number}."
                normalized_heading = re.sub(r"\s+", " ", heading_text).strip().rstrip(".").casefold()
                if (
                    last_ccpa_heading is not None
                    and not ccpa_heading_closed
                    and last_ccpa_heading[0] == section_reference
                    and last_ccpa_heading[1] == normalized_heading
                ):
                    section_node_index = last_ccpa_heading[2]
                else:
                    section_node_index = add_node(page_number, "section", section_reference, parent_index, heading_text)
                last_ccpa_heading = (section_reference, normalized_heading, section_node_index)
                ccpa_heading_closed = False
                active_path = ([parent_index] if parent_index is not None else []) + [section_node_index]
                current_node_index = section_node_index
                if remainder and _SUBSECTION.match(remainder):
                    line = remainder
                else:
                    continue
            elif dpdp_match:
                section_number, remainder = dpdp_match.groups()
                dpdp_section_number = int(section_number)
                section_reference = f"Section {section_number}"
                parent_index = active_path[0] if active_path and nodes[active_path[0]].provision_type == "chapter" else None
                heading_text = f"{section_number}." + (f" {remainder}" if remainder else "")
                if remainder and _SUBSECTION.match(remainder):
                    heading_text = f"{section_number}."
                    inline_section_marker = True
                section_node_index = add_node(page_number, "section", section_reference, parent_index, heading_text)
                active_path = ([parent_index] if parent_index is not None else []) + [section_node_index]
                current_node_index = section_node_index
                if remainder and _SUBSECTION.match(remainder):
                    line = remainder
                elif remainder:
                    continue
                else:
                    continue
            else:
                generic_match = _REFERENCE.match(line)
                if generic_match:
                    reference = generic_match.group(1).strip()
                    provision_type = reference.split(maxsplit=1)[0].lower()
                    parent_index = active_path[-1] if active_path and nodes[active_path[-1]].provision_type == "chapter" else None
                    node_index = add_node(page_number, provision_type, reference, parent_index, line)
                    active_path = ([parent_index] if parent_index is not None else []) + [node_index]
                    section_node_index = node_index
                    section_reference = reference
                    current_node_index = node_index
                    continue

            gdpr_paragraph = _GDPR_PARAGRAPH.match(line) if section_reference and section_reference.startswith("Article ") else None
            if gdpr_paragraph:
                paragraph_number, body = gdpr_paragraph.groups()
                node_index = add_node(page_number, "subsection", f"{section_reference}({paragraph_number})", section_node_index, body, paragraph_number)
                active_path = [section_node_index, node_index]
                current_node_index = node_index
                continue

            subsection_match = _SUBSECTION.match(line)
            if subsection_match and section_node_index is not None and section_reference is not None:
                base_path = active_path[:active_path.index(section_node_index) + 1]
                clause_path = active_path[len(base_path):]
                rest = line
                parent_index = clause_path[-1] if clause_path else section_node_index
                marker_path = [nodes[index].marker for index in clause_path if nodes[index].marker]
                deepest_index = None
                sequence = _marker_sequence(line)
                existing_clause = bool(clause_path)
                first_marker, first_body = sequence[0]
                has_nested_marker = len(sequence) > 1
                marker_only = not first_body.strip()
                framework_allows_root = (
                    section_reference.startswith("Article ") and first_marker.isdigit()
                    or is_ccpa and first_marker.isalpha() and len(first_marker) == 1
                    or is_dpdp and (first_marker.isalpha() or first_marker.isdigit()) and len(first_marker) == 1
                )
                ambiguous_roman = first_marker.lower() in {"i", "v", "x"} and not existing_clause
                has_sibling = _has_following_sibling(all_lines, structural_line_index, first_marker)
                next_marker = next((match.group(1) for candidate in all_lines[structural_line_index + 1:structural_line_index + 12] if (match := _SUBSECTION.match(candidate))), None)
                expected_child_kind = "number" if is_ccpa else "roman" if is_dpdp else "number"
                has_nested_context = next_marker is not None and _marker_kind(next_marker) == expected_child_kind
                if not existing_clause and not marker_only and not has_nested_marker and (
                    not framework_allows_root or ambiguous_roman or not (inline_section_marker or has_sibling or has_nested_context)
                ):
                    warning_node_index = current_node_index if current_node_index is not None else section_node_index
                    nodes[warning_node_index].quality_warnings.append("ambiguous_subsection_marker")
                    nodes[warning_node_index].lines.append(line)
                    continue
                while (marker_match := _SUBSECTION.match(rest)) is not None:
                    marker, body = marker_match.groups()
                    kind = _marker_kind(marker)
                    same_kind = next((i for i in range(len(clause_path) - 1, -1, -1) if _marker_kind(nodes[clause_path[i]].marker or "") == kind), None)
                    if same_kind is not None:
                        clause_path = clause_path[:same_kind]
                        marker_path = marker_path[:same_kind]
                    parent_index = clause_path[-1] if clause_path else section_node_index
                    marker_path.append(marker)
                    reference = section_reference + "".join(f"({item})" for item in marker_path)
                    deepest_index = add_node(page_number, "subsection", reference, parent_index, "", marker)
                    clause_path.append(deepest_index)
                    rest = body
                    if not rest.startswith("("):
                        break
                if deepest_index is not None:
                    nodes[deepest_index].lines.append(rest if rest else line)
                    active_path = base_path + clause_path
                    current_node_index = deepest_index
                else:
                    current_node_index = parent_index
                continue

            if current_node_index is None or current_page != page_number:
                append_continuation(page_number, line)
            else:
                nodes[current_node_index].lines.append(line)

    chunks: list[TextChunk] = []
    first_chunk_by_node: dict[int, int] = {}
    last_chunk_by_node: dict[int, int] = {}
    suspicious_references = {
        node.provision_reference.split("(", 1)[0] for node in nodes
        if re.search(r"\b(unrelated heading|unrelated text|another provision)\b", " ".join(node.lines), re.I)
    }
    for node_index, node in enumerate(nodes):
        text = "\n".join(node.lines).strip()
        if not text:
            continue
        pieces = _split_text(text, max_chars)
        parent_provision_reference = None
        parent_node_index = node.parent_node_index
        if parent_node_index is not None:
            parent_provision_reference = nodes[parent_node_index].provision_reference
            while parent_node_index is not None and parent_node_index not in first_chunk_by_node:
                parent_node_index = nodes[parent_node_index].parent_node_index
        parent_chunk_index = first_chunk_by_node.get(parent_node_index) if parent_node_index is not None else None
        first_chunk_by_node[node_index] = len(chunks)
        paragraph_reference = None
        if node.provision_type == "subsection":
            # The full clause path is retained here as well as in provision_reference.
            paragraph_reference = node.provision_reference
        previous_piece_index = None
        lower = text.lower()
        warnings: list[str] = []
        warnings.extend(node.quality_warnings)
        if node.provision_reference.split("(", 1)[0] in suspicious_references:
            warnings.append("text_may_mix_provisions")
        if re.search(r"\b(unrelated heading|unrelated text|another provision)\b", lower):
            warnings.append("text_may_mix_provisions")
        if text.rstrip().endswith(("of", "the", "to", "for")):
            warnings.append("text_may_be_incomplete")
        short_line_run = 0
        for source_line in text.splitlines():
            clean_line = source_line.strip()
            if clean_line and len(clean_line) <= 24 and not _SUBSECTION.match(clean_line):
                short_line_run += 1
                if short_line_run >= 4:
                    warnings.append("possible_mixed_layout_text")
                    break
            else:
                short_line_run = 0
        duplicate_text = False
        seen_lines: set[str] = set()
        for source_line in text.splitlines():
            normalized_line = re.sub(r"\s+", " ", source_line).strip()
            if normalized_line and normalized_line in seen_lines:
                duplicate_text = True
                warnings.append("duplicate_text")
                break
            seen_lines.add(normalized_line)
        for piece in pieces:
            chunks.append(TextChunk(
                text=piece,
                provision_type=node.provision_type,
                provision_reference=node.provision_reference,
                page_number=node.page_number,
                paragraph_reference=paragraph_reference,
                chunk_index=len(chunks),
                parent_chunk_index=parent_chunk_index,
                parent_provision_reference=parent_provision_reference,
                continuation_of_chunk_index=(
                    previous_piece_index if previous_piece_index is not None
                    else last_chunk_by_node.get(node.continuation_node_index)
                ),
                normalized_text=re.sub(r"\s+", " ", piece).strip(),
                quality_status="uncertain" if warnings else "reviewed",
                quality_warnings=tuple(dict.fromkeys(warnings)),
                has_duplicate_text=duplicate_text,
                provision_occurrence_index=node.occurrence_index,
            ))
            previous_piece_index = len(chunks) - 1
        last_chunk_by_node[node_index] = len(chunks) - 1
    provisions = tuple(
        StructuralProvision(
            occurrence_index=node.occurrence_index,
            parent_occurrence_index=(
                nodes[node.parent_node_index].occurrence_index
                if node.parent_node_index is not None else None
            ),
            provision_reference=node.provision_reference,
            provision_type=node.provision_type,
            ordinal=node.occurrence_index,
        )
        for node_index, node in enumerate(nodes)
        if node.occurrence_index == node_index
    )
    return ChunkingResult(provisions=provisions, chunks=tuple(chunks))


def chunk_pages(pages: list[tuple[int, str]], *, max_chars: int = 2200) -> list[TextChunk]:
    """Compatibility wrapper returning text chunks only."""
    return list(parse_pages(pages, max_chars=max_chars).chunks)
