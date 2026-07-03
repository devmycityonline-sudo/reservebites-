import { useCallback, useState } from 'react';

import { useCartContext } from '@/components/cart/CartContext';

export type CartBranchTarget = {
  branchId: number;
  restaurantName: string;
};

type SwitchDialogState = {
  currentRestaurantName: string;
  targetRestaurantName: string;
  resolve: (allowed: boolean) => void;
};

/**
 * Prompt before adding items when the cart belongs to a different branch.
 * Shared by search dish cards and restaurant detail menu.
 */
export function useCartRestaurantGuard() {
  const { cart, clearCart } = useCartContext();
  const [switchDialog, setSwitchDialog] = useState<SwitchDialogState | null>(null);

  const ensureCartBranch = useCallback(
    (target: CartBranchTarget): Promise<boolean> => {
      if (!cart?.items?.length || cart.branch === target.branchId) {
        return Promise.resolve(true);
      }

      return new Promise((resolve) => {
        setSwitchDialog({
          currentRestaurantName: cart.restaurant?.name ?? 'another restaurant',
          targetRestaurantName: target.restaurantName,
          resolve,
        });
      });
    },
    [cart],
  );

  const confirmSwitchRestaurant = useCallback(async () => {
    if (!switchDialog) return;
    await clearCart();
    switchDialog.resolve(true);
    setSwitchDialog(null);
  }, [clearCart, switchDialog]);

  const cancelSwitchRestaurant = useCallback(() => {
    if (!switchDialog) return;
    switchDialog.resolve(false);
    setSwitchDialog(null);
  }, [switchDialog]);

  return {
    ensureCartBranch,
    switchDialogOpen: Boolean(switchDialog),
    switchDialogCurrentName: switchDialog?.currentRestaurantName ?? '',
    switchDialogTargetName: switchDialog?.targetRestaurantName ?? '',
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
  };
}
