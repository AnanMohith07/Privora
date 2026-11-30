import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import HTTPException

from app.api.auth import change_password
from app.api.scans import _history_item, delete_scan, get_scan, list_scans
from app.models.scan import Scan
from app.schemas.auth import PasswordChangeRequest


class ScanHistoryApiTests(unittest.TestCase):
    def setUp(self):
        self.user = SimpleNamespace(id=uuid4())
        self.db = Mock()

    def test_list_scans_filters_by_current_user(self):
        query = self.db.query.return_value
        query.options.return_value.filter.return_value.order_by.return_value.all.return_value = []
        self.assertEqual(list_scans(self.db, self.user), [])
        expression = query.options.return_value.filter.call_args.args[0]
        self.assertIn("user_id", str(expression))
        self.assertIn(self.user.id, expression.compile().params.values())

    def test_scan_detail_hides_records_not_owned_by_current_user(self):
        query = self.db.query.return_value
        query.options.return_value.filter.return_value.first.return_value = None
        with self.assertRaises(HTTPException) as raised:
            get_scan(str(uuid4()), self.db, self.user)
        self.assertEqual(raised.exception.status_code, 404)
        filters = query.options.return_value.filter.call_args.args
        self.assertIn("user_id", str(filters[1]))
        self.assertIn(self.user.id, filters[1].compile().params.values())

    def test_delete_hides_records_not_owned_by_current_user(self):
        self.db.query.return_value.filter.return_value.first.return_value = None
        with self.assertRaises(HTTPException) as raised:
            delete_scan(str(uuid4()), self.db, self.user)
        self.assertEqual(raised.exception.status_code, 404)
        self.db.delete.assert_not_called()
        self.db.commit.assert_not_called()

    def test_missing_assessment_reports_na_score_and_risk(self):
        scan = SimpleNamespace(
            id=uuid4(), website_url="https://example.com", status="failed",
            compliance_score=None, created_at=datetime.now(timezone.utc),
            completed_at=None, result=None,
        )
        item = _history_item(scan)
        self.assertIsNone(item.compliance_score)
        self.assertEqual(item.risk_level, "N/A")


class PasswordChangeTests(unittest.TestCase):
    def test_password_change_rejects_wrong_current_password(self):
        user = SimpleNamespace(password_hash="existing-hash")
        db = Mock()
        with patch("app.api.auth.verify_password", return_value=False):
            with self.assertRaises(HTTPException) as raised:
                change_password(PasswordChangeRequest(current_password="wrong", new_password="long-new-password"), db, user)
        self.assertEqual(raised.exception.status_code, 400)
        db.commit.assert_not_called()

    def test_password_change_hashes_new_password_after_verification(self):
        user = SimpleNamespace(password_hash="existing-hash")
        db = Mock()
        with patch("app.api.auth.verify_password", return_value=True), patch("app.api.auth.hash_password", return_value="new-hash"):
            result = change_password(PasswordChangeRequest(current_password="correct", new_password="long-new-password"), db, user)
        self.assertEqual(user.password_hash, "new-hash")
        self.assertEqual(result["message"], "Password updated successfully")
        db.commit.assert_called_once()


if __name__ == "__main__":
    unittest.main()
