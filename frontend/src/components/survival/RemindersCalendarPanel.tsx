import React, { useEffect, useState } from 'react';
import { Bell, Calendar, Clock, AlertCircle, DollarSign, CheckCircle2 } from 'lucide-react';
import { Card } from '../common';
import { api } from '../../services/api';
import { formatVnd } from '../../utils/formatters';
import type { RemindersResponse, ReminderItem } from '../../types';

export function RemindersCalendarPanel() {
  const [remindersData, setRemindersData] = useState<RemindersResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    void loadReminders();
  }, []);

  const loadReminders = async () => {
    setIsLoading(true);
    try {
      const res = await api.getReminders();
      setRemindersData(res);
    } catch {
      // Fallback sample reminders
      setRemindersData({
        total_upcoming_due_vnd: 58000000,
        reminders: [
          {
            reminder_id: 'REM-1',
            due_day: 7,
            title: 'Tiền đối soát Shopee về ví người bán',
            category: 'SETTLEMENT',
            amount_vnd: 32000000,
            is_urgent: false,
          },
          {
            reminder_id: 'REM-2',
            due_day: 15,
            title: 'Hạn thanh toán 70% đợt hàng nhập xưởng',
            category: 'SUPPLIER_PAYMENT',
            amount_vnd: 45000000,
            is_urgent: true,
          },
          {
            reminder_id: 'REM-3',
            due_day: 20,
            title: 'Hạn kê khai và nộp thuế GTGT & TNCN sàn TMĐT',
            category: 'TAX',
            amount_vnd: 5000000,
            is_urgent: true,
          },
          {
            reminder_id: 'REM-4',
            due_day: 30,
            title: 'Phí thuê kho bãi & hoàn tất đơn hàng (Fulfillment)',
            category: 'FIXED_COST',
            amount_vnd: 8000000,
            is_urgent: false,
          },
        ],
      });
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
            Lịch nhắc nợ, hạn thuế & đối soát trọng yếu
          </h3>
          <p className="text-caption text-muted">
            Tự động cảnh báo trước các mốc xuất tiền mặt lớn để không bị bất ngờ gây thâm hụt số dư.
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
