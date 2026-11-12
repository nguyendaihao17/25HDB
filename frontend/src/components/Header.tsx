import React from 'react';
import { ProviderStatus, McpStatus, Workspace } from '../types';

interface Props {
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  onSelectWorkspace: (ws: Workspace) => void;
  providerStatus: ProviderStatus | null;
  mcpStatus: McpStatus | null;
  onVerifyProvider: () => void;
  isVerifying: boolean;
}

export const Header: React.FC<Props> = ({
  workspaces,
  currentWorkspace,
  onSelectWorkspace,
  providerStatus,
  mcpStatus,
  onVerifyProvider,
  isVerifying,
}) => {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
        {/* Logo and Tagline */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-600 to-emerald-700 flex items-center justify-center text-white font-bold text-lg shadow-sm">
            VG
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">VIETBIZ GENESIS</h1>
              <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                v0.2 Beta
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Trợ lý Quyết định TMĐT Việt Nam • Gemini RAG & MORPHOS Engine
            </p>
          </div>
        </div>

        {/* Status Indicators & Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Workspace Selector */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <span className="text-xs text-slate-500 font-medium">Workspace:</span>
            <select
              className="text-xs bg-transparent text-slate-800 font-semibold focus:outline-none cursor-pointer"
              value={currentWorkspace?.id || ''}
              onChange={(e) => {
                const found = workspaces.find((w) => w.id === e.target.value);
                if (found) onSelectWorkspace(found);
              }}
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          {/* Gemini Provider Badge */}
          <div className="flex items-center gap-2">
            {providerStatus?.status === 'verified' ? (
              <span className="inline-flex items-center gap-1.5 text-xs bg-emerald-50 text-emerald-700 font-medium px-2.5 py-1 rounded-full border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Gemini: Đã kiểm chứng ({providerStatus.active_model})
              </span>
            ) : providerStatus?.configured ? (
              <button
                onClick={onVerifyProvider}
                disabled={isVerifying}
                title="Nhấn để thực hiện live probe kiểm tra kết nối"
                className="inline-flex items-center gap-1.5 text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 font-medium px-2.5 py-1 rounded-full border border-amber-200 transition-colors cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                {isVerifying ? 'Đang kiểm tra...' : 'Gemini: Cần kiểm chứng'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs bg-slate-100 text-slate-600 font-medium px-2.5 py-1 rounded-full border border-slate-200">
                <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                Gemini: Chưa cấu hình key
              </span>
            )}
          </div>

          {/* MCP Status Badge */}
          <div>
            <span
              title="Giao thức Model Context Protocol quản lý công cụ backend"
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${
                mcpStatus?.mcp_connected
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-slate-50 text-slate-500 border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  mcpStatus?.mcp_connected ? 'bg-blue-500' : 'bg-slate-400'
                }`}
              ></span>
              {mcpStatus?.status || 'MCP: Chưa kết nối'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
