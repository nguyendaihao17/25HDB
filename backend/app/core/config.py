"""
Cấu hình hệ thống VIETBIZ GENESIS.
Quản lý biến môi trường, API Key bảo mật, Model ID và giới hạn ngân sách.
"""

import os
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class ProviderStatus(str, Enum):
    UNCONFIGURED = "unconfigured"
    CONFIGURED = "configured"
    VERIFIED = "verified"
    RATE_LIMITED = "rate_limited"
    MISCONFIGURED = "misconfigured"


class Settings(BaseModel):
    app_name: str = "VIETBIZ GENESIS API"
    app_version: str = "0.2.0"
    environment: str = Field(default_factory=lambda: os.getenv("ENVIRONMENT", "development"))
    
    # Gemini Configuration
    # TUYỆT ĐỐI KHÔNG hardcode API Key trong mã nguồn
    gemini_api_key: Optional[str] = Field(default_factory=lambda: os.getenv("GEMINI_API_KEY"))
    gemini_model_id: str = Field(default_factory=lambda: os.getenv("GEMINI_MODEL_ID", "gemini-3.8-flash"))
    
    # Quota & Spending Guard
    workspace_spending_cap_usd: float = Field(
        default_factory=lambda: float(os.getenv("WORKSPACE_SPENDING_CAP_USD", "10.0"))
    )
    request_timeout_seconds: float = 30.0
    max_tool_iterations: int = 5
    
    # Data isolation
    database_url: str = Field(default_factory=lambda: os.getenv("DATABASE_URL", "sqlite:///./vietbiz_data.db"))

    def get_masked_key(self) -> str:
        """Trả về chuỗi che mờ an toàn để hiển thị log hoặc telemetry; không bao giờ lộ key thật."""
        if not self.gemini_api_key:
            return "NOT_CONFIGURED"
        if len(self.gemini_api_key) <= 8:
            return "***"
        return f"{self.gemini_api_key[:4]}...{self.gemini_api_key[-4:]}"

    @property
    def initial_provider_status(self) -> ProviderStatus:
        if not self.gemini_api_key or not self.gemini_api_key.strip():
            return ProviderStatus.UNCONFIGURED
        return ProviderStatus.CONFIGURED


settings = Settings()
