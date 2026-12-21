"""Small synthetic legal-text fixtures for the regulatory chunker tests."""


def gdpr_article_pages():
    return [
        (32, "Article 3\nThe territorial scope begins here."),
        (33, "The scope continues on the next page."),
    ]


def gdpr_long_article():
    body = " ".join(f"term{index:03d}" for index in range(90))
    return [(43, f"Article 17\n{body}")]


def ccpa_sections():
    return [(
        3,
        "California Consumer Privacy Act\n"
        "1798.120. Consumers\n"
        "1798.120.. Consumers\n"
        "(a) (1) A consumer may direct a business to stop selling information.\n"
        "(a)(2) A business shall honor that direction.\n"
        "(b) A business shall provide notice.\n"
        "(c) A business shall not discriminate.\n"
        "(d) A business shall disclose the right.",
    )]


def ccpa_heading_only_sections():
    return [(3, "California Consumer Privacy Act\n1798.121.\n1798.122. Notice and disclosure.")]


def dpdp_nested_sections():
    return [(
        1,
        "Digital Personal Data Protection Act\n"
        "1. Preliminary provision.\n"
        "2. Definitions.\n"
        "3. Personal data may be processed for a lawful purpose.\n"
        "(a) The purpose must be lawful.\n"
        "(i) First condition.\n"
        "(ii) Second condition.\n"
        "(A) First nested condition.\n"
        "(B) Second nested condition.\n"
        "4.\n"
        "5. This section contains its complete substantive text.",
    )]


def dpdp_section_33_mixed_text():
    lines = ["Digital Personal Data Protection Act"]
    lines.extend(f"{number}. Synthetic section {number}." for number in range(1, 33))
    lines.extend([
        "33. Penalty for breach of provisions.",
        "(1) The Board may impose a penalty for a breach. Unrelated heading: Section 12.\n"
        "This continuation starts in the middle of a sentence and is not independently complete.",
    ])
    return [(1, "\n".join(lines)), (2, "Continuation text begins after a page boundary.")]
