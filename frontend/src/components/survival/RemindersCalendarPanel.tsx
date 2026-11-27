import React, { useEffect, useState } from 'react';
import { Calendar, AlertCircle, RefreshCw } from 'lucide-react';
import { Button, Card } from '../common';
import { api } from '../../services/api';
import { formatVnd } from '../../utils/formatters';
import type { RemindersResponse, ReminderItem } from '../../types';

export function RemindersCalendarPanel() {
  const [remindersData, setRemindersData] = useState<RemindersResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void loadReminders();
  }, []);

  const loadReminders = async () => {
    setIsLoading(true);
    setError('');
    try {
      const res = await api.getReminders();
      setRemindersData(res);
    } catch (loadError) {
      setRemindersData(null);
      setError(loadError instanceof Error ? loadError.message : 'Không tải được lịch thu chi.');
    } finally {
      setIsLoading(false);
    }
  };

  const getCategoryBadge = (cat: string) => {
    switch (cat) {
      case 'TAX':
        return <span className="rounded-control bg-danger/15 px-2 py-0.5 text-2xs font-bold text-danger">Thuế</span>;
      case 'SUPPLIER_PAYMENT':
        return <span className="rounded-control bg-warning/15 px-2 py-0.5 text-2xs font-bold text-warning">Trả xưởng</span>;
      case 'SETTLEMENT':
        return <span className="rounded-control bg-success/15 px-2 py-0.5 text-2xs font-bold text-success">Tiền về</span>;
      default:
        return <span className="rounded-control bg-surface-2 px-2 py-0.5 text-2xs font-medium text-muted">Định phí</span>;
    }
  };

  return (
    <Card className="border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-h3 font-semibold text-fg flex items-center gap-2">
            <Calendar className="size-5 text-primary" />
            Lịch thu chi trong 30 ngày
          </h3>
          <p className="text-caption text-muted">
            Tổng hợp từ khoản thu, chi phí và lịch thanh toán đã lưu; không tự tạo lịch thuế hoặc khoản chi mẫu.
          </p>
        </div>
        {remindersData && (
          <span className="text-xs text-muted">
            Tổng phải chi sắp tới: <strong className="text-danger font-mono">{formatVnd(remindersData.total_upcoming_due_vnd)}</strong>
          </span>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted animate-pulse text-center py-4">Đang tải lịch nhắc…</p>
      ) : error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-danger/20 bg-danger/5 p-3">
          <p role="alert" className="text-sm text-danger">{error}</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => void loadReminders()} leftIcon={<RefreshCw className="size-3.5" />}>
            Thử lại
          </Button>
        </div>
      ) : !remindersData?.reminders.length ? (
        <p className="rounded-control border border-dashed border-border p-4 text-sm text-muted">
          Chưa có khoản thu hoặc chi đến hạn trong 30 ngày. Thêm lịch vào Bối cảnh tài chính để theo dõi tại đây.
        </p>
      ) : (
        <div className="space-y-2.5">
          {remindersData?.reminders.map((rem: ReminderItem) => (
            <div
              key={rem.reminder_id}
              className={`flex items-center justify-between rounded-panel border p-3 transition-colors ${
                rem.is_urgent
                  ? 'border-danger/30 bg-danger/5 hover:border-danger/50'
                  : 'border-border bg-surface-2/40 hover:border-primary/30'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-control font-mono text-xs font-bold ${
                    rem.is_urgent ? 'bg-danger/15 text-danger' : 'bg-primary/10 text-primary'
                  }`}
                >
                  +{rem.due_day}d
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-fg">{rem.title}</h4>
                    {getCategoryBadge(rem.category)}
                    {rem.is_urgent && (
                      <span className="inline-flex items-center gap-1 text-2xs font-bold text-danger">
                        <AlertCircle className="size-3" /> Gấp
                      </span>
                    )}
                  </div>
                  <span className="text-2xs text-muted">Hạn đến ngày thứ +{rem.due_day} trong kỳ mô phỏng</span>
                </div>
              </div>

              <span
                className={`font-mono text-sm font-bold ${
                  rem.category === 'SETTLEMENT' ? 'text-success' : 'text-fg'
                }`}
              >
                {rem.category === 'SETTLEMENT' ? `+${formatVnd(rem.amount_vnd)}` : `−${formatVnd(rem.amount_vnd)}`}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
