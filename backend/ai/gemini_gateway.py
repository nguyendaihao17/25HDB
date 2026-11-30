import os
import re
import time
import random
import hashlib
import logging
import threading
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
logger = logging.getLogger(__name__)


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
        self._cache_lock = threading.Lock()
        self._cache_ttl_seconds: float = 600.0  # 10 phút TTL
        self._max_cache_entries: int = 256
        self._health_lock = threading.Lock()
        self._health_cache_key: Optional[Tuple[str, str, int]] = None
        self._health_cache_ts: float = 0.0
        self._health_cache_val: Optional[Dict[str, Any]] = None
        self._health_cache_ttl_seconds: float = 30.0
        self._health_error_ttl_seconds: float = 5.0
        if self.api_key:
            self._client = self._build_client(self.api_key)

    @staticmethod
    def _build_client(api_key: str) -> genai.Client:
        try:
            return genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(timeout=30_000),
            )
        except Exception:
            return genai.Client(api_key=api_key)

    def _get_from_cache(self, key: str) -> Optional[str]:
        """Truy xuất bộ nhớ đệm an toàn luồng (thread-safe) theo TTL."""
        with self._cache_lock:
            if key in self._text_cache:
                timestamp, val = self._text_cache[key]
                if time.time() - timestamp < self._cache_ttl_seconds:
                    self._text_cache.move_to_end(key)
                    return val
                del self._text_cache[key]
            return None

    def _put_to_cache(self, key: str, val: str) -> None:
        """Lưu bộ nhớ đệm an toàn luồng (thread-safe) theo LRU."""
        with self._cache_lock:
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

    def reset_health_cache(self) -> None:
        """Xóa bộ nhớ đệm kiểm tra kết nối Gemini."""
        with self._health_lock:
            self._health_cache_key = None
            self._health_cache_ts = 0.0
            self._health_cache_val = None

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
        cache_key = (self.api_key, self.model_id, id(self._client))
        with self._health_lock:
            if self._health_cache_val is not None and self._health_cache_key == cache_key:
                ttl = (
                    self._health_cache_ttl_seconds
                    if self._health_cache_val.get("state") == "CONNECTION_VERIFIED"
                    else self._health_error_ttl_seconds
                )
                if time.monotonic() - self._health_cache_ts < ttl:
                    return dict(self._health_cache_val)
            try:
                model_meta = _execute_with_retry(
                    lambda: self._client.models.get(model=self.model_id),
                    max_retries=1,
                )
                result = {
                    "state": "CONNECTION_VERIFIED",
                    "ready": True,
                    "model_id": self.model_id,
                    "display_name": getattr(model_meta, "display_name", self.model_id),
                    "message_vi": f"Đã xác minh kết nối trực tiếp tới Google Gemini ({self.model_id}).",
                }
            except Exception as exc:
                result = {
                    "state": "CONNECTION_ERROR",
                    "ready": False,
                    "model_id": self.model_id,
                    "message_vi": f"Kết nối Gemini thất bại: {redact_api_key(str(exc))}",
                }
            self._health_cache_key = cache_key
            self._health_cache_ts = time.monotonic()
            self._health_cache_val = result
            return dict(result)

    def embed_texts(self, texts: List[str], task_type: str = "RETRIEVAL_DOCUMENT") -> List[List[float]]:
        """Sinh vector nhúng thật bằng `gemini-embedding-001` (768 chiều, chuẩn hóa L2), tự chia batch ≤ 100."""
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")
        if not texts:
            return []

        vectors: List[List[float]] = []
        batch_size = 100
        for start in range(0, len(texts), batch_size):
            batch = texts[start : start + batch_size]
            resp = _execute_with_retry(
                lambda b=batch: self._client.models.embed_content(
                    model=self.embedding_model_id,
                    contents=b,
                    config=types.EmbedContentConfig(
                        task_type=task_type,
                        output_dimensionality=768,
                    ),
                )
            )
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
            self._client = self._build_client(self.api_key)
        else:
            self._client = None
        self.reset_health_cache()
        return self.check_health(verify_live=bool(self.api_key))

    def resolve_model_for_tier(self, model_tier: Optional[str] = None) -> str:
        """Chọn model an toàn theo tier (Free/Plus/Pro/Enterprise) và lọc qua SHUTDOWN_OR_DEPRECATED_MODELS."""
        if not model_tier:
            return self.model_id
        tier_norm = str(model_tier).strip().lower()
        if tier_norm in ("", "free", "standard", "vietbiz g1", "g1", "default"):
            return self.model_id
        if tier_norm in ("plus", "vietbiz g2.1", "g2.1", "balanced"):
            candidate = os.getenv("GEMINI_PLUS_MODEL", "").strip() or self.model_id
            return resolve_safe_model_id(candidate)
        if tier_norm in ("pro", "vietbiz g3 pro", "g3 pro", "g3_pro"):
            candidate = os.getenv("GEMINI_PRO_MODEL", "gemini-2.5-pro").strip()
            return resolve_safe_model_id(candidate)
        if tier_norm in ("enterprise", "deep", "ultra", "vietbiz g3 ultra", "g3 ultra", "g3_ultra"):
            candidate = os.getenv("GEMINI_ULTRA_MODEL", "gemini-2.5-pro").strip()
            return resolve_safe_model_id(candidate)
        if tier_norm.startswith("gemini-"):
            return resolve_safe_model_id(tier_norm)
        return self.model_id

    def _call_with_model_fallback(
        self,
        fn_for_model: Callable[[str], Any],
        model_tier: Optional[str] = None,
    ) -> Any:
        """Thực thi gọi Gemini theo tier, tự động fallback về self.model_id / model an toàn nếu gặp HTTP 404."""
        primary_model = self.resolve_model_for_tier(model_tier)
        try:
            return _execute_with_retry(lambda: fn_for_model(primary_model))
        except Exception as exc:
            if not _is_not_found_error(exc):
                raise
            fallback_candidates: List[str] = []
            for cand in (
                self.model_id,
                SHUTDOWN_OR_DEPRECATED_MODELS.get(primary_model),
                SHUTDOWN_OR_DEPRECATED_MODELS.get(self.model_id),
                DEFAULT_GENERATION_MODEL,
                "gemini-3.5-flash-lite",
            ):
                if cand and cand != primary_model and cand not in fallback_candidates:
                    fallback_candidates.append(cand)
            last_exc: Exception = exc
            for fb in fallback_candidates:
                try:
                    return _execute_with_retry(lambda m=fb: fn_for_model(m))
                except Exception as fb_exc:
                    last_exc = fb_exc
                    if not _is_not_found_error(fb_exc):
                        raise
            raise last_exc

    def generate_chat_text(
        self,
        messages: List[Dict[str, str]],
        system_instruction: str,
        temperature: float = 0.4,
        model_tier: Optional[str] = None,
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
                    max_output_tokens=2048,
                ),
            )

        resp = self._call_with_model_fallback(_call_generate, model_tier=model_tier)
        return redact_api_key(resp.text or "")

    def generate_chat_text_stream(
        self,
        messages: List[Dict[str, str]],
        system_instruction: str,
        temperature: float = 0.2,
        model_tier: Optional[str] = None,
    ):
        """Stream phản hồi hội thoại nhiều lượt theo chunk để giảm TTFT."""
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")
        contents = []
        for msg in messages:
            role = "model" if msg.get("role") == "assistant" else "user"
            contents.append(
                types.Content(
                    role=role,
                    parts=[types.Part.from_text(text=msg.get("content", ""))],
                )
            )
        target_model = self.resolve_model_for_tier(model_tier)
        stream = self._client.models.generate_content_stream(
            model=target_model,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=temperature,
                max_output_tokens=2048,
            ),
        )
        for chunk in stream:
            text_part = getattr(chunk, "text", None)
            if text_part:
                yield redact_api_key(text_part)

    def generate_structured(
        self,
        system_instruction: str,
        user_prompt: str,
        response_schema: Type[BaseModel],
        temperature: float = 0.0,
        model_tier: Optional[str] = None,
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
                    max_output_tokens=2048,
                ),
            )

        resp = self._call_with_model_fallback(_call_generate_structured, model_tier=model_tier)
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
        model_tier: Optional[str] = None,
    ) -> BaseModel:
        """Gọi Gemini Multimodal Structured Outputs với ảnh (bytes) và schema Pydantic kèm retry."""
        return self.generate_structured_multimodal_batch(
            media_items=[(image_bytes, mime_type)],
            system_instruction=system_instruction,
            user_prompt=user_prompt,
            response_schema=response_schema,
            temperature=temperature,
            model_tier=model_tier,
        )

    def generate_structured_multimodal_batch(
        self,
        media_items: List[Tuple[bytes, str]],
        system_instruction: str,
        user_prompt: str,
        response_schema: Type[BaseModel],
        temperature: float = 0.0,
        model_tier: Optional[str] = None,
    ) -> BaseModel:
        """Gọi Gemini Multimodal Structured Outputs với danh sách nhiều ảnh hoặc PDF đa trang."""
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")
        valid_items = [(data, mime) for data, mime in media_items if data]
        if not valid_items:
            raise ValueError("Danh sách tệp đa phương thức không được rỗng.")

        parts = [types.Part.from_bytes(data=data, mime_type=mime) for data, mime in valid_items]
        contents = [*parts, user_prompt]

        def _call_multimodal(model_name: str):
            return self._client.models.generate_content(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                    temperature=temperature,
                    max_output_tokens=2048,
                ),
            )

        resp = self._call_with_model_fallback(_call_multimodal, model_tier=model_tier)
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
        model_tier: Optional[str] = None,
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

        resp = self._call_with_model_fallback(_call_multimodal_text, model_tier=model_tier)
        return redact_api_key(resp.text or "")

    def generate_grounded_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: float = 0.2,
        model_tier: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Sinh văn bản có Google Search Grounding có kiểm soát kèm trích xuất URL nguồn.
        Tự động fallback về generate_text thường nếu SDK/model không hỗ trợ GoogleSearch tool.
        """
        if not self._client:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình trên Backend.")

        try:
            search_tool = types.Tool(google_search=types.GoogleSearch())
            config_kwargs: Dict[str, Any] = {
                "temperature": temperature,
                "tools": [search_tool],
            }
            if system_instruction:
                config_kwargs["system_instruction"] = system_instruction
            config = types.GenerateContentConfig(**config_kwargs)

            def _call_grounded(model_name: str):
                return self._client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=config,
                )

            resp = self._call_with_model_fallback(_call_grounded, model_tier=model_tier)
            sources: List[Dict[str, str]] = []
            seen_urls: set[str] = set()
            for cand in getattr(resp, "candidates", None) or []:
                gm = getattr(cand, "grounding_metadata", None)
                if gm is None:
                    continue
                for ch in getattr(gm, "grounding_chunks", None) or []:
                    web = getattr(ch, "web", None) if not isinstance(ch, dict) else ch.get("web")
                    if not web:
                        continue
                    uri = getattr(web, "uri", None) if not isinstance(web, dict) else web.get("uri")
                    title = getattr(web, "title", None) if not isinstance(web, dict) else web.get("title")
                    if uri and uri not in seen_urls:
                        seen_urls.add(uri)
                        sources.append({
                            "title": str(title or uri).strip(),
                            "url": str(uri).strip(),
                        })

            return {
                "text": redact_api_key(resp.text or ""),
                "sources": sources,
                "grounded": True,
            }
        except Exception as exc:
            logger.warning(
                "Google Search Grounding không khả dụng (%s); fallback về generate_text thường.",
                redact_api_key(str(exc)),
            )
            fallback_text = self.generate_text(
                prompt=prompt,
                system_instruction=system_instruction,
                temperature=temperature,
                model_tier=model_tier,
            )
            return {
                "text": fallback_text,
                "sources": [],
                "grounded": False,
            }

    def generate_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: float = 0.2,
        model_tier: Optional[str] = None,
    ) -> str:
        """Sinh văn bản đơn lượt qua Gemini client chính thức (an toàn, che mờ key, LRU/TTL cache kèm retry)."""
        active_model = self.resolve_model_for_tier(model_tier)
        cache_key = None
        if temperature <= 0.2:
            cache_raw = f"{active_model}:{system_instruction or ''}:{prompt}".encode("utf-8")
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

        resp = self._call_with_model_fallback(_call_generate_text, model_tier=model_tier)
        result_text = redact_api_key(resp.text or "")
        if cache_key and result_text:
            self._put_to_cache(cache_key, result_text)
        return result_text


# Khởi tạo singleton gateway
gateway = GeminiProductionGateway()
