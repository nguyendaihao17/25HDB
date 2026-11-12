"""
Điểm khởi chạy ứng dụng FastAPI Backend cho VIETBIZ GENESIS.
Phục vụ toàn diện API REST (/api/v1/...) và giao diện Web SPA (/frontend/index.html).
"""

import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from backend.app.core.config import settings
from backend.app.api.router import api_router

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Backend API và Giao diện cho trợ lý hỗ trợ quyết định kinh doanh VIETBIZ GENESIS (Gemini-First). "
        "Nguyên tắc bất biến: AI đọc và truy xuất • Mã nguồn thực hiện phép tính (VND nguyên đồng) • Người dùng xác nhận."
    ),
)

# CORS Middleware (hỗ trợ gọi từ frontend SPA / dev server)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Đăng ký REST API routes
app.include_router(api_router, prefix="/api/v1")
app.include_router(api_router)  # Cho phép gọi trực tiếp /health và /mcp/status

# Phục vụ giao diện Web SPA tĩnh tại thư mục frontend
# __file__ nằm tại backend/app/main.py -> ../../frontend là thư mục gốc frontend
frontend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../frontend"))
if not os.path.exists(frontend_dir):
    # Dự phòng đường dẫn tương đối từ working directory
    frontend_dir = os.path.abspath("frontend")

if os.path.exists(frontend_dir):
    app.mount("/static", StaticFiles(directory=frontend_dir), name="static")

    @app.get("/")
    def serve_frontend_index():
        index_path = os.path.join(frontend_dir, "index.html")
        if os.path.exists(index_path):
            return FileResponse(index_path)
        return {
            "app": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
        }
