"""
Khởi tạo cấu trúc bảng cơ sở dữ liệu SQLAlchemy.
"""

from backend.app.db.session import engine, Base
from backend.app.db.models import (
    User,
    Workspace,
    WorkspaceMembership,
    Source,
    DocumentChunk,
    Conversation,
    Message,
    Citation,
    UsageLog,
)


def init_db():
    """Tạo toàn bộ bảng trong DB nếu chưa tồn tại."""
    Base.metadata.create_all(bind=engine)


if __name__ == "__main__":
    init_db()
    print("Database tables initialized successfully.")
