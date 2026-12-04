
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.scans import router as scans_router
from app.api.auth import router as auth_router
from app.api.regulatory_assistant import router as regulatory_assistant_router

app = FastAPI(
    title="Privora API",
    description="AI-Driven GDPR & CCPA Compliance Assessment Platform",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {
        "message": "Welcome to Privora API",
        "status": "running",
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "application": "Privora",
    }


app.include_router(auth_router, prefix="/api/auth", tags=["Authentication"])
app.include_router(scans_router, prefix="/api", tags=["Website Scanning"])
app.include_router(regulatory_assistant_router, prefix="/api/regulatory", tags=["Regulatory Assistant"])
