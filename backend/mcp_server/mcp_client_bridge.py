"""
backend/mcp_server/mcp_client_bridge.py — Cầu nối gọi các công cụ MCP từ Backend/Gemini.
Cho phép kiểm tra trạng thái MCP và thực thi công cụ cục bộ an toàn.
"""

import logging
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)

ALLOWLISTED_TOOLS = [
    "search_market_rag",
    "evaluate_confirmed_morphos_plan",
    "evaluate_niche_4_criteria",
    "search_market_evidence",
    "run_confirmed_morphos_simulation",
    "compute_counterfactual_adjustments_tool",
]


class MCPClientBridge:
    """Cầu nối điều phối các công cụ MCP cục bộ trong VIETBIZ GENESIS."""

    def __init__(self):
        self.server_name = "VietBiz-Genesis-MCP-Server"
        self.allowlisted_tools = ALLOWLISTED_TOOLS

    def get_status(self) -> Dict[str, Any]:
        """Báo cáo trạng thái máy chủ MCP."""
        return {
            "status": "ready",
            "server_name": self.server_name,
            "allowlisted_tools": self.allowlisted_tools,
            "transport": "in-process / fastmcp",
            "message": "MCP Server nội bộ sẵn sàng điều phối các công cụ an toàn.",
        }

    def execute_tool(
        self,
        tool_name: str,
        arguments: Dict[str, Any],
        workspace_id: Optional[str] = None,
        auth_token: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Thực thi công cụ MCP theo allowlist an toàn."""
        if tool_name not in self.allowlisted_tools:
            raise PermissionError(
                f"Công cụ '{tool_name}' không nằm trong Allowlist an toàn của VIETBIZ GENESIS."
            )

        from backend.mcp_server.server import (
            search_market_rag,
            evaluate_confirmed_morphos_plan,
            evaluate_niche_4_criteria,
            search_market_evidence,
            run_confirmed_morphos_simulation,
            compute_counterfactual_adjustments_tool,
        )

        effective_workspace = workspace_id if workspace_id is not None else arguments.get("workspace_id")
        effective_token = auth_token if auth_token is not None else arguments.get("auth_token")

        if tool_name == "search_market_rag":
            return search_market_rag(
                query=arguments.get("query", ""),
                version_id=arguments.get("version_id", "v1.0-production"),
                top_k=arguments.get("top_k", 5),
                workspace_id=effective_workspace,
                auth_token=effective_token,
            )
        elif tool_name == "evaluate_confirmed_morphos_plan":
            return evaluate_confirmed_morphos_plan(
                quote_id=arguments.get("quote_id", ""),
                sku=arguments.get("sku", ""),
                quantity=arguments.get("quantity", 0),
                moq=arguments.get("moq", 0),
                unit_price_vnd=arguments.get("unit_price_vnd", 0),
                quote_valid_until_day=arguments.get("quote_valid_until_day", 0),
                initial_cash_vnd=arguments.get("initial_cash_vnd", 0),
                payment_schedule=arguments.get("payment_schedule", []),
                expected_inflows=arguments.get("expected_inflows", []),
                spot_total_price_vnd=arguments.get("spot_total_price_vnd", 0),
                workspace_id=effective_workspace,
                auth_token=effective_token,
            )
        elif tool_name == "evaluate_niche_4_criteria":
            return evaluate_niche_4_criteria(
                candidate_data=arguments.get("candidate_data", {})
            )
        elif tool_name == "search_market_evidence":
            return search_market_evidence(
                query=arguments.get("query", ""),
                workspace_id=effective_workspace,
                auth_token=effective_token,
            )
        elif tool_name == "run_confirmed_morphos_simulation":
            plan_data = dict(arguments.get("plan_data", {}))
            if workspace_id is not None:
                plan_data["workspace_id"] = workspace_id
            return run_confirmed_morphos_simulation(
                plan_data=plan_data,
                auth_token=effective_token,
            )
        elif tool_name == "compute_counterfactual_adjustments_tool":
            plan = arguments.get("plan_data")
            if plan is None:
                plan = {k: v for k, v in arguments.items() if k not in {"morphos_result", "auth_token"}}
            else:
                plan = dict(plan)
            if workspace_id is not None:
                plan["workspace_id"] = workspace_id
            return compute_counterfactual_adjustments_tool(
                plan_data=plan,
                morphos_result=arguments.get("morphos_result"),
                auth_token=effective_token,
            )
        else:
            raise ValueError(f"Công cụ chưa được ánh xạ: {tool_name}")


mcp_bridge = MCPClientBridge()
