import os
import re
import time
import random
import hashlib
from collections import OrderedDict
import numpy as np
from typing import List, Dict, Any, Optional, Type, Tuple, Callable
from pydantic import BaseModel, Field
from google import genai
from google.genai import types, errors
from dotenv import load_dotenv

from backend.config import (
    DEFAULT_GENERATION_MODEL,
    DEFAULT_EMBEDDING_MODEL,
    SHUTDOWN_OR_DEPRECATED_MODELS,
    resolve_safe_model_id,
    redact_api_key,
)

load_dotenv()


def _is_not_found_error(exc: Exception) -> bool:
    """Kiểm tra lỗi NOT_FOUND (HTTP 404) theo kiểu lỗi thay vì quét chuỗi."""
    if isinstance(exc, errors.APIError) and exc.code == 404:
        return True
    if getattr(exc, "code", None) == 404 or getattr(exc, "status_code", None) == 404:
        return True
    return False


def _is_transient_error(exc: Exception) -> bool:
    """Kiểm tra lỗi Rate Limit (429) hoặc Service Unavailable / Server Error (503)."""
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    if code in (429, 503):
        return True
    err_str = str(exc).lower()
    if any(k in err_str for k in ["429", "rate limit", "quota", "resource_exhausted", "resourceexhausted", "503", "unavailable"]):
        return True
    return False


def _execute_with_retry(fn: Callable[..., Any], max_retries: int = 3) -> Any:
    """
    Thực thi hàm gọi Gemini với cơ chế Retry + Exponential Backoff.
    Tối đa 3 lần thử lại, chờ 1s -> 2s -> 4s kèm jitter (0.1s - 0.5s) riêng cho lỗi HTTP 429 và 503.
    """
    delays = [1.0, 2.0, 4.0]
    for attempt in range(max_retries + 1):
        try:
            return fn()
        except Exception as exc:
            if attempt < max_retries and _is_transient_error(exc):
                base_delay = delays[attempt] if attempt < len(delays) else delays[-1]
                jitter = random.uniform(0.1, 0.5)
                time.sleep(base_delay + jitter)
                continue
            raise


class GeminiProductionGateway:
    """Cổng kết nối Gemini thật qua SDK chính thức `google-genai` (Chỉ chạy ở Backend)."""

    def __init__(self) -> None:
        self.api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.model_id = resolve_safe_model_id(os.getenv("GEMINI_MODEL"))
        self.embedding_model_id = DEFAULT_EMBEDDING_MODEL
        self._client: Optional[genai.Client] = None
        self._text_cache: OrderedDict[str, Tuple[float, str]] = OrderedDict()
        self._cache_ttl_seconds: float = 600.0  # 10 phút TTL
        self._max_cache_entries: int = 256
        if self.api_key:
            self._client = genai.Client(api_key=self.api_key)

    def _get_from_cache(self, key: str) -> Optional[str]:
        """Truy xuất bộ nhớ đệm an toàn theo TTL."""
        if key in self._text_cache:
            timestamp, val = self._text_cache[key]
            if time.time() - timestamp < self._cache_ttl_seconds:
                self._text_cache.move_to_end(key)
                return val
            del self._text_cache[key]
        return None

    def _put_to_cache(self, key: str, val: str) -> None:
        """Lưu bộ nhớ đệm an toàn theo LRU."""
        if len(self._text_cache) >= self._max_cache_entries:
            self._text_cache.popitem(last=False)
        self._text_cache[key] = (time.time(), val)

    @property
    def client(self) -> Optional[genai.Client]:
        """Truy cập an toàn tới client Google GenAI."""
        return self._client

    @client.setter
    def client(self, value: Optional[genai.Client]) -> None:
        self._client = value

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
            model_meta = _execute_with_retry(lambda: self._client.models.get(model=self.model_id))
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
        
        resp = _execute_with_retry(
            lambda: self._client.models.embed_content(
                model=self.embedding_model_id,
                contents=texts,
                config=types.EmbedContentConfig(
                    task_type=task_type,
                    output_dimensionality=768,
                ),
            )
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
        """Sinh hội thoại đa lượt (multi-turn chat) với Gemini kèm retry và fallback."""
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

        def _call_generate(model_name: str):
            return self._client.models.generate_content(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=temperature,
                ),
            )

        try:
            resp = _execute_with_retry(lambda: _call_generate(self.model_id))
        except Exception as exc:
            if _is_not_found_error(exc):
                fallback_model = SHUTDOWN_OR_DEPRECATED_MODELS.get(self.model_id, "gemini-3.5-flash-lite")
                if fallback_model == self.model_id:
                    fallback_model = "gemini-3.5-flash-lite"
                resp = _execute_with_retry(lambda: _call_generate(fallback_model))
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
        """Gọi Gemini với Structured Outputs ép kiểu chặt chẽ theo Pydantic Schema kèm retry."""
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")

        def _call_generate_structured(model_name: str):
            return self._client.models.generate_content(
                model=model_name,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                    temperature=temperature,
                ),
            )

        try:
            resp = _execute_with_retry(lambda: _call_generate_structured(self.model_id))
        except Exception as exc:
            if _is_not_found_error(exc):
                fallback_model = SHUTDOWN_OR_DEPRECATED_MODELS.get(self.model_id, "gemini-3.5-flash-lite")
                if fallback_model == self.model_id:
                    fallback_model = "gemini-3.5-flash-lite"
                resp = _execute_with_retry(lambda: _call_generate_structured(fallback_model))
            else:
                raise
        if not resp or resp.text is None:
            raise ValueError("Gemini trả về phản hồi rỗng hoặc bị chặn (resp.text is None).")
        return response_schema.model_validate_json(resp.text)

    def generate_structured_multimodal(
        self,
        image_bytes: bytes,
        mime_type: str,
        system_instruction: str,
        user_prompt: str,
        response_schema: Type[BaseModel],
        temperature: float = 0.0,
    ) -> BaseModel:
        """Gọi Gemini Multimodal Structured Outputs với ảnh (bytes) và schema Pydantic kèm retry."""
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")
        
        image_part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
        contents = [image_part, user_prompt]
        
        def _call_multimodal(model_name: str):
            return self._client.models.generate_content(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                    temperature=temperature,
                ),
            )

        try:
            resp = _execute_with_retry(lambda: _call_multimodal(self.model_id))
        except Exception as exc:
            if _is_not_found_error(exc):
                fallback_model = SHUTDOWN_OR_DEPRECATED_MODELS.get(self.model_id, "gemini-3.5-flash-lite")
                if fallback_model == self.model_id:
                    fallback_model = "gemini-3.5-flash-lite"
                resp = _execute_with_retry(lambda: _call_multimodal(fallback_model))
            else:
                raise
        if not resp or resp.text is None:
            raise ValueError("Gemini trả về phản hồi rỗng hoặc bị chặn (resp.text is None).")
        return response_schema.model_validate_json(resp.text)

    def generate_multimodal_text(
        self,
        media_bytes: bytes,
        mime_type: str,
        prompt: str = "Hãy trích xuất toàn bộ văn bản và nội dung bảng biểu từ tài liệu này một cách chính xác, giữ nguyên cấu trúc.",
        system_instruction: Optional[str] = "Bạn là trợ lý AI chuyên nhận dạng văn bản (OCR) và trích xuất nội dung từ hình ảnh và tài liệu scan.",
        temperature: float = 0.0,
    ) -> str:
        """Trích xuất văn bản từ hình ảnh hoặc PDF scan qua Gemini Multimodal kèm retry."""
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")

        media_part = types.Part.from_bytes(data=media_bytes, mime_type=mime_type)
        contents = [media_part, prompt]
        config = types.GenerateContentConfig(temperature=temperature)
        if system_instruction:
            config.system_instruction = system_instruction

        def _call_multimodal_text(model_name: str):
            return self._client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )

        try:
            resp = _execute_with_retry(lambda: _call_multimodal_text(self.model_id))
        except Exception as exc:
            if _is_not_found_error(exc):
                fallback_model = SHUTDOWN_OR_DEPRECATED_MODELS.get(self.model_id, "gemini-3.5-flash-lite")
                if fallback_model == self.model_id:
                    fallback_model = "gemini-3.5-flash-lite"
                resp = _execute_with_retry(lambda: _call_multimodal_text(fallback_model))
            else:
                raise
        return redact_api_key(resp.text or "")

    def generate_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: float = 0.2,
    ) -> str:
        """Sinh văn bản đơn lượt qua Gemini client chính thức (an toàn, che mờ key, LRU/TTL cache kèm retry)."""
        cache_key = None
        if temperature <= 0.2:
            cache_raw = f"{self.model_id}:{system_instruction or ''}:{prompt}".encode("utf-8")
            cache_key = hashlib.sha256(cache_raw).hexdigest()
            cached_val = self._get_from_cache(cache_key)
            if cached_val is not None:
                return cached_val

        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")
        config = types.GenerateContentConfig(
            temperature=temperature,
        )
        if system_instruction:
            config.system_instruction = system_instruction

        def _call_generate_text(model_name: str):
            return self._client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=config,
            )

        try:
            resp = _execute_with_retry(lambda: _call_generate_text(self.model_id))
        except Exception as exc:
            if _is_not_found_error(exc):
                fallback_model = SHUTDOWN_OR_DEPRECATED_MODELS.get(self.model_id, "gemini-3.5-flash-lite")
                if fallback_model == self.model_id:
                    fallback_model = "gemini-3.5-flash-lite"
                resp = _execute_with_retry(lambda: _call_generate_text(fallback_model))
            else:
                raise
        result_text = redact_api_key(resp.text or "")
        if cache_key and result_text:
            self._put_to_cache(cache_key, result_text)
        return result_text


# Khởi tạo singleton gateway
gateway = GeminiProductionGateway()
