import React, { useState, useEffect } from 'react';
import { Workspace, ProviderStatus, McpStatus } from './types';
import { api } from './services/api';
import { Header } from './components/Header';
import { OverviewTab } from './components/OverviewTab';
import { DataHubTab } from './components/DataHubTab';
import { ResearchTab } from './components/ResearchTab';
import { MorphosTab } from './components/MorphosTab';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'data' | 'research' | 'morphos'>('overview');
  const [workspaces, setWorkspaces] = useState<Workspace[]>([
    {
      id: 'ws-demo-001',
      name: 'Thương Mại Điện Tử SG-01',
      description: 'Workspace chính nghiên cứu và thẩm định cơ hội',
      created_at: new Date().toISOString(),
    },
    {
      id: 'ws-demo-002',
      name: 'Nhóm Mua Chung Gia Dụng HN-02',
      description: 'Workspace phân tách cho dự án mua chung',
      created_at: new Date().toISOString(),
    },
  ]);
  const [currentWorkspace, setCurrentWorkspace] = useState<Workspace | null>(workspaces[0]);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [mcpStatus, setMcpStatus] = useState<McpStatus | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    async function loadInitialStatus() {
      try {
        const [pStatus, mStatus] = await Promise.all([
          api.getProviderStatus(),
          api.getMcpStatus(),
        ]);
        setProviderStatus(pStatus);
        setMcpStatus(mStatus);
      } catch (e) {
        console.warn('Backend chưa sẵn sàng hoặc đang offline', e);
      }
    }
    loadInitialStatus();
  }, []);

  const handleVerifyProvider = async () => {
    setIsVerifying(true);
    try {
      const res = await api.verifyProvider();
      alert(res.message);
      const updated = await api.getProviderStatus();
      setProviderStatus(updated);
    } catch (e: any) {
      alert('Kiểm tra thất bại: ' + e.message);
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      {/* Top Header */}
      <Header
        workspaces={workspaces}
        currentWorkspace={currentWorkspace}
        onSelectWorkspace={setCurrentWorkspace}
        providerStatus={providerStatus}
        mcpStatus={mcpStatus}
        onVerifyProvider={handleVerifyProvider}
        isVerifying={isVerifying}
      />

      {/* Main Navigation Tabs */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex space-x-8">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-3.5 px-1 border-b-2 font-semibold text-xs transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'overview'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>📊</span> Tổng quan & Nguyên tắc
          </button>

          <button
            onClick={() => setActiveTab('data')}
            className={`py-3.5 px-1 border-b-2 font-semibold text-xs transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'data'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>📁</span> Nguồn Dữ Liệu & RAG
          </button>

          <button
            onClick={() => setActiveTab('research')}
            className={`py-3.5 px-1 border-b-2 font-semibold text-xs transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'research'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>🤖</span> Trợ Lý Nghiên Cứu Copilot
          </button>

          <button
            onClick={() => setActiveTab('morphos')}
            className={`py-3.5 px-1 border-b-2 font-semibold text-xs transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'morphos'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>💰</span> Engine MORPHOS (Dòng tiền)
          </button>
        </div>
      </div>

      {/* Tab Contents */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'overview' && <OverviewTab onSwitchTab={(t: any) => setActiveTab(t)} />}
        {activeTab === 'data' && <DataHubTab currentWorkspace={currentWorkspace} />}
        {activeTab === 'research' && <ResearchTab currentWorkspace={currentWorkspace} />}
        {activeTab === 'morphos' && <MorphosTab />}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-400">
        <p>VIETBIZ GENESIS — Bản quyền © 2026. Định hướng Gemini AI & MORPHOS Engine.</p>
        <p className="text-[11px] mt-0.5 text-slate-400">
          AI hỗ trợ quyết định kinh doanh; không tự động phê duyệt, giải ngân, đặt hàng hay cam kết pháp lý.
        </p>
      </footer>
    </div>
  );
};

export default App;
