"""
Mô hình Cơ sở Dữ liệu Quan hệ cho VIETBIZ GENESIS (SQLAlchemy ORM).
Tuân thủ Mục 3 Đặc tả:
- User, Workspace, Membership / Role
- Source, DocumentChunk, Conversation, Message, Citation, UsageLog
"""

import datetime
from sqlalchemy import (
    Column,
    String,
    Integer,
    Float,
    DateTime,
    Text,
    ForeignKey,
    Boolean,
    Enum as SQLEnum,
)
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


class RoleEnum(str):
    OWNER = "owner"
    ADMIN = "admin"
    ANALYST = "analyst"
    APPROVER = "approver"
    VIEWER = "viewer"


class SourceStatus(str):
    PENDING = "pending"
    INDEXING = "indexing"
    COMPLETED = "completed"
    ERROR = "error"


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    memberships = relationship("WorkspaceMembership", back_populates="user", cascade="all, delete-orphan")
    conversations = relationship("Conversation", back_populates="user")


class Workspace(Base):
    __tablename__ = "workspaces"

    id = Column(String(36), primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    created_by_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    memberships = relationship("WorkspaceMembership", back_populates="workspace", cascade="all, delete-orphan")
    sources = relationship("Source", back_populates="workspace", cascade="all, delete-orphan")
    conversations = relationship("Conversation", back_populates="workspace", cascade="all, delete-orphan")


class WorkspaceMembership(Base):
    __tablename__ = "workspace_memberships"

    id = Column(String(36), primary_key=True, index=True)
    workspace_id = Column(String(36), ForeignKey("workspaces.id"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    role = Column(String(50), default=RoleEnum.ANALYST, nullable=False)
    joined_at = Column(DateTime, default=datetime.datetime.utcnow)

    workspace = relationship("Workspace", back_populates="memberships")
    user = relationship("User", back_populates="memberships")


class Source(Base):
    __tablename__ = "sources"

    id = Column(String(36), primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    file_type = Column(String(50), nullable=False)  # txt, csv, pdf, xlsx
    workspace_id = Column(String(36), ForeignKey("workspaces.id"), nullable=False, index=True)
    uploaded_by_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    version_id = Column(String(100), default="v1.0", nullable=False)
    status = Column(String(50), default=SourceStatus.PENDING, nullable=False)  # pending, indexing, completed, error
    char_count = Column(Integer, default=0)
    page_count = Column(Integer, default=1)
    ocr_disclaimer = Column(Text, default="Trích xuất trực tiếp từ text layer. Chưa hỗ trợ OCR scan.")
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    workspace = relationship("Workspace", back_populates="sources")
    chunks = relationship("DocumentChunk", back_populates="source", cascade="all, delete-orphan")


class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(String(64), primary_key=True, index=True)
    source_id = Column(String(36), ForeignKey("sources.id"), nullable=False, index=True)
    workspace_id = Column(String(36), nullable=False, index=True)  # Denormalized để lọc workspace cực nhanh
    version_id = Column(String(100), default="v1.0", nullable=False)
    page_number = Column(Integer, default=1)
    line_number = Column(Integer, nullable=True)
    start_char = Column(Integer, default=0)
    end_char = Column(Integer, default=0)
    content = Column(Text, nullable=False)
    embedding = Column(Text, nullable=False)  # JSON string đại diện vector (tương thích SQLite và pgvector)
    embedding_model = Column(String(100), default="text-embedding-004")
    indexed_at = Column(DateTime, default=datetime.datetime.utcnow)

    source = relationship("Source", back_populates="chunks")


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(String(36), primary_key=True, index=True)
    workspace_id = Column(String(36), ForeignKey("workspaces.id"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    title = Column(String(255), default="Phiên phân tích mới")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    workspace = relationship("Workspace", back_populates="conversations")
    user = relationship("User", back_populates="conversations")
    messages = relationship("Message", back_populates="conversation", cascade="all, delete-orphan")


class Message(Base):
    __tablename__ = "messages"

    id = Column(String(36), primary_key=True, index=True)
    conversation_id = Column(String(36), ForeignKey("conversations.id"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user, assistant, system
    content = Column(Text, nullable=False)
    data_status = Column(String(50), default="DATA_INCOMPLETE")  # DATA_INCOMPLETE, REJECTED, CONDITIONAL
    model_id = Column(String(100), default="gemini-3.8-flash")
    chart_payload = Column(Text, nullable=True)  # JSON dữ liệu biểu đồ xác định từ backend
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    conversation = relationship("Conversation", back_populates="messages")
    citations = relationship("Citation", back_populates="message", cascade="all, delete-orphan")


class Citation(Base):
    __tablename__ = "citations"

    id = Column(String(36), primary_key=True, index=True)
    message_id = Column(String(36), ForeignKey("messages.id"), nullable=False, index=True)
    source_id = Column(String(36), ForeignKey("sources.id"), nullable=False)
    chunk_id = Column(String(64), nullable=True)
    title = Column(String(255), nullable=False)
    url_or_path = Column(String(500), nullable=False)
    page_number = Column(Integer, default=1)
    snippet = Column(Text, nullable=False)
    access_date = Column(String(50), default="2026-11-12")

    message = relationship("Message", back_populates="citations")


class UsageLog(Base):
    __tablename__ = "usage_logs"

    id = Column(String(36), primary_key=True, index=True)
    workspace_id = Column(String(36), nullable=False, index=True)
    user_id = Column(String(36), nullable=False)
    action = Column(String(100), nullable=False)
    model_id = Column(String(100), default="gemini-3.8-flash")
    tokens_used = Column(Integer, default=0)
    cost_usd = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    # Tuyệt đối KHÔNG lưu API key hoặc nội dung bí mật
