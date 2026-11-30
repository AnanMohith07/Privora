import traceback
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from playwright.async_api import Error as PlaywrightError
from playwright.async_api import TimeoutError as PlaywrightTimeoutError
from sqlalchemy.orm import Session, joinedload

from app.api.auth import get_current_user
from app.database import get_db
from app.models.scan import Scan
from app.models.scan_result import ScanResult
from app.models.user import User

from app.schemas.scans import (
    ConsentAnalysis,
    ConsentControlObservation,
    CookieClassification,
    CookieObservation,
    PrivacyPolicyAnalysis,
    PrivacyPolicyDisclosure,
    PrivacyPolicyExtraction,
    PrivacyPolicyQualityFinding,
    PrivacyPolicySection,
    PrivacyPolicySummary,
    PrivacyPolicyTopic,
    ScanRequest,
    ScanResponse,
    ScanHistoryItem,
    ScanDetailResponse,
    ThirdPartyDomainAnalysis,
)
from app.services import scan_service

router = APIRouter()

# Preserve the established API import surface while models live in app.schemas.
__all__ = [
    "ConsentAnalysis",
    "ConsentControlObservation",
    "CookieClassification",
    "CookieObservation",
    "PrivacyPolicyAnalysis",
    "PrivacyPolicyDisclosure",
    "PrivacyPolicyExtraction",
    "PrivacyPolicyQualityFinding",
    "PrivacyPolicySection",
    "PrivacyPolicySummary",
    "PrivacyPolicyTopic",
    "ScanRequest",
    "ScanResponse",
    "ScanHistoryItem",
    "ScanDetailResponse",
    "ThirdPartyDomainAnalysis",
    "create_scan",
]


@router.post("/scans", response_model=ScanResponse)
async def create_scan(
    request: ScanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    scan = Scan(
        user_id=current_user.id,
        website_url=str(request.website_url),
        status="running",
    )
    try:
        db.add(scan)
        db.commit()
        db.refresh(scan)

        result = await scan_service.run_scan(
            str(request.website_url), regulations=request.regulations
        )
        assessment = result.get("compliance_assessment", {})
        score = assessment.get("scores", {}).get("overall", {}).get("score")
        scan.status = "completed"
        scan.compliance_score = score
        scan.completed_at = datetime.now(timezone.utc)
        scan.result = ScanResult(result_data=result)
        db.commit()
        return result

    except ValueError as error:
        db.rollback()
        scan.status = "failed"
        db.add(scan)
        db.commit()
        raise HTTPException(status_code=400, detail=str(error))

    except PlaywrightTimeoutError as error:
        db.rollback()
        scan.status = "failed"
        db.add(scan)
        db.commit()
        raise HTTPException(
            status_code=504,
            detail="The website did not finish loading before the scan timed out.",
        ) from error

    except PlaywrightError as error:
        db.rollback()
        scan.status = "failed"
        db.add(scan)
        db.commit()
        raise HTTPException(
            status_code=502,
            detail="The website could not be reached or scanned by the browser.",
        ) from error

    except Exception as error:
        db.rollback()
        scan.status = "failed"
        db.add(scan)
        db.commit()
        print("SCAN ERROR TYPE:", type(error))
        print("SCAN ERROR DETAILS:", repr(error))
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail="Website scanning failed. Check backend terminal."
        )


def _history_item(scan: Scan) -> ScanHistoryItem:
    assessment = (scan.result.result_data or {}).get("compliance_assessment") if scan.result else None
    distribution = assessment.get("risk_distribution") if isinstance(assessment, dict) else None
    risk_level = "N/A"
    if isinstance(distribution, dict):
        risk_level = next((level for level in ("critical", "high", "medium", "low") if distribution.get(level, 0)), "none identified")
    return ScanHistoryItem(
        id=str(scan.id), website_url=scan.website_url, status=scan.status,
        compliance_score=float(scan.compliance_score) if scan.compliance_score is not None else None,
        risk_level=risk_level, created_at=scan.created_at,
        completed_at=scan.completed_at, has_result=scan.result is not None,
    )


@router.get("/scans", response_model=list[ScanHistoryItem])
def list_scans(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    scans = (db.query(Scan).options(joinedload(Scan.result))
             .filter(Scan.user_id == current_user.id)
             .order_by(Scan.created_at.desc()).all())
    return [_history_item(scan) for scan in scans]


@router.get("/scans/{scan_id}", response_model=ScanDetailResponse)
def get_scan(scan_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    try:
        scan_uuid = uuid.UUID(scan_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Scan not found")
    scan = (db.query(Scan).options(joinedload(Scan.result))
            .filter(Scan.id == scan_uuid, Scan.user_id == current_user.id).first())
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    return ScanDetailResponse(**_history_item(scan).model_dump(), result_data=scan.result.result_data if scan.result else None)


@router.delete("/scans/{scan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_scan(scan_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    try:
        scan_uuid = uuid.UUID(scan_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Scan not found")
    scan = db.query(Scan).filter(Scan.id == scan_uuid, Scan.user_id == current_user.id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    db.delete(scan)
    db.commit()
