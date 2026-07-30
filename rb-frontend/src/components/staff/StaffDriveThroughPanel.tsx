import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CarFront, Loader2, Volume2, VolumeX } from 'lucide-react';
import { toast } from 'sonner';

import OrderAcceptPrepSelector, {
  resolveAcceptPrepMinutes,
  type OrderAcceptPrepState,
} from '@/components/orders/OrderAcceptPrepSelector';
import StatusPill from '@/components/panel/StatusPill';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDriveThroughVehicle } from '@/lib/driveThroughQueue';
import { invalidateLiveOrderCaches } from '@/lib/liveOrderCache';
import { driveThroughAction } from '@/lib/ownerOrderHub';
import { driveThroughApi } from '@/services/driveThroughApi';
import type { TakeawayOrder } from '@/types/order';

const playChime = () => {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.value = 0.03;
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // ignore
  }
};

type StaffDriveThroughPanelProps = {
  restaurantId: number;
  branchId: number;
};

const StaffDriveThroughPanel = ({ restaurantId, branchId }: StaffDriveThroughPanelProps) => {
  const queryClient = useQueryClient();
  const [soundOn, setSoundOn] = useState(true);
  const [rejectTarget, setRejectTarget] = useState<TakeawayOrder | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actingId, setActingId] = useState<number | null>(null);
  const [prepByOrder, setPrepByOrder] = useState<Record<number, number>>({});
  const [customPrepByOrder, setCustomPrepByOrder] = useState<Record<number, string>>({});
  const [showCustomPrepByOrder, setShowCustomPrepByOrder] = useState<Record<number, boolean>>({});
  const prevPendingIds = useRef<Set<number>>(new Set());

  const prepState = useMemo<OrderAcceptPrepState>(
    () => ({ prepByOrder, customPrepByOrder, showCustomPrepByOrder }),
    [prepByOrder, customPrepByOrder, showCustomPrepByOrder],
  );

  const queueQuery = useQuery({
    queryKey: ['staff-drive-through-queue', restaurantId, branchId],
    queryFn: () => driveThroughApi.getOwnerQueue(restaurantId, branchId),
    enabled: Boolean(restaurantId && branchId),
    refetchInterval: 10_000,
  });

  const orders = useMemo(() => {
    const rows = queueQuery.data ?? [];
    return [...rows].sort((a, b) => (a.queue_position ?? 999) - (b.queue_position ?? 999));
  }, [queueQuery.data]);

  useEffect(() => {
    if (!soundOn) return;
    const pendingIds = new Set(orders.filter((o) => o.status === 'pending').map((o) => o.id));
    for (const id of pendingIds) {
      if (!prevPendingIds.current.has(id)) {
        playChime();
        break;
      }
    }
    prevPendingIds.current = pendingIds;
  }, [orders, soundOn]);

  const actionMutation = useMutation({
    mutationFn: ({
      orderId,
      action,
      rejection_reason,
      prep_minutes,
    }: {
      orderId: number;
      action: string;
      rejection_reason?: string;
      prep_minutes?: number;
    }) =>
      driveThroughApi.queueAction(restaurantId, branchId, orderId, action, {
        rejection_reason,
        prep_minutes,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff-drive-through-queue'] });
      invalidateLiveOrderCaches(queryClient, restaurantId, branchId);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const runAction = async (
    order: TakeawayOrder,
    action: string,
    opts?: { rejection_reason?: string; prep_minutes?: number },
  ) => {
    setActingId(order.id);
    try {
      await actionMutation.mutateAsync({
        orderId: order.id,
        action,
        rejection_reason: opts?.rejection_reason,
        prep_minutes: opts?.prep_minutes,
      });
    } finally {
      setActingId(null);
    }
  };

  const renderActions = (order: TakeawayOrder) => {
    const busy = actingId === order.id;

    if (order.status === 'pending') {
      const prepMinutes = resolveAcceptPrepMinutes(order.id, prepState);
      return (
        <div className="space-y-3 rounded-xl border border-orange-100 bg-orange-50/40 p-3">
          <OrderAcceptPrepSelector
            orderId={order.id}
            state={prepState}
            onSelectPreset={(orderId, minutes) => {
              setPrepByOrder((prev) => ({ ...prev, [orderId]: minutes }));
              setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: false }));
            }}
            onSelectCustom={(orderId) => {
              setShowCustomPrepByOrder((prev) => ({ ...prev, [orderId]: true }));
            }}
            onCustomChange={(orderId, value) => {
              setCustomPrepByOrder((prev) => ({ ...prev, [orderId]: value }));
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="rounded-xl"
              disabled={busy || !prepMinutes}
              onClick={() => {
                if (!prepMinutes) {
                  toast.error('Select a prep time before accepting');
                  return;
                }
                void runAction(order, 'accept', { prep_minutes: prepMinutes });
              }}
            >
              {busy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
              Accept
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="rounded-xl"
              disabled={busy}
              onClick={() => setRejectTarget(order)}
            >
              Reject
            </Button>
          </div>
        </div>
      );
    }

    const next = driveThroughAction(order);
    if (!next || next.action === 'accept') return null;

    return (
      <Button
        size="sm"
        className="rounded-xl"
        disabled={busy}
        onClick={() => void runAction(order, next.action)}
      >
        {busy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
        {next.label}
      </Button>
    );
  };

  if (queueQuery.isLoading) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Live drive-through lane queue</p>
        <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setSoundOn((v) => !v)}>
          {soundOn ? <Volume2 className="mr-2 h-4 w-4" /> : <VolumeX className="mr-2 h-4 w-4" />}
          Sound {soundOn ? 'On' : 'Off'}
        </Button>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500">
          No vehicles in the drive-through queue.
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const badge =
              order.queue_status === 'at_window'
                ? 'AT WINDOW'
                : order.status === 'pending'
                  ? 'NEW'
                  : (order.queue_status || order.status || '').toUpperCase();
            return (
              <article
                key={order.id}
                className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <CarFront className="h-4 w-4 text-orange-500" />
                      <span className="font-semibold text-slate-900">#{order.order_number}</span>
                      <Badge variant="outline">{badge}</Badge>
                      {order.queue_position ? (
                        <span className="text-xs text-slate-500">Lane #{order.queue_position}</span>
                      ) : null}
                      {order.arrived ? (
                        <Badge className="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700">
                          Arrived
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{formatDriveThroughVehicle(order)}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {order.items?.map((i) => `${i.quantity}× ${i.menu_item_name}`).join(', ')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-slate-900">₹{order.total_amount}</p>
                    <StatusPill status={order.status} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">{renderActions(order)}</div>
              </article>
            );
          })}
        </div>
      )}

      <AlertDialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject drive-through order?</AlertDialogTitle>
            <AlertDialogDescription>Provide a reason for the customer.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reject-reason">Reason</Label>
            <Input
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Out of stock, kitchen closed..."
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!rejectTarget || !rejectReason.trim()) return;
                void runAction(rejectTarget, 'reject', { rejection_reason: rejectReason.trim() });
                setRejectTarget(null);
                setRejectReason('');
              }}
            >
              Reject order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default StaffDriveThroughPanel;
