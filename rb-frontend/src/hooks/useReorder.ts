import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useCartContext } from '@/components/cart/CartContext';
import { useCartRestaurantGuard } from '@/hooks/useCartRestaurantGuard';
import { buildReorderPlan } from '@/lib/reorderFromOrder';
import { formatReorderSkippedMessage, storeReorderSkippedNotice } from '@/lib/reorderNotice';
import { publicApi } from '@/services/customerApi';
import type { TakeawayOrder } from '@/types/order';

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
          toast.error('None of the items from this order are currently available');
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
          storeReorderSkippedNotice({
            count: plan.skipped.length,
            names: plan.skipped.map((row) => row.name),
          });
          toast.message(formatReorderSkippedMessage({
            count: plan.skipped.length,
            names: plan.skipped.map((row) => row.name),
          }));
        } else {
          toast.success('Items added to your cart — review before checkout');
        }

        navigate('/cart');
      } catch (err) {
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
