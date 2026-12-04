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


@dataclass
class _Node:
    provision_type: str
    provision_reference: str
    page_number: int
    parent_node_index: int | None
    marker: str | None = None
    lines: list[str] = field(default_factory=list)


_REFERENCE = re.compile(
    r"(?i)^\s*((?:article|section|rule|chapter|part|schedule|recital)\s+"
    r"[\w()./-]+(?:\s*[-–—:]\s*[^\n]{0,120})?)\s*$"
)
_CCPA_SECTION = re.compile(r"^\s*(1798\.\d{3}(?:\.\d+)*)\.\s*(.*)$")
_DPDP_SECTION = re.compile(r"^\s*(\d{1,2})\.\s*(.*)$")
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


def _split_text(text: str, limit: int) -> list[str]:
    parts: list[str] = []
    remaining = re.sub(r"\s+", " ", text).strip()
    while len(remaining) > limit:
        split_at = remaining.rfind(" ", 0, limit + 1)
        split_at = split_at if split_at > 0 else limit
        parts.append(remaining[:split_at].strip())
        remaining = remaining[split_at:].strip()
    if remaining:
        parts.append(remaining)
    return parts


def chunk_pages(pages: list[tuple[int, str]], *, max_chars: int = 2200) -> list[TextChunk]:
    """Split legislation into page-aware section/subsection chunks with parent links."""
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

    def add_node(
        page: int,
        provision_type: str,
        reference: str,
        parent: int | None,
        line: str,
        marker: str | None = None,
    ) -> int:
        nodes.append(_Node(provision_type, reference, page, parent, marker, [line] if line else []))
        return len(nodes) - 1

    def append_continuation(page: int, line: str) -> None:
        nonlocal current_node_index
        if active_path:
            parent_index = active_path[-1]
            context = nodes[parent_index]
            current_node_index = add_node(
                page, context.provision_type, context.provision_reference,
                parent_index, line, context.marker,
            )
        else:
            current_node_index = add_node(page, "document", "Unspecified provision", None, line)

    for page_number, page_text in pages:
        if page_number in contents_pages:
            current_node_index = None
            current_page = page_number
            continue
        if current_page != page_number:
            current_node_index = None
            current_page = page_number

        for raw_line in page_text.splitlines():
            line = raw_line.strip()
            if not line or _PAGE_LABEL.match(line):
                continue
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
                heading_text = f"{section_number}. {remainder}".strip()
                if remainder and _SUBSECTION.match(remainder):
                    heading_text = f"{section_number}."
                section_node_index = add_node(page_number, "section", section_reference, parent_index, heading_text)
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
                heading_text = f"{section_number}."
                section_node_index = add_node(page_number, "section", section_reference, parent_index, heading_text)
                active_path = ([parent_index] if parent_index is not None else []) + [section_node_index]
                current_node_index = section_node_index
                if remainder and _SUBSECTION.match(remainder):
                    line = remainder
                elif remainder:
                    nodes[section_node_index].lines.append(remainder)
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

            subsection_match = _SUBSECTION.match(line)
            if subsection_match and section_node_index is not None and section_reference is not None:
                marker, _body = subsection_match.groups()
                base_path = active_path[:active_path.index(section_node_index) + 1]
                clause_path = active_path[len(base_path):]
                kind = _marker_kind(marker)
                same_kind = [i for i, node_index in enumerate(clause_path) if _marker_kind(nodes[node_index].marker or "") == kind]
                if same_kind:
                    clause_path = clause_path[:same_kind[-1]]
                parent_index = clause_path[-1] if clause_path else section_node_index
                marker_path = [nodes[index].marker for index in clause_path if nodes[index].marker]
                marker_path.append(marker)
                reference = section_reference + "".join(f"({item})" for item in marker_path)
                node_index = add_node(page_number, "subsection", reference, parent_index, line, marker)
                active_path = base_path + clause_path + [node_index]
                current_node_index = node_index
                continue

            if current_node_index is None or current_page != page_number:
                append_continuation(page_number, line)
            else:
                nodes[current_node_index].lines.append(line)

    chunks: list[TextChunk] = []
    first_chunk_by_node: dict[int, int] = {}
    for node_index, node in enumerate(nodes):
        text = "\n".join(node.lines).strip()
        if not text:
            continue
        pieces = _split_text(text, max_chars)
        parent_chunk_index = first_chunk_by_node.get(node.parent_node_index) if node.parent_node_index is not None else None
        first_chunk_by_node[node_index] = len(chunks)
        paragraph_reference = None
        if node.provision_type == "subsection":
            # The full clause path is retained here as well as in provision_reference.
            paragraph_reference = node.provision_reference
        for piece in pieces:
            chunks.append(TextChunk(
                text=piece,
                provision_type=node.provision_type,
                provision_reference=node.provision_reference,
                page_number=node.page_number,
                paragraph_reference=paragraph_reference,
                chunk_index=len(chunks),
                parent_chunk_index=parent_chunk_index,
            ))

    return chunks
