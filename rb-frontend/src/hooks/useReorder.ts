import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';

import { useCartContext } from '@/components/cart/CartContext';
import { useCartRestaurantGuard } from '@/hooks/useCartRestaurantGuard';
import { buildReorderPlan } from '@/lib/reorderFromOrder';
import { formatReorderSkippedMessage, storeReorderSkippedNotice } from '@/lib/reorderNotice';
import { publicApi } from '@/services/customerApi';
import type { TakeawayOrder } from '@/types/order';

export const REORDER_BRANCH_UNAVAILABLE_MESSAGE =
  'This restaurant is no longer accepting orders at this location.';

export function isReorderBranchUnavailableError(err: unknown): boolean {
  return axios.isAxiosError(err) && err.response?.status === 404;
}

export function useReorder() {
  const navigate = useNavigate();
  const { addItem, refreshCart } = useCartContext();
  const {
    ensureCartBranch,
    switchDialogOpen,
    switchDialogCurrentName,
    switchDialogTargetName,
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
  } = useCartRestaurantGuard();
  const [reorderingOrderId, setReorderingOrderId] = useState<number | null>(null);

  const reorder = useCallback(
    async (order: TakeawayOrder) => {
      setReorderingOrderId(order.id);
      try {
        const menuRes = await publicApi.getPublicBranchMenu(order.branch);
        const plan = buildReorderPlan(order, menuRes.data);

        if (plan.lines.length === 0) {
          if (plan.skipped.length > 0) {
            toast.error(formatReorderSkippedMessage({ skipped: plan.skipped }));
          } else {
            toast.error('None of the items from this order are currently available');
          }
          return;
        }

        const allowed = await ensureCartBranch({
          branchId: order.branch,
          restaurantName: order.restaurant_name,
        });
        if (!allowed) return;

        for (const line of plan.lines) {
          await addItem(line.payload, line.meta);
        }

        await refreshCart();

        if (plan.skipped.length > 0) {
          const totalItems = plan.lines.length + plan.skipped.length;
          const notice = {
            skipped: plan.skipped,
            added: plan.lines.length,
            total: totalItems,
          };
          storeReorderSkippedNotice(notice);
          toast.message(formatReorderSkippedMessage(notice));
        } else {
          toast.success('Items added to your cart — review before checkout');
        }

        navigate('/cart');
      } catch (err) {
        if (isReorderBranchUnavailableError(err)) {
          toast.error(REORDER_BRANCH_UNAVAILABLE_MESSAGE);
          return;
        }
        toast.error(err instanceof Error ? err.message : 'Could not reorder this meal');
      } finally {
        setReorderingOrderId(null);
      }
    },
    [addItem, ensureCartBranch, navigate, refreshCart],
  );

  return {
    reorder,
    reorderingOrderId,
    switchDialogOpen,
    switchDialogCurrentName,
    switchDialogTargetName,
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
  };
}
