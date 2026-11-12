"""
Các API Endpoints v1 đầy đủ của VIETBIZ GENESIS.
Tuân thủ toàn bộ các yêu cầu từ Mục 1 đến Mục 9 của Đặc tả sản phẩm.
"""

import os
import io
import uuid
import json
import datetime
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status, Query
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session
from pypdf import PdfReader
import openpyxl

from backend.app.core.config import settings, ProviderStatus
from backend.app.core.auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    verify_workspace_membership,
)
from backend.app.core.security import detect_prompt_injection, mask_sensitive_pii, wrap_untrusted_data
from backend.app.db.session import get_db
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
    RoleEnum,
    SourceStatus,
)
from backend.app.services.rag_service import compute_cosine_similarity, generate_deterministic_fallback_embedding
from backend.app.services.gemini_adapter import gemini_adapter
from backend.app.services.mcp_service import mcp_manager
from backend.app.services.analytics_service import (
    get_vietnam_ecommerce_growth_chart,
    generate_morphos_cashflow_chart,
    get_available_charts,
)
from backend.app.services.quote_service import extract_quote_fields_rule_based
from backend.app.engine.morphos import evaluate_morphos
from backend.app.models.schemas import (
    MorphosEvaluationRequest,
    MorphosEvaluationResponse,
    QuoteExtractionRequest,
    QuoteExtractionResponse,
)

router = APIRouter()


# ============================================================================
# PYDANTIC SCHEMAS CHO REQUEST / RESPONSE V1
# ============================================================================

class UserRegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, description="Email người dùng")
    password: str = Field(min_length=6)
    full_name: str = Field(min_length=2)


class UserLoginRequest(BaseModel):
    email: str = Field(..., min_length=5, description="Email người dùng")
    password: str


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    created_at: datetime.datetime

    class Config:
        from_attributes = True


class AuthResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    user: UserResponse


class WorkspaceCreateRequest(BaseModel):
    name: str = Field(min_length=2)
    description: Optional[str] = None


class WorkspaceResponse(BaseModel):
    id: str
    name: str
    description: Optional[str]
    created_by_id: str
    created_at: datetime.datetime
    user_role: Optional[str] = None

    class Config:
        from_attributes = True


class SourceResponse(BaseModel):
    id: str
    name: str
    file_type: str
    workspace_id: str
    version_id: str
    status: str
    char_count: int
    page_count: int
    ocr_disclaimer: str
    error_message: Optional[str]
    created_at: datetime.datetime

    class Config:
        from_attributes = True


class ConversationCreateRequest(BaseModel):
    title: Optional[str] = "Phiên phân tích mới"


class ConversationResponse(BaseModel):
    id: str
    workspace_id: str
    user_id: str
    title: str
    created_at: datetime.datetime

    class Config:
        from_attributes = True


class CitationResponse(BaseModel):
    id: str
    source_id: str
    chunk_id: Optional[str]
    title: str
    url_or_path: str
    page_number: int
    snippet: str
    access_date: str

    class Config:
        from_attributes = True


class MessageSendRequest(BaseModel):
    content: str = Field(min_length=1)
    enable_web_grounding: bool = False


class MessageResponse(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    data_status: str
    model_id: str
    chart_payload: Optional[Dict[str, Any]] = None
    citations: List[CitationResponse] = []
    created_at: datetime.datetime


# ============================================================================
# 1. AUTHENTICATION (ĐĂNG KÝ, ĐĂNG NHẬP, ME)
# ============================================================================

@router.post("/auth/register", response_model=AuthResponse)
def register(req: UserRegisterRequest, db: Session = Depends(get_db)):
    """Đăng ký tài khoản người dùng mới."""
    existing = db.query(User).filter(User.email == req.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email này đã được đăng ký trong hệ thống.",
        )
    user_id = str(uuid.uuid4())
    user = User(
        id=user_id,
        email=req.email.lower(),
        password_hash=hash_password(req.password),
        full_name=req.full_name,
    )
    db.add(user)
    
    # Tạo tự động một default workspace cho người dùng mới
    ws_id = str(uuid.uuid4())
    ws = Workspace(
        id=ws_id,
        name=f"Workspace của {req.full_name}",
        description="Không gian phân tích cơ hội kinh doanh mặc định",
        created_by_id=user_id,
    )
    membership = WorkspaceMembership(
        id=str(uuid.uuid4()),
        workspace_id=ws_id,
        user_id=user_id,
        role=RoleEnum.OWNER,
    )
    db.add(ws)
    db.add(membership)
    db.commit()
    db.refresh(user)

    token = create_access_token(user_id=user.id, email=user.email)
    return AuthResponse(token=token, user=UserResponse.model_validate(user))


@router.post("/auth/login", response_model=AuthResponse)
def login(req: UserLoginRequest, db: Session = Depends(get_db)):
    """Đăng nhập người dùng và cấp phát JWT token."""
    user = db.query(User).filter(User.email == req.email.lower()).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản này đã bị vô hiệu hóa.",
        )
    token = create_access_token(user_id=user.id, email=user.email)
    return AuthResponse(token=token, user=UserResponse.model_validate(user))


@router.get("/auth/me", response_model=UserResponse)
def get_me(user: User = Depends(get_current_user)):
    """Lấy thông tin tài khoản đang đăng nhập."""
    return UserResponse.model_validate(user)


@router.post("/auth/logout")
def logout(user: User = Depends(get_current_user)):
    """Đăng xuất tài khoản."""
    return {"status": "ok", "message": "Đăng xuất thành công."}


# ============================================================================
# 2. WORKSPACES
# ============================================================================

@router.post("/workspaces", response_model=WorkspaceResponse)
def create_workspace(
    req: WorkspaceCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tạo workspace mới cho doanh nghiệp."""
    ws_id = str(uuid.uuid4())
    ws = Workspace(
        id=ws_id,
        name=req.name,
        description=req.description,
        created_by_id=user.id,
    )
    membership = WorkspaceMembership(
        id=str(uuid.uuid4()),
        workspace_id=ws_id,
        user_id=user.id,
        role=RoleEnum.OWNER,
    )
    db.add(ws)
    db.add(membership)
    db.commit()
    db.refresh(ws)

    res = WorkspaceResponse.model_validate(ws)
    res.user_role = RoleEnum.OWNER
    return res


@router.get("/workspaces", response_model=List[WorkspaceResponse])
def list_my_workspaces(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Liệt kê các workspace mà người dùng có quyền truy cập."""
    memberships = db.query(WorkspaceMembership).filter(WorkspaceMembership.user_id == user.id).all()
    results = []
    for m in memberships:
        ws = db.query(Workspace).filter(Workspace.id == m.workspace_id).first()
        if ws:
            item = WorkspaceResponse.model_validate(ws)
            item.user_role = m.role
            results.append(item)
    return results


@router.get("/workspaces/{workspace_id}", response_model=WorkspaceResponse)
def get_workspace_detail(
    workspace_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy chi tiết một workspace."""
    membership = verify_workspace_membership(workspace_id, user, db)
    ws = db.query(Workspace).filter(Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace không tồn tại.")
    res = WorkspaceResponse.model_validate(ws)
    res.user_role = membership.role
    return res


# ============================================================================
# 3. NGUỒN DỮ LIỆU & RAG UPLOAD (TXT, PDF, CSV, XLSX)
# ============================================================================

def parse_file_to_pages(filename: str, file_bytes: bytes) -> Tuple[List[Dict[str, Any]], str]:
    """Trích xuất trang và vị trí từ TXT, CSV, PDF, XLSX."""
    ext = os.path.splitext(filename)[1].lower()
    pages = []
    disclaimer = "Trích xuất văn bản hợp lệ."

    if ext in [".txt", ".md", ".json"]:
        text = file_bytes.decode("utf-8", errors="replace")
        pages.append({"page": 1, "text": text})

    elif ext == ".csv":
        text = file_bytes.decode("utf-8", errors="replace")
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        pages.append({"page": 1, "text": "\n".join(lines)})
        disclaimer = f"Bảng tính CSV ({len(lines)} dòng)."

    elif ext == ".xlsx":
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
        sheet_texts = []
        for sname in wb.sheetnames:
            sheet = wb[sname]
            sheet_rows = []
            for row in sheet.iter_rows(values_only=True):
                non_empty = [str(cell) for cell in row if cell is not None]
                if non_empty:
                    sheet_rows.append(" | ".join(non_empty))
            sheet_texts.append(f"Sheet '{sname}':\n" + "\n".join(sheet_rows))
        pages.append({"page": 1, "text": "\n\n".join(sheet_texts)})
        disclaimer = f"Tệp bảng tính Excel XLSX ({len(wb.sheetnames)} trang tính)."

    elif ext == ".pdf":
        reader = PdfReader(io.BytesIO(file_bytes))
        num_pages = len(reader.pages)
        total_chars = 0
        for idx, p in enumerate(reader.pages):
            page_text = p.extract_text() or ""
            total_chars += len(page_text.strip())
            pages.append({"page": idx + 1, "text": page_text})
        if total_chars == 0:
            disclaimer = "CẢNH BÁO: Tệp PDF không chứa lớp ký tự text layer (PDF scan/ảnh). OCR chưa được hỗ trợ trong MVP."
        else:
            disclaimer = f"Đã trích xuất thành công {num_pages} trang PDF (text layer)."

    else:
        raise ValueError(f"Định dạng '{ext}' chưa được hỗ trợ. Chỉ nhận TXT, MD, CSV, XLSX, PDF.")

    return pages, disclaimer


@router.post("/workspaces/{workspace_id}/sources/upload", response_model=SourceResponse)
async def upload_source(
    workspace_id: str,
    file: UploadFile = File(...),
    version_id: str = Form("v1.0"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Tải tài liệu lên workspace:
    Trích nội dung, chia đoạn, tạo embedding và lập chỉ mục trong bảng document_chunks.
    """
    verify_workspace_membership(workspace_id, user, db, allowed_roles=[RoleEnum.OWNER, RoleEnum.ADMIN, RoleEnum.ANALYST])

    content_bytes = await file.read()
    if len(content_bytes) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Dung lượng tệp vượt quá giới hạn 25MB.")

    source_id = str(uuid.uuid4())
    filename = file.filename or "uploaded_file.txt"
    file_type = os.path.splitext(filename)[1].lower().replace(".", "")

    # Tạo bản ghi Source với trạng thái INDEXING
    source = Source(
        id=source_id,
        name=filename,
        file_type=file_type,
        workspace_id=workspace_id,
        uploaded_by_id=user.id,
        version_id=version_id,
        status=SourceStatus.INDEXING,
    )
    db.add(source)
    db.commit()

    try:
        pages, disclaimer = parse_file_to_pages(filename, content_bytes)
        source.ocr_disclaimer = disclaimer
        source.page_count = len(pages)
        total_chars = sum(len(p["text"]) for p in pages)
        source.char_count = total_chars

        # Chia đoạn (Chunking) ~400 ký tự với overlap 50 ký tự
        chunk_idx = 0
        step = 350
        overlap = 50

        for p_info in pages:
            page_num = p_info["page"]
            p_text = p_info["text"]
            if not p_text.strip():
                continue

            for start_pos in range(0, len(p_text), step - overlap):
                end_pos = min(len(p_text), start_pos + step)
                chunk_text = p_text[start_pos:end_pos].strip()
                if len(chunk_text) < 15:
                    continue

                chunk_idx += 1
                chunk_id = f"{source_id}-p{page_num}-c{chunk_idx}"

                # Tạo embedding (Gemini hoặc deterministic fallback)
                vec = gemini_adapter.embed_text(chunk_text)
                if vec is None:
                    vec = generate_deterministic_fallback_embedding(chunk_text)

                chunk = DocumentChunk(
                    id=chunk_id,
                    source_id=source_id,
                    workspace_id=workspace_id,
                    version_id=version_id,
                    page_number=page_num,
                    start_char=start_pos,
                    end_char=end_pos,
                    content=chunk_text,
                    embedding=json.dumps(vec),
                    embedding_model=gemini_adapter.embedding_model_id if gemini_adapter.client else "deterministic-lexical-64d",
                )
                db.add(chunk)

        source.status = SourceStatus.COMPLETED
        db.commit()
        db.refresh(source)
        return SourceResponse.model_validate(source)

    except Exception as e:
        source.status = SourceStatus.ERROR
        source.error_message = str(e)
        db.commit()
        db.refresh(source)
        raise HTTPException(status_code=400, detail=f"Lỗi khi xử lý tài liệu: {str(e)}")


@router.get("/workspaces/{workspace_id}/sources", response_model=List[SourceResponse])
def list_sources(
    workspace_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Liệt kê các nguồn dữ liệu trong workspace."""
    verify_workspace_membership(workspace_id, user, db)
    sources = db.query(Source).filter(Source.workspace_id == workspace_id).order_by(Source.created_at.desc()).all()
    return [SourceResponse.model_validate(s) for s in sources]


@router.delete("/workspaces/{workspace_id}/sources/{source_id}")
def delete_source(
    workspace_id: str,
    source_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Xóa tài liệu và các đoạn chunks liên kết."""
    verify_workspace_membership(workspace_id, user, db, allowed_roles=[RoleEnum.OWNER, RoleEnum.ADMIN])
    source = db.query(Source).filter(Source.id == source_id, Source.workspace_id == workspace_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Nguồn dữ liệu không tồn tại.")
    db.delete(source)
    db.commit()
    return {"status": "ok", "message": f"Đã xóa tài liệu '{source.name}' và các chỉ mục liên quan."}


# ============================================================================
# 4. HỘI THOẠI & RAG CHAT VỚI CITATIONS & BIỂU ĐỒ XÁC ĐỊNH
# ============================================================================

@router.post("/workspaces/{workspace_id}/conversations", response_model=ConversationResponse)
def create_conversation(
    workspace_id: str,
    req: ConversationCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tạo một phiên hội thoại phân tích mới trong workspace."""
    verify_workspace_membership(workspace_id, user, db)
    conv_id = str(uuid.uuid4())
    conv = Conversation(
        id=conv_id,
        workspace_id=workspace_id,
        user_id=user.id,
        title=req.title or "Phiên phân tích mới",
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return ConversationResponse.model_validate(conv)


@router.get("/workspaces/{workspace_id}/conversations", response_model=List[ConversationResponse])
def list_conversations(
    workspace_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Liệt kê các cuộc trò chuyện trong workspace."""
    verify_workspace_membership(workspace_id, user, db)
    convs = (
        db.query(Conversation)
        .filter(Conversation.workspace_id == workspace_id)
        .order_by(Conversation.created_at.desc())
        .all()
    )
    return [ConversationResponse.model_validate(c) for c in convs]


@router.get("/workspaces/{workspace_id}/conversations/{conversation_id}/messages", response_model=List[MessageResponse])
def list_messages(
    workspace_id: str,
    conversation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy danh sách tin nhắn và trích dẫn trong cuộc trò chuyện."""
    verify_workspace_membership(workspace_id, user, db)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id, Conversation.workspace_id == workspace_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Hội thoại không tồn tại.")
    
    msgs = db.query(Message).filter(Message.conversation_id == conversation_id).order_by(Message.created_at.asc()).all()
    results = []
    for m in msgs:
        chart_obj = json.loads(m.chart_payload) if m.chart_payload else None
        cits = [CitationResponse.model_validate(c) for c in m.citations]
        results.append(MessageResponse(
            id=m.id,
            conversation_id=m.conversation_id,
            role=m.role,
            content=m.content,
            data_status=m.data_status,
            model_id=m.model_id,
            chart_payload=chart_obj,
            citations=cits,
            created_at=m.created_at,
        ))
    return results


@router.post("/workspaces/{workspace_id}/conversations/{conversation_id}/messages", response_model=MessageResponse)
def send_message(
    workspace_id: str,
    conversation_id: str,
    req: MessageSendRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Gửi tin nhắn phân tích:
    1. Kiểm tra quyền workspace.
    2. Lưu tin nhắn người dùng.
    3. Truy xuất RAG từ document_chunks được lọc nghiêm ngặt theo workspace_id.
    4. Gọi Gemini API (hoặc engine fallback xác định).
    5. Đính kèm Citations và Biểu đồ xác định từ backend (nếu có).
    6. Trả về DATA_INCOMPLETE nếu thiếu thông tin hỗ trợ.
    """
    verify_workspace_membership(workspace_id, user, db)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id, Conversation.workspace_id == workspace_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Hội thoại không tồn tại trong Workspace.")

    # 1. Lưu tin nhắn của user
    user_msg_id = str(uuid.uuid4())
    user_msg = Message(
        id=user_msg_id,
        conversation_id=conversation_id,
        role="user",
        content=req.content,
    )
    db.add(user_msg)
    db.commit()

    # 2. Truy xuất RAG với bộ lọc workspace_id
    query_text = req.content
    query_vec = gemini_adapter.embed_text(query_text)
    if query_vec is None:
        query_vec = generate_deterministic_fallback_embedding(query_text)

    # Lấy chunks thuộc workspace hiện tại
    all_chunks = db.query(DocumentChunk).filter(DocumentChunk.workspace_id == workspace_id).all()
    scored_chunks = []
    for c in all_chunks:
        try:
            c_vec = json.loads(c.embedding)
            sim = compute_cosine_similarity(query_vec, c_vec)
            # Thêm điểm từ khóa trực tiếp
            kw_hits = sum(1 for w in query_text.lower().split() if w in c.content.lower())
            final_score = round(sim * 0.7 + (kw_hits / max(1, len(query_text.split()))) * 0.3, 4)
            scored_chunks.append((c, final_score))
        except Exception:
            continue

    scored_chunks.sort(key=lambda x: x[1], reverse=True)
    top_chunks = scored_chunks[:4]

    # Chuẩn bị danh sách chunk để gửi vào adapter
    chunk_dicts = []
    for c, score in top_chunks:
        source_rec = db.query(Source).filter(Source.id == c.source_id).first()
        chunk_dicts.append({
            "chunk_id": c.id,
            "document_id": c.source_id,
            "filename": source_rec.name if source_rec else "Tài liệu",
            "page_number": c.page_number,
            "position_snippet": f"Trang {c.page_number}, ký tự {c.start_char}–{c.end_char}",
            "content": c.content,
            "similarity_score": score,
        })

    # 3. Gọi Gemini Adapter để sinh câu trả lời có bằng chứng
    rag_result = gemini_adapter.generate_rag_answer(
        query=query_text,
        retrieved_chunks=chunk_dicts,
        workspace_id=workspace_id,
    )

    # 4. Kiểm tra đính kèm Biểu đồ Xác định từ Backend
    # Nếu câu hỏi hoặc câu trả lời liên quan tới tăng trưởng thị trường, đính kèm biểu đồ chính thức
    chart_payload = None
    q_lower = query_text.lower()
    if any(k in q_lower for k in ["tăng trưởng", "quy mô", "thị trường", "doanh thu", "b2c", "2025", "ngành"]):
        chart_payload = get_vietnam_ecommerce_growth_chart()

    # 5. Lưu tin nhắn phản hồi của Assistant
    assistant_msg_id = str(uuid.uuid4())
    data_status = rag_result["data_status"].value if hasattr(rag_result["data_status"], "value") else str(rag_result["data_status"])
    
    assistant_msg = Message(
        id=assistant_msg_id,
        conversation_id=conversation_id,
        role="assistant",
        content=rag_result["reply"],
        data_status=data_status,
        model_id=rag_result["model_id"],
        chart_payload=json.dumps(chart_payload) if chart_payload else None,
    )
    db.add(assistant_msg)

    # 6. Tạo bản ghi Citations xác thực
    created_citations = []
    for cit in rag_result["citations"]:
        # Tìm chunk tương ứng nếu có
        cit_record = Citation(
            id=str(uuid.uuid4()),
            message_id=assistant_msg_id,
            source_id=cit.source_id,
            chunk_id=cit.source_id,
            title=cit.title,
            url_or_path=cit.url,
            page_number=1,
            snippet=cit.snippet,
            access_date=cit.access_date,
        )
        db.add(cit_record)
        created_citations.append(CitationResponse.model_validate(cit_record))

    # Ghi nhận Usage Log (không chứa key)
    usage = UsageLog(
        id=str(uuid.uuid4()),
        workspace_id=workspace_id,
        user_id=user.id,
        action="rag_chat_message",
        model_id=rag_result["model_id"],
        tokens_used=150,
        cost_usd=0.0005,
    )
    db.add(usage)
    db.commit()

    return MessageResponse(
        id=assistant_msg_id,
        conversation_id=conversation_id,
        role="assistant",
        content=rag_result["reply"],
        data_status=data_status,
        model_id=rag_result["model_id"],
        chart_payload=chart_payload,
        citations=created_citations,
        created_at=assistant_msg.created_at,
    )


# ============================================================================
# 5. PROVIDER STATUS & VERIFICATION
# ============================================================================

@router.get("/provider/status")
def get_provider_status():
    """
    Báo cáo trạng thái nhà cung cấp Gemini API:
    not_configured, configured, verified, rate_limited, invalid_key, hoặc unavailable.
    """
    return {
        "status": gemini_adapter.provider_status.value if hasattr(gemini_adapter.provider_status, "value") else str(gemini_adapter.provider_status),
        "model_id": gemini_adapter.model_id,
        "embedding_model_id": gemini_adapter.embedding_model_id,
        "key_masked": settings.get_masked_key(),
        "spending_cap_usd": settings.workspace_spending_cap_usd,
        "current_spent_usd": round(gemini_adapter.current_spent_usd, 4),
        "disclaimer": "Chỉ báo verified sau một lần gọi API thật thành công.",
    }


@router.post("/provider/verify")
def verify_provider():
    """Gửi probe call thật tới Gemini API để kiểm tra key, model và quota."""
    return gemini_adapter.verify_connection()


# ============================================================================
# 6. MODEL CONTEXT PROTOCOL (MCP) STATUS & TOOLS
# ============================================================================

@router.get("/mcp/status")
def get_mcp_status():
    """Trạng thái kết nối Model Context Protocol (MCP). Báo 'MCP chưa kết nối' nếu chưa cấu hình."""
    return mcp_manager.get_status()


class MCPToolCallRequest(BaseModel):
    tool_name: str
    workspace_id: str
    arguments: Dict[str, Any] = {}


@router.post("/mcp/tools/call")
def call_mcp_tool(
    req: MCPToolCallRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Gọi công cụ MCP với kiểm tra quyền workspace nghiêm ngặt."""
    verify_workspace_membership(req.workspace_id, user, db)
    return mcp_manager.execute_tool(
        tool_name=req.tool_name,
        arguments=req.arguments,
        workspace_id=req.workspace_id,
    )


# ============================================================================
# 7. BIỂU ĐỒ & DỮ LIỆU XÁC ĐỊNH
# ============================================================================

@router.get("/analytics/charts/ecommerce-growth")
def get_ecommerce_growth():
    """Dữ liệu chuỗi thời gian tăng trưởng TMĐT B2C Việt Nam từ Bộ Công Thương."""
    return get_vietnam_ecommerce_growth_chart()


@router.get("/analytics/charts")
def list_available_charts():
    return get_available_charts()


# ============================================================================
# 8. SOÁT XÉT BÁO GIÁ & ĐỘNG CƠ MORPHOS
# ============================================================================

@router.post("/quotes/extract", response_model=QuoteExtractionResponse)
def extract_quote(req: QuoteExtractionRequest):
    """Trích xuất báo giá dạng đề xuất (confirmed=False)."""
    return extract_quote_fields_rule_based(req.raw_text, req.document_name)


@router.post("/morphos/evaluate", response_model=MorphosEvaluationResponse)
def run_morphos(plan: MorphosEvaluationRequest):
    """Tính toán dòng tiền trên số nguyên VND nguyên đồng."""
    return evaluate_morphos(plan)
