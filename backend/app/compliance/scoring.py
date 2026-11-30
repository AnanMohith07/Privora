"""Transparent, non-authoritative scoring of evidence assessment indicators."""

from datetime import datetime
import math
from typing import Literal, Mapping

from app.compliance.catalog import CATALOG_VERSION, RegulatoryRule, get_rule

RiskLevel = Literal["Low", "Medium", "High", "Critical", "Insufficient data"]
EvidenceConfidence = Literal["low", "medium", "high"]

_FRAMEWORKS = {
    "GDPR": "GDPR",
    "CCPA/CPRA": "CCPA/CPRA",
    "DPDP Act 2023": "DPDP",
}
_CONFIDENCE_FACTORS = {"low": 0.4, "medium": 0.7, "high": 1.0}
_COVERAGE_FLOOR = 0.25


class ComplianceScoringEngine:
    """Score supported wording indicators and potential gaps by rule weight.

    The catalog has rule categories, but no legally reviewed importance or
    severity values. Default weights are therefore neutral (1.0). Optional
    maps allow later, reviewed configuration without changing the formula.
    """

    def __init__(
        self,
        *,
        importance_weights: Mapping[str, float] | None = None,
        severity_weights: Mapping[str, float] | None = None,
    ) -> None:
        self.importance_weights = self._validate_weights(importance_weights or {}, "importance")
        self.severity_weights = self._validate_weights(severity_weights or {}, "severity")

    @staticmethod
    def _validate_weights(weights: Mapping[str, float], label: str) -> dict[str, float]:
        if not isinstance(weights, Mapping):
            raise ValueError(f"{label} weights must be a mapping")
        normalized: dict[str, float] = {}
        for key, value in weights.items():
            if not isinstance(key, str) or not key.strip():
                raise ValueError(f"{label} weight keys must be non-empty strings")
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise ValueError(f"{label} weights must be numeric")
            number = float(value)
            if not math.isfinite(number) or number <= 0:
                raise ValueError(f"{label} weights must be finite positive numbers")
            normalized[key] = number
        return normalized

    def evaluate(self, evidence_assessment: Mapping[str, object]) -> dict[str, object]:
        """Return separate framework indicators and an overall weighted result."""
        if not isinstance(evidence_assessment, Mapping):
            raise ValueError("Evidence assessment must be a mapping")
        if evidence_assessment.get("catalog_version") != CATALOG_VERSION:
            raise ValueError("Evidence assessment catalog version does not match the current catalog")
        evaluated_at = evidence_assessment.get("evaluated_at")
        if not isinstance(evaluated_at, str):
            raise ValueError("Evidence assessment needs an evaluation timestamp")
        try:
            assessment_date = datetime.fromisoformat(evaluated_at).date()
        except ValueError as error:
            raise ValueError("Evidence assessment timestamp is invalid") from error
        raw_results = evidence_assessment.get("results")
        if not isinstance(raw_results, list):
            raise ValueError("Evidence assessment results must be a list")

        by_framework: dict[str, list[dict[str, object]]] = {name: [] for name in _FRAMEWORKS}
        seen: set[str] = set()
        for item in raw_results:
            if not isinstance(item, Mapping):
                raise ValueError("Each evidence assessment result must be an object")
            rule_id = item.get("rule_id")
            if not isinstance(rule_id, str) or not rule_id:
                raise ValueError("Each evidence result needs a rule ID")
            if rule_id in seen:
                raise ValueError(f"Duplicate evidence result for rule {rule_id}")
            seen.add(rule_id)
            rule = get_rule(rule_id, as_of=assessment_date)
            if rule is None:
                # Historical or unknown rules cannot receive a current score.
                continue
            if item.get("framework") != rule.framework:
                raise ValueError(f"Framework mismatch for rule {rule_id}")
            if item.get("catalog_version") != CATALOG_VERSION:
                raise ValueError(f"Catalog version mismatch for rule {rule_id}")
            if item.get("evaluated_at") != evaluated_at:
                raise ValueError(f"Evaluation timestamp mismatch for rule {rule_id}")
            status = item.get("status")
            if status not in {"supported", "potential_gap", "insufficient_evidence", "not_evaluated"}:
                raise ValueError(f"Unsupported evidence status for rule {rule_id}")
            applicability = item.get("applicability_status")
            if applicability not in {"applicable", "not_applicable", "unknown"}:
                raise ValueError(f"Unsupported applicability status for rule {rule_id}")
            confidence = item.get("confidence")
            if confidence not in _CONFIDENCE_FACTORS:
                raise ValueError(f"Unsupported evidence confidence for rule {rule_id}")
            by_framework[rule.framework].append({
                "rule": rule,
                "status": status,
                "applicability": applicability,
                "confidence": confidence,
            })

        framework_results = {
            label: self._score_framework(framework, by_framework[framework])
            for framework, label in _FRAMEWORKS.items()
        }
        all_items = [item for items in by_framework.values() for item in items]
        overall = self._score_framework("Overall", all_items)
        return {
            "catalog_version": CATALOG_VERSION,
            "evaluated_at": evaluated_at,
            "method": "Confidence-weighted support indicator across applicable requirements with supported or potential-gap evidence; not a legal compliance percentage.",
            "frameworks": framework_results,
            "overall": overall,
            "limitations": [
                "The scanner and policy text cannot establish legal compliance or operational practice.",
                "Catalog rules do not yet have legally reviewed importance or severity weights; neutral weights of 1.0 are used unless configured.",
                "Potential gaps are review indicators, not findings of legal non-compliance.",
                "Insufficient and unevaluated evidence is excluded from the score and lowers assessment coverage.",
            ],
        }

    def _weight(self, rule: RegulatoryRule) -> float:
        importance = self.importance_weights.get(rule.rule_id, 1.0)
        # The current catalog has categories but no verified severity field.
        # Use explicitly configured category weights only; otherwise remain neutral.
        severity = self.severity_weights.get(rule.category, 1.0)
        return importance * severity

    def _score_framework(
        self, framework: str, entries: list[dict[str, object]]
    ) -> dict[str, object]:
        applicable = [item for item in entries if item["applicability"] == "applicable"]
        evaluated = [
            item for item in applicable
            if item["status"] in {"supported", "potential_gap"}
        ]
        potential = [item for item in evaluated if item["status"] == "potential_gap"]
        not_evaluated = [item for item in entries if item not in evaluated]
        applicable_count = len(applicable)
        evaluated_count = len(evaluated)
        coverage = round(100.0 * evaluated_count / applicable_count, 1) if applicable_count else None

        weights = {id(item): self._weight(item["rule"]) for item in evaluated}
        confidence_total = sum(
            _CONFIDENCE_FACTORS[item["confidence"]] for item in evaluated
        )
        average_confidence = (
            confidence_total / evaluated_count if evaluated_count else None
        )
        confidence = (
            round(100.0 * average_confidence * (coverage / 100.0), 1)
            if average_confidence is not None and coverage is not None else None
        )
        confidence_level = self._confidence_level(confidence)

        total_weight = sum(weights.values())
        confidence_weight = sum(
            weights[id(item)] * _CONFIDENCE_FACTORS[item["confidence"]]
            for item in evaluated
        )
        supported_weight = sum(
            weights[id(item)] * _CONFIDENCE_FACTORS[item["confidence"]]
            for item in evaluated if item["status"] == "supported"
        )
        score = (
            round(100.0 * supported_weight / confidence_weight, 1)
            if confidence_weight else None
        )
        gap_risk_weight = sum(
            weights[id(item)] * _CONFIDENCE_FACTORS[item["confidence"]]
            for item in potential
        )
        risk_ratio = gap_risk_weight / confidence_weight if confidence_weight else None
        risk_level = self._risk_level(risk_ratio, coverage)

        explanation = (
            "Score = confidence- and weight-adjusted supported requirements divided by all evaluated requirements, multiplied by 100. "
            "Potential gaps contribute to the denominator but not supported weight. "
            "Coverage = evaluated applicable requirements divided by applicable requirements. "
            "Confidence combines mean evidence confidence with coverage. Risk bands use the confidence-weighted potential-gap share. "
            "Neutral rule weights are used where no reviewed weights exist."
        )
        return {
            "framework": framework,
            "compliance_score": score,
            "risk_level": risk_level,
            "applicable_requirements": applicable_count,
            "evaluated_requirements": evaluated_count,
            "potential_gaps": len(potential),
            "not_evaluated_requirements": len(not_evaluated),
            "assessment_coverage": coverage,
            "confidence": confidence,
            "confidence_level": confidence_level,
            "evaluated_rule_ids": [item["rule"].rule_id for item in evaluated],
            "potential_gap_rule_ids": [item["rule"].rule_id for item in potential],
            "not_evaluated_rule_ids": [item["rule"].rule_id for item in not_evaluated],
            "scoring_explanation": explanation,
            "weighted_potential_gap_share": round(risk_ratio * 100.0, 1) if risk_ratio is not None else None,
        }

    @staticmethod
    def _risk_level(risk_ratio: float | None, coverage: float | None) -> RiskLevel:
        if risk_ratio is None or coverage is None or coverage <= _COVERAGE_FLOOR * 100:
            return "Insufficient data"
        if risk_ratio == 0:
            return "Low"
        if risk_ratio < 0.25:
            return "Low"
        if risk_ratio < 0.5:
            return "Medium"
        if risk_ratio < 0.75:
            return "High"
        return "Critical"

    @staticmethod
    def _confidence_level(confidence: float | None) -> str:
        if confidence is None:
            return "Insufficient data"
        if confidence >= 75:
            return "High"
        if confidence >= 50:
            return "Medium"
        return "Low"


def score_compliance(evidence_assessment: Mapping[str, object]) -> dict[str, object]:
    """Convenience wrapper for the default neutral-weight scoring engine."""
    return ComplianceScoringEngine().evaluate(evidence_assessment)
