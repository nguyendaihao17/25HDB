# VIETBIZ GENESIS — Backend Dockerfile
FROM python:3.12-slim

# Thiết lập biến môi trường
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=8000 \
    DATA_DIR=/app/data

WORKDIR /app

# Cài đặt các gói hệ thống tối thiểu cần thiết cho SQLite và build
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    sqlite3 \
    && rm -rf /var/lib/apt/lists/*

# Cài đặt các gói Python phụ thuộc theo phiên bản đã ghim
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Sao chép mã nguồn backend và dữ liệu mẫu
COPY backend/ ./backend/
COPY data/ ./data/

# Tạo thư mục dữ liệu nếu chưa tồn tại
RUN mkdir -p /app/data

# Expose cổng dịch vụ
EXPOSE 8000

# Healthcheck endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/api/ai/health || exit 1

# Khởi chạy dịch vụ FastAPI bằng Uvicorn
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
