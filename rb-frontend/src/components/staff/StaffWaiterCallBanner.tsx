import { Bell, Check } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { ActiveWaiterCall } from '@/services/staffNotificationsApi';

function formatCalledAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

type Props = {
  calls: ActiveWaiterCall[];
  acknowledgingId: number | null;
  onAcknowledge: (notificationId: number) => void;
};

export function StaffWaiterCallBanner({ calls, acknowledgingId, onAcknowledge }: Props) {
  if (calls.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[90] flex justify-center p-2 sm:p-3">
      <div className="pointer-events-auto w-full max-w-xl overflow-hidden rounded-2xl border border-orange-200 bg-white shadow-lg shadow-orange-100/80">
        <div className="flex items-center gap-2 border-b border-orange-100 bg-orange-50 px-3 py-2">
          <Bell className="h-4 w-4 shrink-0 text-orange-600" />
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-800">
            Waiter called · {calls.length} active
          </p>
        </div>
        <ul className="max-h-[40vh] divide-y divide-slate-100 overflow-y-auto">
          {calls.map((call) => (
            <li
              key={call.notificationId}
              className="flex items-center justify-between gap-3 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  Table {call.tableNumber}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {[call.branchName, formatCalledAt(call.calledAt)].filter(Boolean).join(' · ') ||
                    'Assistance requested'}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-8 shrink-0 rounded-full bg-orange-500 px-3 text-xs font-semibold text-white hover:bg-orange-600"
                disabled={acknowledgingId === call.notificationId}
                onClick={() => onAcknowledge(call.notificationId)}
              >
                <Check className="mr-1 h-3.5 w-3.5" />
                {acknowledgingId === call.notificationId ? '…' : 'Dismiss'}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
