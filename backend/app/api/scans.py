from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, HttpUrl
import traceback

from app.scanner.browser import scan_website

router = APIRouter()


class ScanRequest(BaseModel):
    website_url: str


@router.post("/scans")
async def create_scan(request: ScanRequest):
    try:
        result = await scan_website(request.website_url)
        return result

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except Exception as error:
        print("SCAN ERROR TYPE:", type(error))
        print("SCAN ERROR DETAILS:", repr(error))
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail="Website scanning failed. Check backend terminal."
        )