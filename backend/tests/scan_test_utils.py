from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4


def scan_dependencies():
    db = Mock()

    def refresh(scan):
        scan.id = uuid4()
        scan.created_at = datetime.now(timezone.utc)

    db.refresh.side_effect = refresh
    return db, SimpleNamespace(id=uuid4())
