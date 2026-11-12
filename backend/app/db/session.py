"""
Quản lý kết nối Cơ sở Dữ liệu SQLAlchemy.
Hỗ trợ cả PostgreSQL + pgvector (cho Docker/Production) và SQLite (cho kiểm thử/phát triển).
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from backend.app.core.config import settings

Base = declarative_base()

# Cấu hình engine linh hoạt
connect_args = {}
if settings.database_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """FastAPI Dependency cung cấp Database Session cho từng request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
