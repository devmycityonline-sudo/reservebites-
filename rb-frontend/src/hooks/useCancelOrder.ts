import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { printKot } from '@/lib/printKot';
import { posApi } from '@/services/posApi';
import type { TakeawayOrder } from '@/types/order';

type UseCancelOrderOptions = {
  restaurantId: number;
  branchId: number;
  branchName?: string | null;
  onSuccess?: (order: TakeawayOrder) => void;
};

export function useCancelOrder({
  restaurantId,
  branchId,
  branchName,
  onSuccess,
}: UseCancelOrderOptions) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ orderId, reason }: { orderId: number; reason?: string }) =>
      posApi.cancelOrder(orderId, { reason }),
    onSuccess: (order) => {
      if (order.items?.length) {
        if (!printKot(order, branchName, { cancelled: true })) {
          toast.message('Allow pop-ups to print cancel KOT');
        }
      }
      toast.success('Order cancelled');
      void queryClient.invalidateQueries({ queryKey: ['pos-staff-orders', restaurantId, branchId] });
      void queryClient.invalidateQueries({ queryKey: ['pos-tables', restaurantId, branchId] });
      void queryClient.invalidateQueries({ queryKey: ['pos-drive-through-queue', restaurantId, branchId] });
      void queryClient.invalidateQueries({ queryKey: ['kds-queue', restaurantId, branchId] });
      onSuccess?.(order);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel order');
    },
  });

  return {
    cancelOrder: mutation.mutateAsync,
    isCancelling: mutation.isPending,
  };
}
