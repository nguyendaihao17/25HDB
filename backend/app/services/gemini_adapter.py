"""
Adapter kết nối Google Gemini API chính thức (Google GenAI SDK)
Thực thi các nguyên tắc từ Đặc tả v0.1 và Đánh giá kỹ thuật v0.2:
- Backend-only: Key chỉ lưu phía máy chủ, không bao giờ lộ xuống UI.
- Quản lý 5 trạng thái kết nối: unconfigured, configured, verified, rate_limited, misconfigured.
- Nạp System Prompt v0.2 chuẩn hóa.
- Cho phép gọi đúng 6 công cụ trong Allowlist (chỉ đọc & tính toán, không có công cụ ghi).
- Google Search Grounding có trích dẫn nguồn (citation) phân lập.
- Cơ chế bảo vệ ngân sách (Spending Cap Guard).
"""

import logging
from typing import Dict, List, Optional, Any
from backend.app.core.config import settings, ProviderStatus
from backend.app.core.prompts import VIETBIZ_GENESIS_SYSTEM_PROMPT
from backend.app.core.security import mask_sensitive_pii, wrap_untrusted_data
from backend.app.models.schemas import EvidenceCitation, MorphosStatus
from backend.app.services.data_hub_service import data_hub
from backend.app.services.quote_service import extract_quote_fields_rule_based
from backend.app.engine.niche_screener import score_niche_candidate
from backend.app.engine.morphos import evaluate_morphos

logger = logging.getLogger(__name__)


class GeminiAdapter:
    def __init__(self):
        self.model_id = settings.gemini_model_id
        self.provider_status: ProviderStatus = settings.initial_provider_status
        self.current_spent_usd: float = 0.0
        self.client = None
        self._init_client()

    def _init_client(self) -> None:
        """Khởi tạo Google GenAI Client nếu có API key."""
        if settings.gemini_api_key and settings.gemini_api_key.strip():
            try:
                from google import genai
                self.client = genai.Client(api_key=settings.gemini_api_key)
                self.provider_status = ProviderStatus.CONFIGURED
            except Exception as e:
                logger.error(f"Lỗi khởi tạo Google GenAI Client: {e}")
                self.provider_status = ProviderStatus.MISCONFIGURED
        else:
            self.provider_status = ProviderStatus.UNCONFIGURED

    def verify_connection(self) -> Dict[str, Any]:
        """Kiểm tra thực tế kết nối, model và quota tới Gemini API."""
        if not self.client or not settings.gemini_api_key:
            self.provider_status = ProviderStatus.UNCONFIGURED
            return {
                "status": self.provider_status,
                "verified": False,
                "message": "Chưa cấu hình GEMINI_API_KEY phía backend.",
            }

        try:
            # Gửi một probe prompt nhỏ để xác minh kết nối và hạn mức quota
            response = self.client.models.generate_content(
                model=self.model_id,
                contents="Ping",
            )
            if response and response.text:
                self.provider_status = ProviderStatus.VERIFIED
                return {
                    "status": self.provider_status,
                    "verified": True,
                    "model_id": self.model_id,
                    "message": "Kết nối Gemini API thành công và đã được xác thực.",
                }
        except Exception as e:
            err_msg = str(e)
            if "429" in err_msg or "RESOURCE_EXHAUSTED" in err_msg:
                self.provider_status = ProviderStatus.RATE_LIMITED
                return {
                    "status": self.provider_status,
                    "verified": False,
                    "message": "Gemini API đã chạm hạn mức quota (429 Rate Limited).",
                }
            self.provider_status = ProviderStatus.MISCONFIGURED
            return {
                "status": self.provider_status,
                "verified": False,
                "message": f"Lỗi xác thực hoặc model không hợp lệ: {err_msg}",
            }

    # =========================================================================
    # DANH MỤC ALLOWLIST 6 CÔNG CỤ (CHỈ ĐỌC & TÍNH TOÁN)
    # =========================================================================

    def execute_allowlisted_tool(
        self,
        tool_name: str,
        tool_args: Dict[str, Any],
        workspace_id: str
    ) -> Dict[str, Any]:
        """
        Thực thi công cụ trên server-side.
        Tuyệt đối chỉ thực thi các công cụ nằm trong danh mục Allowlist được phê duyệt.
        """
        if tool_name == "search_market_evidence":
            query = tool_args.get("query", "")
            records = data_hub.search(workspace_id=workspace_id, query=query)
            return {
                "tool": tool_name,
                "query": query,
                "records_found": len(records),
                "data": [r.model_dump() for r in records],
            }

        elif tool_name == "search_workspace_data":
            query = tool_args.get("query", "")
            version = tool_args.get("version_id", "v1.0-grounded-2026")
            records = data_hub.search(workspace_id=workspace_id, query=query, version_id=version)
            return {
                "tool": tool_name,
                "workspace_id": workspace_id,
                "records": [r.model_dump() for r in records],
            }

        elif tool_name == "analyze_hypothesis":
            from backend.app.models.schemas import NicheCandidateInput
            cand_input = NicheCandidateInput(**tool_args.get("candidate_data", {}))
            score_res = score_niche_candidate(cand_input)
            return {
                "tool": tool_name,
                "result": score_res.model_dump(),
            }

        elif tool_name == "extract_quote_fields":
            raw_text = tool_args.get("raw_text", "")
            extracted = extract_quote_fields_rule_based(raw_text)
            return {
                "tool": tool_name,
                "result": extracted.model_dump(),
            }

        elif tool_name == "evaluate_purchase_plan":
            from backend.app.models.schemas import MorphosEvaluationRequest
            # Chỉ nhận đầu vào đã xác nhận
            plan_req = MorphosEvaluationRequest(**tool_args.get("plan_data", {}))
            eval_res = evaluate_morphos(plan_req)
            return {
                "tool": tool_name,
                "result": eval_res.model_dump(),
            }

        elif tool_name == "compare_scenarios":
            from backend.app.models.schemas import MorphosEvaluationRequest
            base_plan = MorphosEvaluationRequest(**tool_args.get("base_plan_data", {}))
            stress_plan = MorphosEvaluationRequest(**tool_args.get("stress_plan_data", {}))
            base_res = evaluate_morphos(base_plan)
            stress_res = evaluate_morphos(stress_plan)
            return {
                "tool": tool_name,
                "base_scenario": base_res.model_dump(),
                "stress_scenario": stress_res.model_dump(),
            }

        else:
            raise PermissionError(f"Cố gắng gọi công cụ nằm ngoài Allowlist: '{tool_name}' bị từ chối.")

    # =========================================================================
    # ĐIỀU PHỐI HỘI THOẠI COPILOT
    # =========================================================================

    def run_copilot_turn(
        self,
        messages: List[Dict[str, str]],
        workspace_id: str = "default_workspace",
        enable_web_grounding: bool = False,
    ) -> Dict[str, Any]:
        """
        Thực hiện một lượt hỏi đáp theo 5 bước chuẩn hóa của System Prompt.
        Nếu API key chưa được cấu hình hoặc offline -> chuyển sang chế độ Rule-assisted an toàn.
        """
        # Kiểm tra ngân sách
        if self.current_spent_usd >= settings.workspace_spending_cap_usd:
            return {
                "reply": "Hệ thống đã đạt giới hạn ngân sách AI tối đa của Workspace trong tháng. Đã chuyển sang chế độ nhập liệu và tính toán bằng Động cơ toán học thuần túy.",
                "data_status": MorphosStatus.DATA_INCOMPLETE,
                "tools_executed": [],
                "citations": [],
                "model_id": self.model_id,
            }

        last_user_msg = messages[-1]["content"] if messages else ""
        masked_user_msg = mask_sensitive_pii(last_user_msg)

        # Nếu chưa kết nối Gemini hoặc lỗi key -> Trả lời có cấu trúc và dẫn chiếu trực tiếp dữ liệu Data Hub
        if self.provider_status != ProviderStatus.VERIFIED or not self.client:
            records = data_hub.search(workspace_id=workspace_id, query=masked_user_msg)
            citations = [
                EvidenceCitation(
                    source_id=r.record_id,
                    title=r.topic,
                    url=r.source_url,
                    access_date=r.source_date,
                    snippet=f"{r.metric}: {r.value} {r.unit}",
                    claim_supported=r.topic,
                ) for r in records[:3]
            ]
            
            # Format trả lời chuẩn 5 bước của System Prompt
            reply_lines = [
                "**1. Kết luận sơ bộ:**",
                f"Đã tra cứu cơ sở dữ liệu nội bộ Data Hub cho truy vấn: '{masked_user_msg}'.",
                "",
                "**2. Trạng thái dữ liệu:**",
                "DATA_INCOMPLETE (Hệ thống chạy trên cơ chế đối chiếu nguồn nội bộ; cần người dùng cung cấp thêm báo giá hoặc số vốn cụ thể).",
                "",
                "**3. Bằng chứng chính và nguồn:**",
            ]
            if citations:
                for c in citations:
                    reply_lines.append(f"- **{c.title}** ({c.url}, ngày {c.access_date}): {c.snippet}")
            else:
                reply_lines.append("- Chưa tìm thấy bằng chứng trực tiếp trong Data Hub nội bộ.")

            reply_lines.extend([
                "",
                "**4. Phản chứng, hạn chế & giả định:**",
                "- Dữ liệu hiện tại là thống kê tham chiếu vĩ mô/ngành, chưa phản ánh báo giá thực tế của đối tác cung cấp.",
                "",
                "**5. Việc cần xác minh tiếp theo:**",
                "1. Nhập hoặc tải lên văn bản báo giá từ nhà cung cấp (bao gồm SKU, MOQ và đơn giá).",
                "2. Xác nhận vốn lưu động ban đầu sẵn có của doanh nghiệp.",
                "3. Kiểm tra các điều khoản chiết khấu hoặc chi phí vận chuyển phát sinh."
            ])

            return {
                "reply": "\n".join(reply_lines),
                "data_status": MorphosStatus.DATA_INCOMPLETE,
                "tools_executed": ["search_workspace_data"],
                "citations": citations,
                "model_id": "rule-assisted-fallback",
            }

        # Nếu có client và đã verified -> Gọi Gemini với System Prompt
        try:
            from google.genai import types
            config = types.GenerateContentConfig(
                system_instruction=VIETBIZ_GENESIS_SYSTEM_PROMPT,
                temperature=0.2,
            )
            # Nếu người dùng chủ động bật Search Grounding
            if enable_web_grounding:
                config.tools = [{"google_search": {}}]

            response = self.client.models.generate_content(
                model=self.model_id,
                contents=masked_user_msg,
                config=config,
            )
            
            # Ước tính chi phí sơ bộ
            self.current_spent_usd += 0.0005

            citations: List[EvidenceCitation] = []
            if hasattr(response, "candidates") and response.candidates:
                cand = response.candidates[0]
                if hasattr(cand, "grounding_metadata") and cand.grounding_metadata:
                    gm = cand.grounding_metadata
                    if hasattr(gm, "grounding_chunks") and gm.grounding_chunks:
                        for idx, chunk in enumerate(gm.grounding_chunks):
                            if hasattr(chunk, "web") and chunk.web:
                                citations.append(EvidenceCitation(
                                    source_id=f"WEB-{idx+1}",
                                    title=chunk.web.title or "Nguồn tìm kiếm Google",
                                    url=chunk.web.uri or "",
                                    access_date="2026-11-12",
                                    snippet=chunk.web.title or "",
                                    claim_supported="Nghiên cứu thị trường công khai",
                                ))

            return {
                "reply": response.text or "Không có phản hồi từ mô hình.",
                "data_status": MorphosStatus.DATA_INCOMPLETE,
                "tools_executed": ["google_search_grounding"] if enable_web_grounding else [],
                "citations": citations,
                "model_id": self.model_id,
            }

        except Exception as e:
            logger.error(f"Lỗi khi gọi Gemini API: {e}")
            return {
                "reply": f"Lỗi tạm thời khi kết nối Gemini API ({str(e)}). Vui lòng thử lại hoặc sử dụng công cụ tính toán MORPHOS độc lập.",
                "data_status": MorphosStatus.DATA_INCOMPLETE,
                "tools_executed": [],
                "citations": [],
                "model_id": self.model_id,
            }


gemini_adapter = GeminiAdapter()
