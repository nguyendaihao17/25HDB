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
from backend.app.api.v1.endpoints import router as v1_router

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

# Đăng ký REST API routes (v1_router ưu tiên các route nghiệp vụ đầy đủ)
app.include_router(v1_router, prefix="/api/v1")
app.include_router(api_router, prefix="/api/v1")
app.include_router(api_router)  # Cho phép gọi trực tiếp /health và /mcp/status

# Phục vụ giao diện Web SPA tĩnh tại thư mục frontend (hoặc frontend/dist nếu đã build)
dist_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../frontend/dist"))
frontend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../frontend"))
if not os.path.exists(dist_dir) and not os.path.exists(frontend_dir):
    frontend_dir = os.path.abspath("frontend")

serve_dir = dist_dir if os.path.exists(os.path.join(dist_dir, "index.html")) else frontend_dir

if os.path.exists(serve_dir):
    app.mount("/static", StaticFiles(directory=serve_dir), name="static")

    @app.get("/")
    def serve_frontend_index():
        index_path = os.path.join(serve_dir, "index.html")
        if not os.path.exists(index_path):
            index_path = os.path.join(frontend_dir, "standalone.html")
        if os.path.exists(index_path):
            return FileResponse(index_path)
        return {
            "app": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
        }
