"""Official source registry used by the versioned regulatory rule catalog.

Source records are descriptive metadata, not legal validation. Keep additions
append-only when a source is superseded so old assessments remain interpretable.
"""

from dataclasses import dataclass
from datetime import date
from enum import StrEnum
from urllib.parse import urlparse


class SourceKind(StrEnum):
    STATUTE = "statute"
    REGULATION = "regulation"
    AMENDMENT = "amendment"
    COMMENCEMENT_NOTIFICATION = "commencement_notification"


@dataclass(frozen=True)
class RegulatorySource:
    source_id: str
    framework: str
    regulation_name: str
    jurisdiction: str
    kind: SourceKind
    title: str
    url: str
    version: str
    publication_date: date | None
    effective_date: date | None
    supersedes_source_id: str | None = None

    def __post_init__(self) -> None:
        required = (
            self.source_id, self.framework, self.regulation_name,
            self.jurisdiction, self.title, self.version,
        )
        if any(not value.strip() for value in required):
            raise ValueError("Source identifiers and descriptive metadata are required")
        parsed = urlparse(self.url)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError("Official source URL must be an absolute HTTPS URL")


OFFICIAL_SOURCES: tuple[RegulatorySource, ...] = (
    RegulatorySource(
        source_id="eu-gdpr-2016-679-original",
        framework="GDPR",
        regulation_name="Regulation (EU) 2016/679",
        jurisdiction="European Union",
        kind=SourceKind.STATUTE,
        title="Regulation (EU) 2016/679 (General Data Protection Regulation)",
        url="https://eur-lex.europa.eu/eli/reg/2016/679/oj",
        version="Original Official Journal text, 27 April 2016",
        publication_date=date(2016, 4, 27),
        effective_date=date(2018, 5, 25),
    ),
    RegulatorySource(
        source_id="us-ca-ccpa-civil-code-current",
        framework="CCPA/CPRA",
        regulation_name="California Consumer Privacy Act, as amended by CPRA",
        jurisdiction="California, United States",
        kind=SourceKind.STATUTE,
        title="California Civil Code, Division 3, Part 4, Title 1.81.5",
        url="https://leginfo.legislature.ca.gov/faces/codes_displayText.xhtml?division=3.&chapter=20.&part=4.&lawCode=CIV",
        version="Official code text; CPRA amendments operative 1 January 2023",
        publication_date=date(2018, 6, 28),
        effective_date=date(2023, 1, 1),
    ),
    RegulatorySource(
        source_id="us-ca-cpra-proposition-24",
        framework="CCPA/CPRA",
        regulation_name="California Privacy Rights Act of 2020",
        jurisdiction="California, United States",
        kind=SourceKind.AMENDMENT,
        title="California Proposition 24, California Privacy Rights Act of 2020",
        url="https://vig.cdn.sos.ca.gov/2020/general/pdf/topl.pdf",
        version="Voter-approved 2020 initiative; amendments operative 1 January 2023",
        publication_date=date(2020, 11, 3),
        effective_date=date(2023, 1, 1),
    ),
    RegulatorySource(
        source_id="us-ca-ccpa-cppa-regulations",
        framework="CCPA/CPRA",
        regulation_name="CCPA/CPRA implementing regulations",
        jurisdiction="California, United States",
        kind=SourceKind.REGULATION,
        title="California Privacy Protection Agency regulations",
        url="https://cppa.ca.gov/regulations/",
        version="Official regulations index; verify the applicable adopted text by date",
        publication_date=None,
        effective_date=None,
    ),
    RegulatorySource(
        source_id="in-dpdp-act-2023",
        framework="DPDP Act 2023",
        regulation_name="Digital Personal Data Protection Act, 2023",
        jurisdiction="India",
        kind=SourceKind.STATUTE,
        title="Digital Personal Data Protection Act, 2023",
        url="https://www.meity.gov.in/data-protection-framework",
        version="Act as enacted; phased commencement tracked separately",
        publication_date=date(2023, 8, 11),
        effective_date=None,
    ),
    RegulatorySource(
        source_id="in-dpdp-rules-2025",
        framework="DPDP Act 2023",
        regulation_name="Digital Personal Data Protection Rules, 2025",
        jurisdiction="India",
        kind=SourceKind.REGULATION,
        title="Digital Personal Data Protection Rules, 2025",
        url="https://www.meity.gov.in/data-protection-framework",
        version="Rules notified 13 November 2025; rule-wise commencement is phased",
        publication_date=date(2025, 11, 13),
        effective_date=None,
    ),
    RegulatorySource(
        source_id="in-dpdp-act-commencement-2025",
        framework="DPDP Act 2023",
        regulation_name="Digital Personal Data Protection Act, 2023 commencement notification",
        jurisdiction="India",
        kind=SourceKind.COMMENCEMENT_NOTIFICATION,
        title="G.S.R. 843(E), notification dated 13 November 2025",
        url="https://www.meity.gov.in/data-protection-framework",
        version="Provision-wise commencement schedule",
        publication_date=date(2025, 11, 13),
        effective_date=date(2025, 11, 13),
    ),
    RegulatorySource(
        source_id="in-dpdp-rules-commencement-2025",
        framework="DPDP Act 2023",
        regulation_name="Digital Personal Data Protection Rules, 2025 commencement notification",
        jurisdiction="India",
        kind=SourceKind.COMMENCEMENT_NOTIFICATION,
        title="G.S.R. 844(E), notification dated 13 November 2025",
        url="https://www.meity.gov.in/data-protection-framework",
        version="Rule-wise commencement schedule",
        publication_date=date(2025, 11, 13),
        effective_date=date(2025, 11, 13),
    ),
)


def source_by_id(source_id: str) -> RegulatorySource:
    for source in OFFICIAL_SOURCES:
        if source.source_id == source_id:
            return source
    raise KeyError(f"Unknown regulatory source: {source_id}")
