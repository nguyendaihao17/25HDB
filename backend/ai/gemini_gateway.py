import os
import re
import numpy as np
from typing import List, Dict, Any, Optional, Type
from pydantic import BaseModel, Field
from google import genai
from google.genai import types
from dotenv import load_dotenv

load_dotenv()

# Model ID chuẩn theo tài liệu Google AI Studio hiện hành (Tuyệt đối không dùng gemini-2.0-flash)
DEFAULT_GENERATION_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash-lite")
DEFAULT_EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")

SHUTDOWN_OR_DEPRECATED_MODELS = {
    "gemini-2.0-flash": "gemini-2.5-flash-lite",
    "gemini-2.0-flash-001": "gemini-2.5-flash-lite",
    "gemini-2.0-flash-lite": "gemini-2.5-flash-lite",
    "gemini-2.5-flash": "gemini-3.5-flash-lite",
}


def resolve_safe_model_id(model_id: Optional[str]) -> str:
    if not model_id:
        return DEFAULT_GENERATION_MODEL
    cleaned = model_id.strip()
    return SHUTDOWN_OR_DEPRECATED_MODELS.get(cleaned, cleaned)


def redact_api_key(text: str) -> str:
    key = os.getenv("GEMINI_API_KEY", "")
    out = re.sub(r"AIza[0-9A-Za-z\-_]{20,}", "[REDACTED_API_KEY]", str(text))
    if key and len(key) >= 6:
        out = out.replace(key, "[REDACTED_API_KEY]")
    return out


class GeminiProductionGateway:
    """Cổng kết nối Gemini thật qua SDK chính thức `google-genai` (Chỉ chạy ở Backend)."""

    def __init__(self) -> None:
        self.api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.model_id = resolve_safe_model_id(os.getenv("GEMINI_MODEL"))
        self.embedding_model_id = DEFAULT_EMBEDDING_MODEL
        self._client: Optional[genai.Client] = None
        if self.api_key:
            self._client = genai.Client(api_key=self.api_key)

    def check_health(self, verify_live: bool = False) -> Dict[str, Any]:
        """Phân biệt rõ 'Đã cấu hình khóa' và 'Đã kiểm tra kết nối thật'."""
        if not self.api_key or self._client is None:
            return {
                "state": "UNCONFIGURED",
                "ready": False,
                "model_id": self.model_id,
                "message_vi": "Chưa cấu hình GEMINI_API_KEY trong môi trường Backend.",
            }
        if not verify_live:
            return {
                "state": "KEY_CONFIGURED_UNVERIFIED",
                "ready": False,
                "model_id": self.model_id,
                "message_vi": "Đã cấu hình khóa API trên Backend nhưng chưa kiểm tra kết nối thực tế.",
            }
        try:
            model_meta = self._client.models.get(model=self.model_id)
            return {
                "state": "CONNECTION_VERIFIED",
                "ready": True,
                "model_id": self.model_id,
                "display_name": getattr(model_meta, "display_name", self.model_id),
                "message_vi": f"Đã xác minh kết nối trực tiếp tới Google Gemini ({self.model_id}).",
            }
        except Exception as exc:
            return {
                "state": "CONNECTION_ERROR",
                "ready": False,
                "model_id": self.model_id,
                "message_vi": f"Kết nối Gemini thất bại: {redact_api_key(str(exc))}",
            }

    def embed_texts(self, texts: List[str], task_type: str = "RETRIEVAL_DOCUMENT") -> List[List[float]]:
        """Sinh vector nhúng thật bằng `gemini-embedding-001` (768 chiều, chuẩn hóa L2)."""
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")
        resp = self._client.models.embed_content(
            model=self.embedding_model_id,
            contents=texts,
            config=types.EmbedContentConfig(
                task_type=task_type,
                output_dimensionality=768,
            ),
        )
        vectors: List[List[float]] = []
        for emb in resp.embeddings:
            vec = np.array(emb.values, dtype=np.float32)
            norm = np.linalg.norm(vec)
            if norm > 0:
                vec = vec / norm
            vectors.append(vec.tolist())
        return vectors

    def set_api_key(self, api_key: str, model_id: Optional[str] = None) -> Dict[str, Any]:
        """Cập nhật runtime API Key và khởi tạo lại genai.Client."""
        self.api_key = api_key.strip()
        if model_id:
            self.model_id = resolve_safe_model_id(model_id)
        os.environ["GEMINI_API_KEY"] = self.api_key
        if self.api_key:
            self._client = genai.Client(api_key=self.api_key)
        else:
            self._client = None
        return self.check_health(verify_live=bool(self.api_key))

    def generate_chat_text(
        self,
        messages: List[Dict[str, str]],
        system_instruction: str,
        temperature: float = 0.4,
    ) -> str:
        """Sinh hội thoại đa lượt (multi-turn chat) với Gemini."""
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")
        
        contents: List[types.Content] = []
        for m in messages:
            role = "user" if m.get("role") in ("user", "human") else "model"
            contents.append(
                types.Content(
                    role=role,
                    parts=[types.Part.from_text(text=str(m.get("content", "")))]
                )
            )

        try:
            resp = self._client.models.generate_content(
                model=self.model_id,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=temperature,
                ),
            )
        except Exception as exc:
            err_msg = str(exc)
            if "no longer available" in err_msg or "404" in err_msg:
                self.model_id = "gemini-3.5-flash-lite"
                resp = self._client.models.generate_content(
                    model="gemini-3.5-flash-lite",
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=temperature,
                    ),
                )
            else:
                raise
        return redact_api_key(resp.text or "")

    def generate_structured(
        self,
        system_instruction: str,
        user_prompt: str,
        response_schema: Type[BaseModel],
        temperature: float = 0.0,
    ) -> BaseModel:
        """Gọi Gemini với Structured Outputs ép kiểu chặt chẽ theo Pydantic Schema."""
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")
        try:
            resp = self._client.models.generate_content(
                model=self.model_id,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                    temperature=temperature,
                ),
            )
        except Exception as exc:
            err_msg = str(exc)
            if "no longer available" in err_msg or "404" in err_msg:
                self.model_id = "gemini-3.5-flash-lite"
                resp = self._client.models.generate_content(
                    model="gemini-3.5-flash-lite",
                    contents=user_prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        response_mime_type="application/json",
                        response_schema=response_schema,
                        temperature=temperature,
                    ),
                )
            else:
                raise
        return response_schema.model_validate_json(resp.text)


# Khởi tạo singleton gateway
gateway = GeminiProductionGateway()
