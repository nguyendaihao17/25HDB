"""
Adapter kết nối Google Gemini API chính thức (Google GenAI SDK)
Thực thi các nguyên tắc từ Đặc tả v0.1 và Đánh giá kỹ thuật v0.2:
- Backend-only: Key chỉ lưu phía máy chủ, không bao giờ lộ xuống UI.
- Quản lý trạng thái kết nối: unconfigured, configured, verified, rate_limited, auth_error, service_error, misconfigured.
- Nạp System Prompt v0.2 chuẩn hóa.
- Hỗ trợ tạo Embeddings văn bản (text-embedding-004).
- Truy xuất RAG có bằng chứng và trích dẫn thật (citation) gắn với chunk/page_number.
- Nếu thiếu dữ kiện: Trả về trạng thái DATA_INCOMPLETE và hỏi tối đa 3 câu ngắn.
- Cho phép gọi đúng 6 công cụ trong Allowlist (chỉ đọc & tính toán).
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
        self.embedding_model_id = settings.gemini_embedding_model_id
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
            elif "401" in err_msg or "403" in err_msg or "API_KEY_INVALID" in err_msg:
                self.provider_status = ProviderStatus.AUTH_ERROR
                return {
                    "status": self.provider_status,
                    "verified": False,
                    "message": f"Lỗi xác thực API Key: {err_msg}",
                }
            self.provider_status = ProviderStatus.SERVICE_ERROR
            return {
                "status": self.provider_status,
                "verified": False,
                "message": f"Lỗi dịch vụ Gemini: {err_msg}",
            }

    def embed_text(self, text: str) -> Optional[List[float]]:
        """Sinh vector embedding bằng Gemini API nếu kết nối sẵn sàng."""
        if self.provider_status != ProviderStatus.VERIFIED or not self.client:
            return None
        try:
            resp = self.client.models.embed_content(
                model=self.embedding_model_id,
                contents=text,
            )
            if hasattr(resp, "embeddings") and resp.embeddings:
                return resp.embeddings[0].values
            elif hasattr(resp, "embedding") and resp.embedding:
                return resp.embedding.values
        except Exception as e:
            logger.warning(f"Lỗi khi gọi embedding Gemini: {e}")
        return None

    # =========================================================================
    # DANH MỤC ALLOWLIST 6 CÔNG CỤ (CHỈ ĐỌC & TÍNH TOÁN)
    # =========================================================================

    def execute_allowlisted_tool(
        self,
        tool_name: str,
        tool_args: Dict[str, Any],
        workspace_id: str
    ) -> Dict[str, Any]:
        """Thực thi công cụ trên server-side. Chỉ cho phép các công cụ trong Allowlist."""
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
    # RAG ANSWER GENERATION VỚI BẰNG CHỨNG XÁC THỰC
    # =========================================================================

    def generate_rag_answer(
        self,
        query: str,
        retrieved_chunks: List[Dict[str, Any]],
        workspace_id: str = "default_workspace",
    ) -> Dict[str, Any]:
        """
        Sinh câu trả lời từ các đoạn tài liệu RAG đã được truy xuất.
        Tuân thủ nghiêm ngặt 5 bước phản hồi và trạng thái DATA_INCOMPLETE khi thiếu dữ kiện.
        """
        masked_query = mask_sensitive_pii(query)

        # 1. Nếu không tìm thấy bằng chứng nào đủ dùng trong workspace
        if not retrieved_chunks:
            return {
                "reply": (
                    "**1. Kết luận sơ bộ:**\n"
                    f"Chưa tìm thấy tài liệu hoặc bằng chứng trực tiếp trong workspace cho câu hỏi: '{masked_query}'.\n\n"
                    "**2. Trạng thái dữ liệu:**\n"
                    "DATA_INCOMPLETE (Hệ thống không tự suy diễn hoặc bịa số liệu khi thiếu tài liệu nguồn).\n\n"
                    "**3. Bằng chứng chính và nguồn:**\n"
                    "- Chưa có tài liệu nào trong Data Hub hỗ trợ nhận định này.\n\n"
                    "**4. Phản chứng, hạn chế & giả định:**\n"
                    "- Câu hỏi có thể đề cập đến số liệu nội bộ chưa được tải lên hoặc số liệu ngoài phạm vi quan sát.\n\n"
                    "**5. Việc cần xác minh tiếp theo:**\n"
                    "1. Tải lên tệp báo giá, hợp đồng hoặc báo cáo tài chính liên quan (PDF có chữ, CSV hoặc TXT).\n"
                    "2. Kiểm tra xem tài liệu đã được nạp đúng vào Workspace hiện tại chưa.\n"
                    "3. Đặt câu hỏi cụ thể hơn gắn với mã SKU hoặc mốc thời gian."
                ),
                "data_status": MorphosStatus.DATA_INCOMPLETE,
                "citations": [],
                "model_id": self.model_id if self.client else "deterministic-rag-engine",
            }

        # 2. Xây dựng danh sách trích dẫn (Citations) xác thực từ chunks
        citations = []
        context_parts = []
        for idx, chunk in enumerate(retrieved_chunks):
            c_id = f"REF-{idx+1}"
            doc_name = chunk.get("filename", "Tài liệu nội bộ")
            page = chunk.get("page_number", 1)
            pos = chunk.get("position_snippet", f"Trang {page}")
            snippet = chunk.get("content", "").strip()

            citations.append(EvidenceCitation(
                source_id=c_id,
                title=f"{doc_name} ({pos})",
                url=f"local://workspace/{workspace_id}/documents/{chunk.get('document_id', '')}#page={page}",
                access_date="2026-11-12",
                snippet=snippet[:180] + ("..." if len(snippet) > 180 else ""),
                claim_supported=f"Bằng chứng trích xuất từ {doc_name}",
            ))
            context_parts.append(f"[{c_id}] (Nguồn: {doc_name}, {pos}):\n{snippet}")

        context_text = "\n\n".join(context_parts)
        wrapped_context = wrap_untrusted_data(context_text, label="TÀI_LIỆU_TRUY_XUẤT_ĐƯỢC")

        # 3. Nếu chưa kết nối Gemini hoặc lỗi key -> Trả lời xác định tổng hợp từ bằng chứng thật
        if self.provider_status != ProviderStatus.VERIFIED or not self.client:
            reply_lines = [
                "**1. Kết luận sơ bộ:**",
                f"Đã truy xuất {len(retrieved_chunks)} đoạn bằng chứng xác thực từ tài liệu trong workspace cho truy vấn: '{masked_query}'.",
                "",
                "**2. Trạng thái dữ liệu:**",
                "CONDITIONAL (Dữ liệu được trích xuất từ tài liệu đã nạp; cần người dùng kiểm tra lại tính cập nhật).",
                "",
                "**3. Bằng chứng chính và nguồn:**",
            ]
            for c in citations:
                reply_lines.append(f"- **{c.title}**: \"{c.snippet}\"")
            reply_lines.extend([
                "",
                "**4. Phản chứng, hạn chế & giả định:**",
                "- Nội dung phản ánh đúng dữ kiện tại thời điểm tài liệu được tạo; chưa tính các biến động giá nguyên vật liệu mới nhất.",
                "",
                "**5. Việc cần xác minh tiếp theo:**",
                "1. Đối chiếu đoạn trích dẫn trên với bản gốc hợp đồng hoặc báo giá.",
                "2. Xác nhận đơn giá và MOQ với nhà cung cấp trước khi nạp vào MORPHOS.",
                "3. Kiểm tra hạn hiệu lực báo giá."
            ])
            return {
                "reply": "\n".join(reply_lines),
                "data_status": MorphosStatus.CONDITIONAL,
                "citations": citations,
                "model_id": "rag-fallback-engine",
            }

        # 4. Khi có kết nối Gemini Verified -> Gọi Gemini sinh câu trả lời bám sát ngữ cảnh
        try:
            from google.genai import types
            prompt = (
                f"Câu hỏi của người dùng: {masked_query}\n\n"
                f"Ngữ cảnh bằng chứng được truy xuất:\n{wrapped_context}\n\n"
                f"Hãy trả lời câu hỏi dựa HOÀN TOÀN vào các bằng chứng trên, tuân thủ đúng cấu trúc 5 bước trong system prompt. "
                f"Gắn đúng mã trích dẫn [REF-x] cạnh các nhận định."
            )
            config = types.GenerateContentConfig(
                system_instruction=VIETBIZ_GENESIS_SYSTEM_PROMPT,
                temperature=0.2,
            )
            response = self.client.models.generate_content(
                model=self.model_id,
                contents=prompt,
                config=config,
            )
            self.current_spent_usd += 0.0005

            return {
                "reply": response.text or "Không nhận được phản hồi từ mô hình.",
                "data_status": MorphosStatus.CONDITIONAL,
                "citations": citations,
                "model_id": self.model_id,
            }
        except Exception as e:
            logger.error(f"Lỗi gọi Gemini trong RAG: {e}")
            return {
                "reply": f"Lỗi tạm thời khi kết nối Gemini API ({str(e)}). Dưới đây là bằng chứng thô đã truy xuất được từ kho dữ liệu.",
                "data_status": MorphosStatus.DATA_INCOMPLETE,
                "citations": citations,
                "model_id": self.model_id,
            }

    # =========================================================================
    # ĐIỀU PHỐI HỘI THOẠI COPILOT CHUNG
    # =========================================================================

    def run_copilot_turn(
        self,
        messages: List[Dict[str, str]],
        workspace_id: str = "default_workspace",
        enable_web_grounding: bool = False,
    ) -> Dict[str, Any]:
        """Thực hiện lượt hỏi đáp chung, có kiểm tra ngân sách và trích xuất nguồn."""
        if self.current_spent_usd >= settings.workspace_spending_cap_usd:
            return {
                "reply": "Hệ thống đã đạt giới hạn ngân sách AI tối đa của Workspace trong tháng. Đã chuyển sang chế độ tính toán độc lập.",
                "data_status": MorphosStatus.DATA_INCOMPLETE,
                "tools_executed": [],
                "citations": [],
                "model_id": self.model_id,
            }

        last_user_msg = messages[-1]["content"] if messages else ""
        masked_user_msg = mask_sensitive_pii(last_user_msg)

        # Truy xuất bằng chứng từ Data Hub nội bộ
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

        if self.provider_status != ProviderStatus.VERIFIED or not self.client:
            reply_lines = [
                "**1. Kết luận sơ bộ:**",
                f"Đã tra cứu cơ sở dữ liệu nội bộ Data Hub cho truy vấn: '{masked_user_msg}'.",
                "",
                "**2. Trạng thái dữ liệu:**",
                "DATA_INCOMPLETE (Cần người dùng bổ sung báo giá hoặc số vốn cụ thể để chạy mô hình).",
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
                "- Dữ liệu hiện tại là thống kê vĩ mô, chưa phản ánh báo giá thực tế của đối tác cung cấp.",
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

        try:
            from google.genai import types
            config = types.GenerateContentConfig(
                system_instruction=VIETBIZ_GENESIS_SYSTEM_PROMPT,
                temperature=0.2,
            )
            if enable_web_grounding:
                config.tools = [{"google_search": {}}]

            response = self.client.models.generate_content(
                model=self.model_id,
                contents=masked_user_msg,
                config=config,
            )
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
                "reply": f"Lỗi tạm thời khi kết nối Gemini API ({str(e)}).",
                "data_status": MorphosStatus.DATA_INCOMPLETE,
                "tools_executed": [],
                "citations": [],
                "model_id": self.model_id,
            }


gemini_adapter = GeminiAdapter()
