"""
Điểm khởi chạy ứng dụng FastAPI Backend cho VIETBIZ GENESIS.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.core.config import settings
from backend.app.api.router import api_router

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Backend API cho hệ thống hỗ trợ ra quyết định kinh doanh VIETBIZ GENESIS (Gemini-First). "
        "Nguyên tắc bất biến: AI đọc và truy xuất • Mã nguồn thực hiện phép tính (VND nguyên đồng) • Người dùng xác nhận."
    ),
)

# CORS Middleware (hỗ trợ gọi từ frontend SPA / localhost)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Đăng ký routes
app.include_router(api_router, prefix="/api/v1")
app.include_router(api_router)  # Cho phép gọi trực tiếp /health


@app.get("/")
def root():
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "architecture": "Gemini-First Backend Architecture",
        "docs_url": "/docs",
        "health_check": "/health",
    }
