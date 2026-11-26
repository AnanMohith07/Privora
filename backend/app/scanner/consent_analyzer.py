"""Explainable detection of visible website cookie/privacy consent controls."""

import re
from typing import Literal, TypedDict

DetectionStatus = Literal["detected", "not_detected", "uncertain", "unavailable"]
ControlKind = Literal["accept", "reject", "preferences", "settings_link"]


class ConsentControl(TypedDict):
    kind: ControlKind
    label: str
    role: str | None
    href: str | None
    evidence: list[str]


def _text(value: object) -> str:
    if not isinstance(value, str):
        return ""
    return re.sub(r"\s+", " ", value).strip()


def _has_word(text: str, words: tuple[str, ...]) -> bool:
    lowered = text.casefold()
    return any(re.search(rf"\b{re.escape(word)}\b", lowered) for word in words)


def _record_strings(record: dict[str, object], key: str) -> list[str]:
    value = record.get(key)
    if isinstance(value, str):
        return [_text(value)] if _text(value) else []
    if isinstance(value, list):
        return [_text(item) for item in value if _text(item)]
    return []


def _strong_consent_evidence(text: str, identifiers: str) -> bool:
    combined = f"{text} {identifiers}".casefold()
    if _has_word(identifiers, ("cookie", "cookies", "consent", "cmp")):
        return True
    if _has_word(text, ("cookie", "cookies")) and _has_word(
        text, ("accept", "reject", "decline", "preferences", "settings", "essential", "necessary")
    ):
        return True
    return any(phrase in combined for phrase in (
        "cookie consent", "cookie preferences", "cookie settings",
        "manage cookies", "manage consent", "consent preferences",
        "privacy choices", "your privacy choices", "we use cookies",
        "this site uses cookies", "uses cookies to", "cookie notice",
        "cookie banner",
    ))


def _weak_privacy_evidence(text: str, identifiers: str) -> bool:
    return _has_word(f"{text} {identifiers}".casefold(), ("privacy", "tracking", "personalization"))


def _kind_for_control(
    label: str, role: str, href: str, consent_context: bool
) -> tuple[ControlKind | None, str | None]:
    normalized = _text(label).casefold()
    if not normalized:
        return None, None

    explicit_context = consent_context or _has_word(
        normalized, ("cookie", "cookies", "consent")
    )
    if re.search(r"\b(accept|allow|agree)\b", normalized) and explicit_context:
        return "accept", "The visible label contains an accept/allow action in consent-specific context."
    if re.search(r"\b(reject|decline|refuse)\b", normalized) and explicit_context:
        return "reject", "The visible label contains a reject/decline action in consent-specific context."

    preferences_action = re.search(
        r"\b(manage|customi[sz]e|change|update|preferences|settings|choices)\b",
        normalized,
    )
    settings_context = explicit_context or _has_word(normalized, ("privacy",))
    if preferences_action and settings_context:
        if role == "link" and href and _has_word(normalized, ("settings", "preferences", "choices")):
            return "settings_link", "A visible link label identifies cookie/privacy settings or choices."
        return "preferences", "The visible label offers consent or privacy preference controls."

    if (
        role == "link" and href
        and re.search(r"\b(cookie|cookies|privacy)\b", normalized)
        and re.search(r"\b(settings|preferences|choices|manage)\b", normalized)
    ):
        return "settings_link", "A visible link label identifies cookie/privacy settings or choices."
    return None, None


def analyze_consent(observations: object) -> dict[str, object]:
    """Analyze a browser-collected DOM snapshot; never infer user choice."""
    unavailable = {
        "interface_detected": "unavailable",
        "interface_type": None,
        "accept_option": None,
        "reject_option": None,
        "preferences_option": None,
        "settings_link": None,
        "detected_controls": [],
        "evidence": ["Consent DOM observations were missing or malformed."],
        "limitations": [
            "No conclusion can be drawn from an unavailable DOM snapshot.",
            "This analysis does not determine consent state or legal compliance.",
        ],
    }
    if not isinstance(observations, dict):
        return unavailable

    dialogs = observations.get("dialogs")
    controls = observations.get("controls")
    if observations.get("collection_status") != "complete" or not isinstance(dialogs, list) or not isinstance(controls, list):
        return unavailable

    visible_dialogs = [item for item in dialogs if isinstance(item, dict) and item.get("visible") is True]
    visible_controls = [
        item for item in controls
        if isinstance(item, dict) and item.get("visible") is True and _text(item.get("label"))
    ]

    dialog_evidence: list[tuple[dict[str, object], str, str, bool, bool]] = []
    for dialog in visible_dialogs:
        text = _text(dialog.get("text"))
        identifiers = " ".join(
            _record_strings(dialog, key)[0]
            for key in ("id", "class_name", "accessible_name", "title", "data_testid", "data_cy", "role")
            if _record_strings(dialog, key)
        )
        strong = _strong_consent_evidence(text, identifiers)
        dialog_evidence.append((dialog, text, identifiers, strong, _weak_privacy_evidence(text, identifiers)))

    strong_container_ids = {
        item.get("container_id") for item, _, _, strong, _ in dialog_evidence
        if strong and item.get("container_id") is not None
    }
    detected_controls: list[ConsentControl] = []
    option_values: dict[str, bool] = {
        "accept": False, "reject": False, "preferences": False, "settings_link": False
    }
    explicit_consent_control = False
    weak_control_context = False

    for control in visible_controls:
        label = _text(control.get("label"))
        role = _text(control.get("role")).casefold()
        href = _text(control.get("href"))
        context_text = _text(control.get("context_text"))
        context_identifiers = " ".join(_record_strings(control, "context_identifiers"))
        consent_context = (
            control.get("container_id") in strong_container_ids
            or _strong_consent_evidence(context_text, context_identifiers)
        )
        kind, reason = _kind_for_control(label, role, href, consent_context)
        if kind is None or reason is None:
            weak_control_context = weak_control_context or _weak_privacy_evidence(context_text, context_identifiers)
            continue
        label_explicit = _has_word(label, ("cookie", "cookies", "consent"))
        if not consent_context and not label_explicit and kind != "settings_link":
            continue
        explicit_consent_control = (
            explicit_consent_control or label_explicit or kind == "settings_link"
        )
        option_values[kind] = True
        item_evidence = [reason]
        if consent_context:
            item_evidence.append("Observed in a consent-related container or context.")
        detected_controls.append({
            "kind": kind,
            "label": label,
            "role": role or None,
            "href": href or None,
            "evidence": item_evidence,
        })

    strong_dialogs = [item for item in dialog_evidence if item[3]]
    weak_dialogs = [item for item in dialog_evidence if item[4]]
    if strong_dialogs or explicit_consent_control:
        status: DetectionStatus = "detected"
    elif weak_dialogs or weak_control_context:
        status = "uncertain"
    else:
        status = "not_detected"

    supporting = strong_dialogs or (weak_dialogs if status == "uncertain" else [])
    interface_type = None
    if supporting:
        role = _text(supporting[0][0].get("role")).casefold()
        identifiers = supporting[0][2].casefold()
        if role in ("dialog", "alertdialog") or "dialog" in identifiers:
            interface_type = "dialog"
        elif role == "banner" or "banner" in identifiers:
            interface_type = "banner"
        else:
            interface_type = "other"

    if status == "uncertain":
        options: dict[str, bool | None] = {
            "accept_option": None, "reject_option": None,
            "preferences_option": None, "settings_link": None,
        }
        evidence = ["Privacy-related content was visible, but consent-specific evidence was insufficient."]
    else:
        options = {
            "accept_option": option_values["accept"],
            "reject_option": option_values["reject"],
            "preferences_option": option_values["preferences"],
            "settings_link": option_values["settings_link"],
        }
        evidence = [
            "Visible consent-specific evidence was observed." if status == "detected"
            else "No visible consent-specific interface or control was observed."
        ]
    evidence.extend(f"Detected {item['kind']} control: {item['label']}." for item in detected_controls)

    return {
        "interface_detected": status,
        "interface_type": interface_type,
        **options,
        "detected_controls": detected_controls,
        "evidence": evidence,
        "limitations": [
            "Only visible DOM content at the scan snapshot was assessed; interfaces may appear later or in other frames.",
            "The browser collector samples a bounded set of visible containers and labeled controls.",
            "No controls were clicked and no consent preference or user choice was inferred.",
            "Detected controls do not establish cookie blocking before consent or legal compliance.",
        ],
    }
