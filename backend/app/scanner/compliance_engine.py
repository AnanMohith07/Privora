"""Compatibility imports for the compliance engine."""
from app.compliance.engine import calculate_scores, evaluate_compliance, generate_recommendations
from app.compliance.rules import COMPLIANCE_RULES, ComplianceRule, knowledge_base

__all__ = ["COMPLIANCE_RULES", "ComplianceRule", "calculate_scores", "evaluate_compliance", "generate_recommendations", "knowledge_base"]
