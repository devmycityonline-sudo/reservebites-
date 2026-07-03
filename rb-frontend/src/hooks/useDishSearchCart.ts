import { useCallback, useState } from 'react';
import { toast } from 'sonner';

import { useCartContext } from '@/components/cart/CartContext';
import { useCartRestaurantGuard } from '@/hooks/useCartRestaurantGuard';
import {
  buildCartMetaFromApiItem,
  buildCartMetaFromSearchResult,
  buildSimpleAddPayload,
  getCartQuantityForMenuItem,
  getSimpleCartLine,
} from '@/lib/menuItemCart';
import { publicApi } from '@/services/customerApi';
import type { APIMenuItem, AddToCartPayload, MenuItemSearchResult } from '@/types/customer';

export function useDishSearchCart() {
  const { items, addItem, updateQuantity, mode } = useCartContext();
  const {
    ensureCartBranch,
    switchDialogOpen,
    switchDialogCurrentName,
    switchDialogTargetName,
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
  } = useCartRestaurantGuard();

  const [customizeItem, setCustomizeItem] = useState<APIMenuItem | null>(null);
  const [customizeDish, setCustomizeDish] = useState<MenuItemSearchResult | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  const serviceType: AddToCartPayload['service_type'] = mode ?? 'delivery';

  const guardForDish = useCallback(
    (dish: MenuItemSearchResult) =>
      ensureCartBranch({ branchId: dish.branch_id, restaurantName: dish.restaurant_name }),
    [ensureCartBranch],
  );

  const loadMenuItem = useCallback(async (dish: MenuItemSearchResult): Promise<APIMenuItem | null> => {
    const res = await publicApi.getPublicBranchMenu(dish.branch_id);
    for (const category of res.data) {
      const item = category.items.find((row) => row.id === dish.id);
      if (item) return item;
    }
    return null;
  }, []);

  const getQuantity = useCallback(
    (menuItemId: number) => getCartQuantityForMenuItem(items, menuItemId),
    [items],
  );

  const openCustomize = useCallback(
    async (dish: MenuItemSearchResult) => {
      setActionLoadingId(dish.id);
      try {
        const allowed = await guardForDish(dish);
        if (!allowed) return;

        const item = await loadMenuItem(dish);
        if (!item) {
          toast.error('Could not load item details. Try opening the restaurant menu.');
          return;
        }

        setCustomizeDish(dish);
        setCustomizeItem(item);
        setCustomizeOpen(true);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to load item');
      } finally {
        setActionLoadingId(null);
      }
    },
    [guardForDish, loadMenuItem],
  );

  const addDish = useCallback(
    async (dish: MenuItemSearchResult) => {
      if (dish.needs_customization) {
        await openCustomize(dish);
        return;
      }

      setActionLoadingId(dish.id);
      try {
        const allowed = await guardForDish(dish);
        if (!allowed) return;

        const payload = buildSimpleAddPayload(dish, serviceType);
        await addItem(payload, buildCartMetaFromSearchResult(dish));
        toast.success(`${dish.name} added`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to add item');
      } finally {
        setActionLoadingId(null);
      }
    },
    [addItem, guardForDish, openCustomize, serviceType],
  );

  const increaseDish = useCallback(
    async (dish: MenuItemSearchResult) => {
      if (dish.needs_customization) {
        await openCustomize(dish);
        return;
      }

      const line = getSimpleCartLine(items, dish.id);
      if (line) {
        try {
          await updateQuantity(line.id, line.quantity + 1);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Failed to update cart');
        }
        return;
      }

      await addDish(dish);
    },
    [addDish, items, openCustomize, updateQuantity],
  );

  const decreaseDish = useCallback(
    async (dish: MenuItemSearchResult) => {
      const line = getSimpleCartLine(items, dish.id);
      if (!line) return;

      try {
        await updateQuantity(line.id, line.quantity - 1);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to update cart');
      }
    },
    [items, updateQuantity],
  );

  const confirmCustomize = useCallback(
    async (payload: AddToCartPayload) => {
      if (!customizeItem || !customizeDish) return;

      setActionLoadingId(customizeDish.id);
      try {
        const allowed = await guardForDish(customizeDish);
        if (!allowed) return;

        await addItem(payload, buildCartMetaFromApiItem(customizeItem, customizeDish, payload));
        toast.success(`${customizeItem.name} added`);
        setCustomizeOpen(false);
        setCustomizeItem(null);
        setCustomizeDish(null);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to add item');
      } finally {
        setActionLoadingId(null);
      }
    },
    [addItem, customizeDish, customizeItem, guardForDish],
  );

  return {
    getQuantity,
    addDish,
    increaseDish,
    decreaseDish,
    actionLoadingId,
    customizeItem,
    customizeOpen,
    setCustomizeOpen,
    confirmCustomize,
    customizeBranchId: customizeDish?.branch_id ?? null,
    switchDialogOpen,
    switchDialogCurrentName,
    switchDialogTargetName,
    confirmSwitchRestaurant,
    cancelSwitchRestaurant,
    serviceType,
  };
}
