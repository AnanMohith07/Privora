import traceback

from fastapi import APIRouter, HTTPException
from playwright.async_api import Error as PlaywrightError
from playwright.async_api import TimeoutError as PlaywrightTimeoutError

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
    "ThirdPartyDomainAnalysis",
    "create_scan",
]


@router.post("/scans", response_model=ScanResponse)
async def create_scan(request: ScanRequest):
    try:
        return await scan_service.run_scan(str(request.website_url))

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except PlaywrightTimeoutError as error:
        raise HTTPException(
            status_code=504,
            detail="The website did not finish loading before the scan timed out.",
        ) from error

    except PlaywrightError as error:
        raise HTTPException(
            status_code=502,
            detail="The website could not be reached or scanned by the browser.",
        ) from error

    except Exception as error:
        print("SCAN ERROR TYPE:", type(error))
        print("SCAN ERROR DETAILS:", repr(error))
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail="Website scanning failed. Check backend terminal."
        )
