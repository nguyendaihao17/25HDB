import { useEffect, useState } from 'react';
import { AlertCircle, Bot, Play, ShieldCheck, Sparkles } from 'lucide-react';
import { Button, Card, SectionHeader } from '../common';
import { api } from '../../services/api';
import type { MorphosEvaluationResponse, MorphosPlan, NextStepResponse } from '../../types';

interface NextStepAdvisorPanelProps {
  rawPlanRequest: MorphosPlan;
  onApplyScenario: (plan: MorphosPlan, result: MorphosEvaluationResponse) => void;
}

export function NextStepAdvisorPanel({ rawPlanRequest, onApplyScenario }: NextStepAdvisorPanelProps) {
  const [data, setData] = useState<NextStepResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    setError('');
  }, [rawPlanRequest]);

  const suggest = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api.getNextStep(rawPlanRequest));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo đề xuất tiếp theo.');
    } finally {
      setLoading(false);
    }
  };

  const run = async () => {
    if (!data?.proposal) return;
    setRunning(true);
    setError('');
    try {
      const outcome = await api.runNextStep(rawPlanRequest, data.proposal.candidate_id);
      if (outcome.guard_status !== 'PASS' || !outcome.scenario_plan || !outcome.evaluation) {
        setError(outcome.message || 'MORPHOS đã chặn kịch bản này.');
        setData(null);
        return;
      }
      onApplyScenario(outcome.scenario_plan, outcome.evaluation);
      setData(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chạy MORPHOS cho kịch bản này.');
    } finally {
      setRunning(false);
    }
  };

  const selectedCandidate = data?.proposal
    ? data.candidates.find(item => item.candidate_id === data.proposal?.candidate_id)
    : undefined;

  return (
    <Card className="space-y-4 border-primary/20 bg-primary/[0.025]">
      <SectionHeader
        title="Bước tiếp theo đề xuất"
        description="Gemini chỉ chọn một phương án trong danh sách máy chủ đã tạo. Bấm chạy để người dùng yêu cầu MORPHOS tính lại."
        icon={<Sparkles className="size-4" />}
        action={<Button size="sm" onClick={() => void suggest()} isLoading={loading} leftIcon={<Bot className="size-4" />}>Gợi ý bước tiếp theo</Button>}
      />
      <div className="flex items-start gap-2 rounded-control border border-border bg-surface p-3 text-xs leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>AI không tạo số tiền hay ngày. Máy chủ dựng ứng viên và tính trước; khi bạn bấm chạy, máy chủ dựng lại theo mã ứng viên, so kết quả MORPHOS rồi mới cập nhật phiên.</span>
      </div>
      {error && <p role="alert" className="flex items-start gap-2 rounded-control border border-danger/20 bg-danger/10 p-3 text-sm text-danger"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{error}</p>}
      {data?.status === 'BLOCKED' && <p role="status" className="rounded-control border border-warning/30 bg-warning/10 p-3 text-sm text-warning">{data.message || 'Đề xuất bị chặn do không vượt qua kiểm soát.'}</p>}
      {data?.status === 'NO_CANDIDATE' && <p role="status" className="rounded-control border border-border bg-surface p-3 text-sm text-muted">{data.message || 'Chưa có kịch bản phù hợp để đề xuất.'}</p>}
      {data?.status === 'READY' && data.proposal && selectedCandidate && (
        <div className="rounded-card border border-primary/20 bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"><Sparkles className="size-3.5" aria-hidden="true" />Đề xuất đã kiểm trước</span>
            <span className="text-[11px] text-muted">{data.source === 'GEMINI' ? 'Gemini chọn trong danh sách' : 'Quy tắc MORPHOS đề xuất khi Gemini không sẵn sàng'}</span>
          </div>
          <h3 className="mt-3 text-base font-semibold text-fg">{data.proposal.title}</h3>
          <p className="mt-1 text-sm text-muted">{data.proposal.reason_text}</p>
          <p className="mt-3 rounded-control bg-surface-2 p-3 text-sm leading-relaxed text-fg">{selectedCandidate.effect_summary}</p>
          <p className="mt-2 text-xs text-muted">Thử thay đổi ngày {selectedCandidate.from_day ?? '—'} → {selectedCandidate.to_day}. Số liệu kết quả do MORPHOS tính lại sau khi bạn bấm chạy.</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">Đây là kịch bản phản thực để cân nhắc; không tự sửa báo giá, đặt hàng hoặc gửi đề nghị.</p>
            <Button onClick={() => void run()} isLoading={running} leftIcon={<Play className="size-4" />}>Chạy MORPHOS</Button>
          </div>
        </div>
      )}
      {!data && !loading && !error && <p className="text-sm text-muted">Yêu cầu gợi ý khi bạn muốn kiểm tra bước kế tiếp. Không có hành động tự chạy nền.</p>}
    </Card>
  );
}
