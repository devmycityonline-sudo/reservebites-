import { useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { toast } from 'sonner';

import MenuItemCustomizeSheet from '@/components/menu/MenuItemCustomizeSheet';
import PosAmendBasket, { PosAmendRemovePicker } from '@/components/pos/pro/PosAmendBasket';
import PosCancelOrderDialog from '@/components/pos/pro/PosCancelOrderDialog';
import PosSplitBillModal from '@/components/pos/pro/PosSplitBillModal';
import PosCategoryRail from '@/components/pos/pro/PosCategoryRail';
import PosDriveThroughQueue from '@/components/pos/pro/PosDriveThroughQueue';
import PosDiscountModal from '@/components/pos/pro/PosDiscountModal';
import PosGuestCountDialog from '@/components/pos/pro/PosGuestCountDialog';
import PosKeyboardShortcutsHelp from '@/components/pos/pro/PosKeyboardShortcutsHelp';
import PosHeldOrdersDrawer from '@/components/pos/pro/PosHeldOrdersDrawer';
import PosMenuGrid from '@/components/pos/pro/PosMenuGrid';
import PosMenuItemDialog from '@/components/pos/pro/PosMenuItemDialog';
import PosMobileOrderBar from '@/components/pos/pro/PosMobileOrderBar';
import PosOrderPanel from '@/components/pos/pro/PosOrderPanel';
import PosTransferTableModal from '@/components/pos/pro/PosTransferTableModal';
import PosTableFloor from '@/components/pos/pro/PosTableFloor';
import PosTopBar from '@/components/pos/pro/PosTopBar';
import { PosSessionProvider, usePosSession } from '@/context/PosSessionContext';
import { useBranchContext } from '@/hooks/useBranchContext';
import { useCancelOrder } from '@/hooks/useCancelOrder';
import { useStaffBranchIds } from '@/hooks/useStaffBranchContext';
import { usePosKeyboardShortcuts } from '@/hooks/usePosKeyboardShortcuts';
import {
  cartLineKey,
  computePosUnitPrice,
  filterCategoriesWithMenuItems,
  itemCartKey,
  menuItemNeedsCustomization,
  menuItemUnitPrice,
  normalizePosLineNote,
  pickDefaultVariant,
  resolveAddonNames,
  toApiMenuItem,
  type PosCartItem,
} from '@/lib/posMenu';
import { isOrderAmendable, type AmendKotItems, type StagedAmendRemove } from '@/lib/posAmend';
import { randomUUID } from '@/lib/uuid';
import { resolvePosResumePhase } from '@/lib/posSession';
import { computePosDraftTotals, computePosServiceCharge } from '@/lib/posTotals';
import { printAmendKot } from '@/lib/printAmendKot';
import { printKot } from '@/lib/printKot';
import { printPosBillReceipt } from '@/lib/printPosBill';
import { taxPreviewApi } from '@/services/taxPreviewApi';
import StaffBranchGate from '@/components/staff/StaffBranchGate';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import {
  getStaffBranchName,
  getStaffName,
  isStaffAuthenticated,
} from '@/lib/staffAuth';
import { getMenuCategories, getMenuItems } from '@/services/menuService';
import { branchSettingsApi } from '@/services/branchSettingsApi';
import { posApi } from '@/services/posApi';
import { offerApi, getOfferValidateErrorMessage } from '@/services/offerService';
import { listTables } from '@/services/tablesService';
import type { AddToCartPayload } from '@/types/customer';
import type { MenuItem } from '@/types/menu';
import type { OrderAmendment, TakeawayOrder, TakeawayOrderListResponse } from '@/types/order';
import type { PosBill, PosPaymentMethod } from '@/types/pos';
import { POS_AUTO_DRAFT_ORDER_TYPES } from '@/types/pos';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { Table } from '@/types/table';

function usePosIds() {
  const staffBranch = useStaffBranchIds();
  const branchCtx = useBranchContext();

  if (isStaffAuthenticated()) {
    return {
      restaurantId: staffBranch.restaurantId,
      branchId: staffBranch.branchId,
      branchName: getStaffBranchName(),
      staffName: getStaffName(),
      needsBranchSelection: staffBranch.ctx.status === 'needs_selection',
    };
  }

  return {
    restaurantId: branchCtx.restaurantId,
    branchId: branchCtx.branchId,
    branchName: null as string | null,
    staffName: null as string | null,
    needsBranchSelection: false,
  };
}

const ACTIVE_ORDER_STATUSES = new Set([
  'pending',
  'accepted',
  'confirmed',
  'preparing',
  'ready',
  'ready_for_pickup',
]);

function PosWorkspace() {
  const queryClient = useQueryClient();
  const { restaurantId, branchId, branchName, staffName, needsBranchSelection } = usePosIds();
  const session = usePosSession();

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<number | 'all'>('all');
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('cash');
  const [customizeItem, setCustomizeItem] = useState<MenuItem | null>(null);
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const [pendingTable, setPendingTable] = useState<Table | null>(null);
  const [guestDialogOpen, setGuestDialogOpen] = useState(false);
  const [guestDialogMode, setGuestDialogMode] = useState<'open' | 'edit'>('open');
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [amendAdds, setAmendAdds] = useState<PosCartItem[]>([]);
  const [amendRemoves, setAmendRemoves] = useState<StagedAmendRemove[]>([]);
  const [removePicker, setRemovePicker] = useState<{ id: number; name: string; max: number } | null>(null);
  const [lastAmendKot, setLastAmendKot] = useState<AmendKotItems | null>(null);
  const [lastAmendNumber, setLastAmendNumber] = useState(0);
  const [lastAmendAt, setLastAmendAt] = useState<number | null>(null);
  const [orderAmendments, setOrderAmendments] = useState<OrderAmendment[]>([]);
  const [splitBillOpen, setSplitBillOpen] = useState(false);
  const [orderSheetOpen, setOrderSheetOpen] = useState(false);
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);
  const [recallingOrderId, setRecallingOrderId] = useState<number | null>(null);
  const [discountDialogOpen, setDiscountDialogOpen] = useState(false);
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const [menuHighlightIndex, setMenuHighlightIndex] = useState(-1);
  const [focusedCartLineKey, setFocusedCartLineKey] = useState<string | null>(null);
  const [razorpayOpen, setRazorpayOpen] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [promoPhone, setPromoPhone] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discount: number;
    freeDelivery: boolean;
  } | null>(null);
  const [promoValidating, setPromoValidating] = useState(false);

  const posContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const cartPanelRef = useRef<HTMLElement>(null);

  const isAmendMode = useMemo(
    () =>
      session.phase === 'kitchen' &&
      Boolean(session.activeOrder) &&
      isOrderAmendable(session.activeOrder?.status) &&
      session.activeOrder?.payment_status !== 'paid' &&
      !session.activeBill,
    [session.phase, session.activeOrder, session.activeBill],
  );

  const showReprintAmendKot = useMemo(() => {
    if (!lastAmendAt || !lastAmendKot) return false;
    return Date.now() - lastAmendAt < 5 * 60 * 1000;
  }, [lastAmendAt, lastAmendKot]);

  const categoriesQuery = useQuery({
    queryKey: ['pos-categories', branchId],
    queryFn: () => getMenuCategories(branchId!),
    enabled: Boolean(branchId),
  });

  const allMenuItemsQuery = useQuery({
    queryKey: ['pos-menu-items-all', branchId],
    queryFn: () => getMenuItems(branchId!),
    enabled: Boolean(branchId) && session.showMenu,
  });

  const itemsQuery = useQuery({
    queryKey: ['pos-items', branchId, categoryId],
    queryFn: () =>
      getMenuItems(branchId!, categoryId === 'all' ? undefined : { category: categoryId }),
    enabled: Boolean(branchId) && session.showMenu,
  });

  const tablesQuery = useQuery({
    queryKey: ['pos-tables', restaurantId, branchId],
    queryFn: () => listTables(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
    refetchInterval: 15_000,
    placeholderData: keepPreviousData,
  });

  const ordersQuery = useQuery({
    queryKey: ['pos-staff-orders', restaurantId, branchId],
    queryFn: () => posApi.getStaffOrders(restaurantId!, branchId!, { page_size: 100 }),
    enabled: Boolean(restaurantId && branchId),
    refetchInterval: 10_000,
    placeholderData: keepPreviousData,
  });

  const heldOrdersQuery = useQuery({
    queryKey: ['pos-held-orders', branchId],
    queryFn: () => posApi.getHeldOrders(branchId!),
    enabled: Boolean(branchId),
    refetchInterval: 15_000,
    placeholderData: keepPreviousData,
  });

  const branchSettingsQuery = useQuery({
    queryKey: ['branch-settings', restaurantId, branchId],
    queryFn: () => branchSettingsApi.get(restaurantId!, branchId!),
    enabled: Boolean(restaurantId && branchId),
    staleTime: 60_000,
  });

  const branchSettings = branchSettingsQuery.data;

  const posServiceChargePercent = useMemo(() => {
    const raw = branchSettings?.pos_service_charge_percent;
    if (raw === undefined || raw === null || raw === '') return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [branchSettings?.pos_service_charge_percent]);

  const [draftTaxAmount, setDraftTaxAmount] = useState(0);
  const [draftTaxPending, setDraftTaxPending] = useState(false);
  const [draftTaxUnavailable, setDraftTaxUnavailable] = useState(false);
  const [draftTaxError, setDraftTaxError] = useState<string | null>(null);

  const posDiscountAutoLimitPercent = useMemo(() => {
    const raw = branchSettings?.pos_discount_auto_limit_percent;
    if (raw === undefined || raw === null || raw === '') return 10;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 10;
  }, [branchSettings?.pos_discount_auto_limit_percent]);

  const branchHasManagerPin = Boolean(branchSettings?.has_pos_manager_pin);

  const branchDeliveryFee = useMemo(() => {
    const raw = branchSettings?.delivery_fee;
    if (raw === undefined || raw === null || raw === '') return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }, [branchSettings?.delivery_fee]);

  const deliveryFeeNotConfigured =
    session.orderType === 'delivery' &&
    session.phase === 'draft' &&
    branchDeliveryFee === null;

  const activeCategories = useMemo(() => {
    const active = (categoriesQuery.data ?? []).filter((c) => c.is_active);
    const items = allMenuItemsQuery.data;
    if (!items) return active;
    return filterCategoriesWithMenuItems(active, items);
  }, [categoriesQuery.data, allMenuItemsQuery.data]);

  useEffect(() => {
    if (categoryId === 'all') return;
    if (!activeCategories.some((category) => category.id === categoryId)) {
      setCategoryId('all');
    }
  }, [categoryId, activeCategories]);

  const filteredMenu = useMemo(() => {
    const items = itemsQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [itemsQuery.data, search]);

  const highlightedMenuItemId =
    menuHighlightIndex >= 0 ? (filteredMenu[menuHighlightIndex]?.id ?? null) : null;

  useEffect(() => {
    setMenuHighlightIndex(-1);
  }, [search, categoryId]);

  useEffect(() => {
    if (highlightedMenuItemId == null) return;
    const el = posContainerRef.current?.querySelector(
      `[data-pos-menu-item="${highlightedMenuItemId}"]`,
    );
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [highlightedMenuItemId]);

  const ordersByTable = useMemo(() => {
    const map = new Map<string, TakeawayOrder>();
    (ordersQuery.data?.results ?? []).forEach((order) => {
      if (!order.table_number || !ACTIVE_ORDER_STATUSES.has(order.status)) return;
      if (order.service_type !== 'dine_in') return;
      if (order.is_held) return;
      const existing = map.get(order.table_number);
      if (!existing || new Date(order.created_at) > new Date(existing.created_at)) {
        map.set(order.table_number, order);
      }
    });
    return map;
  }, [ordersQuery.data]);

  const qtyByKey = useMemo(() => {
    const map: Record<string, number> = {};
    session.cart.forEach((line) => {
      map[cartLineKey(line)] = line.quantity;
    });
    return map;
  }, [session.cart]);

  const detailItemQty = useMemo(() => {
    if (!detailItem) return 0;
    return Object.entries(qtyByKey).reduce((sum, [lineKey, lineQty]) => {
      if (lineKey.startsWith(`${detailItem.id}-`)) return sum + lineQty;
      return sum;
    }, 0);
  }, [detailItem, qtyByKey]);

  const subtotal = useMemo(() => {
    if (session.phase === 'draft') {
      return session.cart.reduce((sum, line) => sum + line.unit_price * line.quantity, 0);
    }
    if (session.activeBill?.subtotal != null) {
      return Number(session.activeBill.subtotal);
    }
    return Number(session.activeOrder?.subtotal ?? 0);
  }, [session.phase, session.cart, session.activeOrder, session.activeBill]);

  const promoDiscount = useMemo(() => {
    if (session.phase !== 'draft') {
      return Number(session.activeOrder?.discount_amount ?? 0);
    }
    return appliedPromo?.discount ?? 0;
  }, [session.phase, session.activeOrder, appliedPromo]);

  const deliveryFee = useMemo(() => {
    if (session.orderType !== 'delivery') return 0;
    if (session.activeBill?.delivery_fee != null) {
      return Number(session.activeBill.delivery_fee);
    }
    if (session.phase !== 'draft') {
      return Number(session.activeOrder?.delivery_fee ?? 0);
    }
    const base = branchDeliveryFee ?? 0;
    if (appliedPromo?.freeDelivery) return 0;
    return base;
  }, [
    session.orderType,
    session.phase,
    session.activeOrder,
    session.activeBill,
    branchDeliveryFee,
    appliedPromo?.freeDelivery,
  ]);

  useEffect(() => {
    if (session.phase !== 'draft' || !branchId || session.cart.length === 0) {
      setDraftTaxAmount(0);
      setDraftTaxPending(false);
      setDraftTaxUnavailable(false);
      setDraftTaxError(null);
      return;
    }
    let cancelled = false;
    setDraftTaxPending(true);
    void taxPreviewApi
      .preview({
        branch_id: branchId,
        items: session.cart.map((line) => ({
          menu_item_id: line.menu_item_id,
          variant_id: line.variant_id,
          quantity: line.quantity,
          addon_ids: line.addon_ids,
        })),
        delivery_fee: deliveryFee,
        discount_amount: promoDiscount,
      })
      .then((data) => {
        if (cancelled) return;
        setDraftTaxAmount(parseFloat(data.tax_amount || '0') || 0);
        setDraftTaxUnavailable(Boolean(data.tax_unavailable));
        setDraftTaxError(data.tax_error);
        setDraftTaxPending(false);
      })
      .catch(() => {
        if (cancelled) return;
        setDraftTaxAmount(0);
        setDraftTaxUnavailable(true);
        setDraftTaxError('Tax preview unavailable');
        setDraftTaxPending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session.phase, session.cart, branchId, deliveryFee, promoDiscount]);

  const serviceCharge = useMemo(() => {
    if (session.activeBill?.service_charge_amount != null) {
      return Number(session.activeBill.service_charge_amount);
    }
    if (session.phase === 'draft' || session.activeOrder) {
      return computePosServiceCharge(subtotal, posServiceChargePercent);
    }
    return 0;
  }, [session.phase, session.activeBill, session.activeOrder, subtotal, posServiceChargePercent]);

  const tax = useMemo(() => {
    if (session.activeBill?.gst_amount != null) {
      return Number(session.activeBill.gst_amount);
    }
    if (session.phase === 'draft') {
      return draftTaxAmount;
    }
    return Number(session.activeOrder?.tax_amount ?? 0);
  }, [session.phase, session.activeBill, session.activeOrder, draftTaxAmount]);

  const grandTotal = useMemo(() => {
    if (session.activeBill?.total != null) {
      return Number(session.activeBill.total);
    }
    if (session.phase === 'draft') {
      return computePosDraftTotals({
        subtotal,
        serviceCharge,
        tax,
        deliveryFee,
        discountAmount: promoDiscount,
      }).total;
    }
    return Number(session.activeOrder?.total_amount ?? 0);
  }, [
    session.phase,
    session.activeOrder,
    session.activeBill,
    subtotal,
    serviceCharge,
    tax,
    deliveryFee,
    promoDiscount,
  ]);

  const gstNotConfigured = session.phase === 'draft' && (draftTaxUnavailable || draftTaxPending);

  const cartItemCount = useMemo(() => {
    if (session.phase === 'draft') {
      return session.cart.reduce((sum, line) => sum + line.quantity, 0);
    }
    return (
      session.activeOrder?.items
        .filter((item) => item.item_status !== 'cancelled')
        .reduce((sum, item) => sum + item.quantity, 0) ?? 0
    );
  }, [session.phase, session.cart, session.activeOrder]);

  const showOrderChrome = !session.showTableFloor && !session.showDriveThroughQueue;

  useEffect(() => {
    if (POS_AUTO_DRAFT_ORDER_TYPES.includes(session.orderType) && session.phase === 'idle') {
      session.startTakeawaySession();
    }
  }, [session.orderType, session.phase, session.startTakeawaySession]);

  const { cancelOrder, isCancelling } = useCancelOrder({
    restaurantId: restaurantId!,
    branchId: branchId!,
    branchName,
    onSuccess: () => {
      setCancelDialogOpen(false);
      const orderType = session.orderType;
      session.resetSession();
      if (POS_AUTO_DRAFT_ORDER_TYPES.includes(orderType)) {
        session.startTakeawaySession();
      }
    },
  });

  const addCartLine = (item: MenuItem, payload: Pick<AddToCartPayload, 'variant_id' | 'selected_addons' | 'quantity'>) => {
    if (!session.canAddItems || !item.is_available) return;
    const variantId = payload.variant_id ?? null;
    const addonIds = payload.selected_addons ?? [];
    const key = cartLineKey({
      menu_item_id: item.id,
      variant_id: variantId,
      addon_ids: addonIds,
      special_instructions: '',
    });
    const variant = variantId ? item.variants.find((entry) => entry.id === variantId) : null;
    const unitPrice = computePosUnitPrice(item, variantId, addonIds);
    const addonNames = resolveAddonNames(item, addonIds);

    const appendLine = (prev: PosCartItem[]) => {
      const existing = prev.find((line) => cartLineKey(line) === key);
      if (existing) {
        return prev.map((line) =>
          cartLineKey(line) === key
            ? { ...line, quantity: line.quantity + payload.quantity }
            : line,
        );
      }
      return [
        ...prev,
        {
          menu_item_id: item.id,
          name: item.name,
          image: item.image,
          variant_id: variantId,
          variant_name: variant?.name ?? null,
          addon_ids: addonIds,
          addon_names: addonNames,
          quantity: payload.quantity,
          unit_price: unitPrice,
          special_instructions: '',
        },
      ];
    };

    if (isAmendMode) {
      setAmendAdds((prev) => appendLine(prev));
      return;
    }

    session.setCart((prev) => appendLine(prev));
  };

  const addMenuItem = (item: MenuItem) => {
    if (!session.canAddItems || !item.is_available) return;
    if (menuItemNeedsCustomization(item)) {
      setCustomizeItem(item);
      return;
    }
    const variant = pickDefaultVariant(item);
    addCartLine(item, {
      variant_id: variant?.id ?? null,
      selected_addons: [],
      quantity: 1,
    });
  };

  const openMenuItemDetail = (item: MenuItem) => {
    setDetailItem(item);
  };

  const incrementCartLine = (lineKey: string) => {
    const apply = (prev: PosCartItem[]) => {
      const existing = prev.find((line) => cartLineKey(line) === lineKey);
      if (!existing) return prev;
      return prev.map((line) =>
        cartLineKey(line) === lineKey ? { ...line, quantity: line.quantity + 1 } : line,
      );
    };

    if (isAmendMode) {
      setAmendAdds(apply);
      return;
    }
    session.setCart(apply);
  };

  const decrementCartLine = (lineKey: string) => {
    const apply = (prev: PosCartItem[]) => {
      const line = prev.find((entry) => cartLineKey(entry) === lineKey);
      if (!line) return prev;
      if (line.quantity <= 1) return prev.filter((entry) => cartLineKey(entry) !== lineKey);
      return prev.map((entry) =>
        cartLineKey(entry) === lineKey ? { ...entry, quantity: entry.quantity - 1 } : entry,
      );
    };

    if (isAmendMode) {
      setAmendAdds(apply);
      return;
    }
    session.setCart(apply);
  };

  const setCartLineQuantity = (lineKey: string, quantity: number) => {
    const nextQty = Math.max(1, Math.min(99, Math.floor(quantity)));
    const apply = (prev: PosCartItem[]) => {
      const existing = prev.find((line) => cartLineKey(line) === lineKey);
      if (!existing) return prev;
      return prev.map((line) =>
        cartLineKey(line) === lineKey ? { ...line, quantity: nextQty } : line,
      );
    };

    if (isAmendMode) {
      setAmendAdds(apply);
      return;
    }
    session.setCart(apply);
  };

  const updateCartLineNote = (lineKey: string, note: string) => {
    const trimmed = normalizePosLineNote(note);
    const apply = (prev: PosCartItem[]) =>
      prev.map((line) =>
        cartLineKey(line) === lineKey ? { ...line, special_instructions: trimmed } : line,
      );

    if (isAmendMode) {
      setAmendAdds(apply);
      return;
    }
    session.setCart(apply);
  };

  const removeMenuItemFromGrid = (item: MenuItem) => {
    const variant = pickDefaultVariant(item);
    const key = cartLineKey({
      menu_item_id: item.id,
      variant_id: variant?.id ?? null,
      addon_ids: [],
      special_instructions: '',
    });
    decrementCartLine(key);
  };

  const buildCreateOrderPayload = (holdOnCreate = false): import('@/types/pos').CreatePosOrderPayload => {
    if (!branchId) throw new Error('Branch not configured');
    if (session.orderType === 'delivery') {
      const { name, phone, address, city } = session.deliveryCustomer;
      if (!name.trim() || !phone.trim() || !address.trim() || !city.trim()) {
        throw new Error('Enter customer name, phone, city, and delivery address');
      }
      if (deliveryFeeNotConfigured) {
        throw new Error('Delivery fee not configured for this branch — contact admin');
      }
    }
    if (session.orderType === 'drive_through' && !session.vehicleInfo.number.trim()) {
      throw new Error('Enter vehicle number for drive-through');
    }
    return {
      branch_id: branchId,
      service_type: session.orderType,
      items: session.cart.map((line) => ({
        menu_item_id: line.menu_item_id,
        ...(line.variant_id != null ? { variant_id: line.variant_id } : {}),
        addon_ids: line.addon_ids,
        quantity: line.quantity,
        ...(line.special_instructions?.trim()
          ? { special_instructions: line.special_instructions.trim() }
          : {}),
      })),
      table_id: session.selectedTable?.id ?? null,
      table_number: session.selectedTable?.table_number ?? '',
      guest_count: session.guestCount,
      idempotency_key: randomUUID(),
      hold_on_create: holdOnCreate,
      ...(session.orderType === 'delivery'
        ? {
            customer_name: session.deliveryCustomer.name.trim(),
            customer_phone: session.deliveryCustomer.phone.trim(),
            delivery_address_text: session.deliveryCustomer.address.trim(),
            delivery_city: session.deliveryCustomer.city.trim(),
          }
        : {}),
      ...(session.orderType === 'drive_through'
        ? {
            vehicle_number: session.vehicleInfo.number.trim(),
            vehicle_color: session.vehicleInfo.color.trim(),
            vehicle_type: session.vehicleInfo.type || 'sedan',
            pickup_slot: 'asap',
          }
        : {}),
      ...(session.orderType !== 'delivery' && promoPhone.trim()
        ? { customer_phone: promoPhone.trim() }
        : {}),
      ...(appliedPromo?.code ? { offer_code: appliedPromo.code } : {}),
    };
  };

  const clearPromo = () => {
    setPromoCode('');
    setAppliedPromo(null);
  };

  const resolvePromoCustomerPhone = () => {
    if (session.orderType === 'delivery') {
      return session.deliveryCustomer.phone.trim();
    }
    return promoPhone.trim();
  };

  const validatePosPromo = async (code: string) => {
    if (!restaurantId || !branchId || session.cart.length === 0) {
      return { ok: false as const, error: 'Add items before applying a promo code' };
    }
    const menuById = new Map((allMenuItemsQuery.data ?? []).map((item) => [item.id, item]));
    const menuItemIds = session.cart.map((line) => line.menu_item_id);
    const categoryIds = [
      ...new Set(
        session.cart
          .map((line) => menuById.get(line.menu_item_id)?.category)
          .filter((id): id is number => typeof id === 'number'),
      ),
    ];
    const res = await offerApi.validate(code, {
      restaurantId,
      branchId,
      orderAmount: subtotal,
      deliveryFee: branchDeliveryFee ?? 0,
      menuItemIds,
      categoryIds,
      serviceType: session.orderType,
      customerPhone: resolvePromoCustomerPhone() || undefined,
    });
    if (!res.data.valid) {
      return { ok: false as const, error: getOfferValidateErrorMessage(res.data, 'Invalid promo code') };
    }
    return {
      ok: true as const,
      code: code.toUpperCase(),
      discount: Number(res.data.discount_amount) || 0,
      freeDelivery: Boolean(res.data.free_delivery),
    };
  };

  const applyPosPromo = async () => {
    if (appliedPromo) {
      clearPromo();
      toast.success('Promo code removed');
      return;
    }
    const code = promoCode.trim();
    if (!code) {
      toast.error('Enter a promo code');
      return;
    }
    setPromoValidating(true);
    try {
      const result = await validatePosPromo(code);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setAppliedPromo({
        code: result.code,
        discount: result.discount,
        freeDelivery: result.freeDelivery,
      });
      setPromoCode(result.code);
      toast.success(`Promo ${result.code} applied`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to validate promo code');
    } finally {
      setPromoValidating(false);
    }
  };

  useEffect(() => {
    if (session.phase === 'draft' && session.cart.length === 0) {
      clearPromo();
    }
  }, [session.phase, session.cart.length]);

  useEffect(() => {
    if (!appliedPromo || session.phase !== 'draft' || session.cart.length === 0) return;
    void validatePosPromo(appliedPromo.code).then((result) => {
      if (!result.ok) {
        clearPromo();
        toast.error(result.error ?? 'Promo no longer applies to this order');
        return;
      }
      setAppliedPromo({
        code: result.code,
        discount: result.discount,
        freeDelivery: result.freeDelivery,
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- revalidate when cart totals change
  }, [subtotal, session.cart.length, session.orderType]);

  const resetAfterHold = () => {
    const orderType = session.orderType;
    session.resetSession();
    if (POS_AUTO_DRAFT_ORDER_TYPES.includes(orderType)) {
      session.startTakeawaySession();
    }
  };

  const invalidatePosQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ['pos-staff-orders', restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ['pos-tables', restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ['pos-held-orders', branchId] });
    void queryClient.invalidateQueries({ queryKey: ['kds-queue', restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ['pos-drive-through-queue', restaurantId, branchId] });
  };

  const holdOrderMutation = useMutation({
    mutationFn: async () => {
      if (session.phase === 'kitchen' && session.activeOrder) {
        return posApi.holdOrder(session.activeOrder.id);
      }
      return posApi.createOrder(buildCreateOrderPayload(true));
    },
    onSuccess: (order) => {
      resetAfterHold();
      setOrderSheetOpen(false);
      setAmendAdds([]);
      setAmendRemoves([]);
      setOrderAmendments([]);
      toast.success(`Order ${order.order_number} held`);
      invalidatePosQueries();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to hold order');
    },
  });

  const recallOrderMutation = useMutation({
    mutationFn: (orderId: number) => posApi.recallOrder(orderId),
    onMutate: (orderId) => {
      setRecallingOrderId(orderId);
    },
    onSuccess: (detail) => {
      const bill = detail.active_bill ?? null;
      const phase = resolvePosResumePhase(detail, bill);
      const table =
        detail.service_type === 'dine_in' && detail.table_number
          ? (tablesQuery.data ?? []).find((entry) => entry.table_number === detail.table_number) ?? null
          : null;
      session.restorePosOrder(detail, { table, phase });
      setOrderAmendments(detail.amendments ?? []);
      setAmendAdds([]);
      setAmendRemoves([]);
      setHeldDrawerOpen(false);
      setOrderSheetOpen(false);
      toast.success(`Recalled order ${detail.order_number}`);
      invalidatePosQueries();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to recall order');
    },
    onSettled: () => {
      setRecallingOrderId(null);
    },
  });

  const applyDiscountMutation = useMutation({
    mutationFn: (payload: {
      type: 'percent' | 'flat';
      value: number;
      reason: string;
      manager_pin?: string;
    }) => {
      if (!session.activeOrder) throw new Error('No active order');
      return posApi.applyDiscount(session.activeOrder.id, payload);
    },
    onSuccess: (bill) => {
      session.setActiveBill(bill);
      setDiscountDialogOpen(false);
      toast.success(
        Number(bill.discount_amount) > 0 ? 'Discount applied' : 'Discount removed',
      );
      invalidatePosQueries();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to apply discount');
    },
  });

  const transferTableMutation = useMutation({
    mutationFn: (newTableId: number) => {
      if (!session.activeOrder) throw new Error('No active order');
      return posApi.transferTable(session.activeOrder.id, { new_table_id: newTableId });
    },
    onMutate: async (newTableId) => {
      if (!restaurantId || !branchId || !session.selectedTable || !session.activeOrder) {
        return {};
      }

      const tablesKey = ['pos-tables', restaurantId, branchId] as const;
      const ordersKey = ['pos-staff-orders', restaurantId, branchId] as const;
      await queryClient.cancelQueries({ queryKey: tablesKey });
      await queryClient.cancelQueries({ queryKey: ordersKey });

      const previousTables = queryClient.getQueryData<Table[]>(tablesKey);
      const previousOrders = queryClient.getQueryData<TakeawayOrderListResponse>(ordersKey);
      const destination = (previousTables ?? []).find((table) => table.id === newTableId);
      const guestCount = session.activeOrder.number_of_guests ?? session.guestCount;

      if (destination) {
        queryClient.setQueryData<Table[]>(tablesKey, (old) =>
          (old ?? []).map((table) => {
            if (table.id === session.selectedTable!.id) {
              return { ...table, status: 'available', guest_count: 0 };
            }
            if (table.id === newTableId) {
              return { ...table, status: 'occupied', guest_count: guestCount };
            }
            return table;
          }),
        );

        queryClient.setQueryData<TakeawayOrderListResponse>(ordersKey, (old) => {
          if (!old) return old;
          return {
            ...old,
            results: old.results.map((order) =>
              order.id === session.activeOrder!.id
                ? { ...order, table_number: destination.table_number }
                : order,
            ),
          };
        });

        session.setSelectedTable(destination);
        session.setActiveOrder({
          ...session.activeOrder,
          table_number: destination.table_number,
        });
      }

      return { previousTables, previousOrders };
    },
    onSuccess: (detail) => {
      const newTable =
        (tablesQuery.data ?? []).find((table) => table.table_number === detail.table_number) ??
        (queryClient.getQueryData<Table[]>(['pos-tables', restaurantId, branchId]) ?? []).find(
          (table) => table.table_number === detail.table_number,
        ) ??
        null;
      if (newTable) {
        session.setSelectedTable(newTable);
      }
      session.setActiveOrder(detail);
      if (detail.active_bill) {
        session.setActiveBill(detail.active_bill);
      }
      setTransferDialogOpen(false);
      toast.success(`Moved to table ${detail.table_number}`);
      invalidatePosQueries();
    },
    onError: (err: unknown, _newTableId, context) => {
      if (context?.previousTables && restaurantId && branchId) {
        queryClient.setQueryData(['pos-tables', restaurantId, branchId], context.previousTables);
      }
      if (context?.previousOrders && restaurantId && branchId) {
        queryClient.setQueryData(['pos-staff-orders', restaurantId, branchId], context.previousOrders);
      }
      toast.error(err instanceof Error ? err.message : 'Failed to transfer table');
    },
  });

  const sendKitchenMutation = useMutation({
    mutationFn: async () => posApi.createOrder(buildCreateOrderPayload(false)),
    onSuccess: (order) => {
      session.setCart([]);
      session.setActiveOrder(order);
      session.advancePhase('kitchen');
      clearPromo();
      setOrderSheetOpen(false);
      toast.success(`Order ${order.order_number} sent to kitchen`);
      if (!printKot(order, branchName)) {
        toast.message('Allow pop-ups to print KOT');
      }
      void queryClient.invalidateQueries({ queryKey: ['pos-staff-orders', restaurantId, branchId] });
      void queryClient.invalidateQueries({ queryKey: ['pos-tables', restaurantId, branchId] });
      void queryClient.invalidateQueries({ queryKey: ['kds-queue', restaurantId, branchId] });
      void queryClient.invalidateQueries({ queryKey: ['pos-drive-through-queue', restaurantId, branchId] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to send to kitchen');
    },
  });

  const handleBillFullyPaid = (bill: PosBill) => {
    session.setActiveBill(bill);
    session.advancePhase('paid');
    if (session.activeOrder) {
      session.setActiveOrder({
        ...session.activeOrder,
        payment_status: 'paid',
        status: 'completed',
      });
    }
    toast.success('Payment recorded');
    void queryClient.invalidateQueries({ queryKey: ['pos-staff-orders', restaurantId, branchId] });
    void queryClient.invalidateQueries({ queryKey: ['pos-tables', restaurantId, branchId] });
  };

  const amendMutation = useMutation({
    mutationFn: async () => {
      if (!session.activeOrder) throw new Error('No active order');
      return posApi.amendOrder(session.activeOrder.id, {
        add_items: amendAdds.map((line) => ({
          menu_item_id: line.menu_item_id,
          ...(line.variant_id != null ? { variant_id: line.variant_id } : {}),
          addon_ids: line.addon_ids,
          quantity: line.quantity,
          ...(line.special_instructions?.trim()
            ? { special_instructions: line.special_instructions.trim() }
            : {}),
        })),
        remove_items: amendRemoves.map((line) => ({
          order_item_id: line.order_item_id,
          quantity: line.quantity,
        })),
      });
    },
    onSuccess: (result) => {
      session.setActiveOrder(result.order);
      setOrderAmendments((prev) => [...prev, result.amendment]);
      setAmendAdds([]);
      setAmendRemoves([]);
      if (result.bill_voided) {
        session.setActiveBill(null);
        toast.message('Bill has been reset — regenerate when ready');
      }
      setLastAmendKot(result.amend_kot_items);
      setLastAmendNumber(result.amend_number);
      setLastAmendAt(Date.now());
      if (
        !printAmendKot({
          orderNumber: result.order.order_number,
          tableNumber: result.order.table_number,
          amendNumber: result.amend_number,
          items: result.amend_kot_items,
          branchName,
        })
      ) {
        toast.message('Allow pop-ups to print amend KOT');
      }
      toast.success('Order amended');
      void queryClient.invalidateQueries({ queryKey: ['pos-staff-orders', restaurantId, branchId] });
      void queryClient.invalidateQueries({ queryKey: ['kds-queue', restaurantId, branchId] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Amend failed');
    },
  });

  const handleStageRemove = (orderItemId: number, name: string, maxQuantity: number) => {
    if (maxQuantity <= 1) {
      setAmendRemoves((prev) => {
        const existing = prev.find((entry) => entry.order_item_id === orderItemId);
        if (existing) return prev;
        return [...prev, { order_item_id: orderItemId, quantity: 1, name, maxQuantity }];
      });
      return;
    }
    setRemovePicker({ id: orderItemId, name, max: maxQuantity });
  };

  const handlePrintReceipt = async () => {
    if (!session.activeOrder || !session.activeBill) return;
    try {
      const data = await posApi.getBillPayments(session.activeBill.id);
      if (!printPosBillReceipt(session.activeOrder, data.bill, data.payments, branchName)) {
        toast.message('Allow pop-ups to print receipt');
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load payments for receipt');
    }
  };

  const generateBillMutation = useMutation({
    mutationFn: async () => {
      if (!session.activeOrder) throw new Error('No active order');
      return posApi.generateBill(session.activeOrder.id);
    },
    onSuccess: (bill) => {
      session.setActiveBill(bill);
      session.advancePhase('billing');
      toast.success('Bill generated');
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to generate bill');
    },
  });

  const guestCountMutation = useMutation({
    mutationFn: async (count: number) => {
      if (session.phase === 'draft' || !session.activeOrder) {
        session.setGuestCount(count);
        return null;
      }
      return posApi.updateOrder(session.activeOrder.id, { guest_count: count });
    },
    onSuccess: (order, count) => {
      if (order) {
        session.setActiveOrder(order);
        session.setGuestCount(order.number_of_guests ?? count);
      } else {
        session.setGuestCount(count);
      }
      setGuestDialogOpen(false);
      setPendingTable(null);
      toast.success('Guest count updated');
      void queryClient.invalidateQueries({ queryKey: ['pos-tables', restaurantId, branchId] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update guest count');
    },
  });

  const handleTableSelect = async (table: Table) => {
    const existing = ordersByTable.get(table.table_number);
    if (existing && table.status === 'occupied') {
      try {
        const detail = await posApi.getOrder(existing.id);
        const bill = detail.active_bill ?? null;
        const phase = resolvePosResumePhase(detail, bill);
        session.resumeTableOrder(table, detail, bill, phase);
        setOrderAmendments(detail.amendments ?? []);
        setAmendAdds([]);
        setAmendRemoves([]);
        toast.message(`Resumed order ${detail.order_number}`);
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Failed to resume order');
      }
      return;
    }
    if (table.status === 'available' || table.status === 'reserved') {
      setPendingTable(table);
      setGuestDialogMode('open');
      setGuestDialogOpen(true);
      return;
    }
    toast.error(`Table ${table.table_number} is ${table.status}`);
  };

  const handleConfirmGuestCount = (count: number) => {
    if (guestDialogMode === 'open' && pendingTable) {
      session.selectTable(pendingTable, count);
      setPendingTable(null);
      setGuestDialogOpen(false);
      return;
    }
    guestCountMutation.mutate(count);
  };

  const handleClose = () => {
    const orderType = session.orderType;
    session.resetSession();
    if (POS_AUTO_DRAFT_ORDER_TYPES.includes(orderType)) {
      session.startTakeawaySession();
    }
    toast.success('Order closed');
  };

  const handleCancelConfirm = async (reason: string) => {
    if (!session.activeOrder) return;
    await cancelOrder({ orderId: session.activeOrder.id, reason: reason || undefined });
  };

  const keyboardModalActions = useMemo(
    () => ({
      closeCustomize: () => setCustomizeItem(null),
      closeMenuDetail: () => setDetailItem(null),
      closeShortcutsHelp: () => setShortcutsHelpOpen(false),
      closeRemovePicker: () => setRemovePicker(null),
      closeDiscount: () => setDiscountDialogOpen(false),
      closeTransfer: () => setTransferDialogOpen(false),
      closeHeldDrawer: () => setHeldDrawerOpen(false),
      closeSplitBill: () => setSplitBillOpen(false),
      closeOrderSheet: () => setOrderSheetOpen(false),
      closeGuestDialog: () => {
        setGuestDialogOpen(false);
        setPendingTable(null);
      },
      closeCancelDialog: () => setCancelDialogOpen(false),
      closeRazorpay: () => setRazorpayOpen(false),
      openShortcutsHelp: () => setShortcutsHelpOpen(true),
    }),
    [],
  );

  const keyboardModalState = useMemo(
    () => ({
      customizeOpen: customizeItem != null,
      menuDetailOpen: detailItem != null,
      shortcutsHelpOpen,
      removePickerOpen: removePicker != null,
      discountOpen: discountDialogOpen,
      transferOpen: transferDialogOpen,
      heldDrawerOpen,
      splitBillOpen,
      orderSheetOpen,
      guestDialogOpen,
      cancelDialogOpen,
      razorpayOpen,
    }),
    [
      customizeItem,
      detailItem,
      shortcutsHelpOpen,
      removePicker,
      discountDialogOpen,
      transferDialogOpen,
      heldDrawerOpen,
      splitBillOpen,
      orderSheetOpen,
      guestDialogOpen,
      cancelDialogOpen,
      razorpayOpen,
    ],
  );

  usePosKeyboardShortcuts({
    searchInputRef,
    cartPanelRef,
    enabled: Boolean(restaurantId && branchId && !needsBranchSelection),
    modals: keyboardModalState,
    modalActions: keyboardModalActions,
    filteredMenu,
    menuHighlightIndex,
    setMenuHighlightIndex,
    canAdjustCartQty: session.phase === 'draft' && session.canAddItems,
    onOpenMenuItem: openMenuItemDetail,
    onIncrementCartLine: incrementCartLine,
    onDecrementCartLine: decrementCartLine,
    onSetCartLineQuantity: setCartLineQuantity,
    onCartLineFocus: setFocusedCartLineKey,
  });

  const renderOrderPanel = (className?: string, attachCartRef = false) => (
    <PosOrderPanel
      className={className}
      subtotal={subtotal}
      tax={tax}
      serviceCharge={serviceCharge}
      serviceChargePercent={posServiceChargePercent}
      gstPercent={null}
      gstNotConfigured={gstNotConfigured}
      taxPreviewMessage={
        draftTaxPending
          ? 'Calculating GST…'
          : draftTaxUnavailable
            ? draftTaxError || 'Tax unavailable for an item in this cart'
            : null
      }
      deliveryFee={deliveryFee}
      deliveryFeeNotConfigured={deliveryFeeNotConfigured}
      checkoutBlocked={deliveryFeeNotConfigured || draftTaxUnavailable || draftTaxPending}
      checkoutBlockMessage={
        deliveryFeeNotConfigured
          ? 'Delivery fee not configured for this branch — contact admin'
          : draftTaxUnavailable
            ? draftTaxError || 'Tax unavailable for an item in this cart'
            : draftTaxPending
              ? 'Calculating GST…'
              : undefined
      }
      grandTotal={grandTotal}
      paymentMethod={paymentMethod}
      onPaymentMethodChange={setPaymentMethod}
      onSendKitchen={() => sendKitchenMutation.mutate()}
      onGenerateBill={() => generateBillMutation.mutate()}
      onPay={() => undefined}
      onBillFullyPaid={handleBillFullyPaid}
      onPrintReceipt={handlePrintReceipt}
      onClose={handleClose}
      onCancel={() => setCancelDialogOpen(true)}
      onHold={() => holdOrderMutation.mutate()}
      onDiscount={() => {
        if (appliedPromo || session.activeOrder?.offer_code) {
          toast.error('Remove the promo code before applying a manual bill discount');
          return;
        }
        setDiscountDialogOpen(true);
      }}
      onTransferTable={() => setTransferDialogOpen(true)}
      onPrintKot={() => {
        if (session.activeOrder) printKot(session.activeOrder, branchName);
      }}
      onReprintAmendKot={() => {
        if (session.activeOrder && lastAmendKot) {
          printAmendKot({
            orderNumber: session.activeOrder.order_number,
            tableNumber: session.activeOrder.table_number,
            amendNumber: lastAmendNumber,
            items: lastAmendKot,
            branchName,
          });
        }
      }}
      showReprintAmendKot={showReprintAmendKot}
      onStageRemoveItem={handleStageRemove}
      onSplitBill={() => {
        setOrderSheetOpen(false);
        setSplitBillOpen(true);
      }}
      amendAdds={amendAdds}
      amendRemoves={amendRemoves}
      onDiscardAmend={() => {
        setAmendAdds([]);
        setAmendRemoves([]);
      }}
      onSendAmend={() => amendMutation.mutate()}
      isAmending={amendMutation.isPending}
      amendments={orderAmendments}
      activeBill={session.activeBill}
      isGeneratingBill={generateBillMutation.isPending}
      promoCode={promoCode}
      onPromoCodeChange={setPromoCode}
      promoCustomerPhone={promoPhone}
      onPromoCustomerPhoneChange={setPromoPhone}
      appliedPromoCode={appliedPromo?.code ?? session.activeOrder?.offer_code ?? null}
      promoDiscount={promoDiscount}
      onApplyPromo={() => void applyPosPromo()}
      promoValidating={promoValidating}
      showPromoInput={session.phase === 'draft'}
      onEditGuestCount={() => {
        setGuestDialogMode('edit');
        setGuestDialogOpen(true);
      }}
      onAddItem={incrementCartLine}
      onRemoveItem={decrementCartLine}
      onUpdateLineNote={updateCartLineNote}
      cartPanelRef={attachCartRef ? cartPanelRef : undefined}
      focusedCartLineKey={focusedCartLineKey}
      onCartLineFocus={setFocusedCartLineKey}
      onRazorpayOpenChange={setRazorpayOpen}
      isSubmitting={
        sendKitchenMutation.isPending ||
        guestCountMutation.isPending ||
        amendMutation.isPending ||
        holdOrderMutation.isPending ||
        applyDiscountMutation.isPending ||
        transferTableMutation.isPending
      }
    />
  );

  if (needsBranchSelection || !branchId || !restaurantId) {
    if (isStaffAuthenticated() && needsBranchSelection) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-white to-orange-50/40 p-6">
          <div className="w-full max-w-lg">
            <StaffBranchGate moduleLabel="POS">
              <span />
            </StaffBranchGate>
          </div>
        </div>
      );
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-white to-orange-50/40 p-6 text-center text-sm text-slate-600">
        <div className="max-w-md rounded-2xl border border-orange-100 bg-white p-8 shadow-sm">
          <p className="font-medium text-slate-900">POS is not ready yet</p>
          <p className="mt-2">
            {isStaffAuthenticated()
              ? 'Your staff account needs a branch assignment. Ask your manager to link you to a branch, then log in again.'
              : 'Select a restaurant and branch from the owner panel before opening POS.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={posContainerRef} className="flex h-[100dvh] flex-col overflow-hidden bg-white outline-none">
      <PosTopBar
        branchName={branchName}
        staffName={staffName}
        heldOrderCount={heldOrdersQuery.data?.length ?? 0}
        onOpenHeldOrders={() => setHeldDrawerOpen(true)}
        onOpenShortcutsHelp={() => setShortcutsHelpOpen(true)}
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {session.showTableFloor ? (
          <div className="min-h-0 min-w-0 flex-1">
            <PosTableFloor
              tables={tablesQuery.data ?? []}
              ordersByTable={ordersByTable}
              onSelectTable={handleTableSelect}
              isLoading={tablesQuery.isLoading && (tablesQuery.data ?? []).length === 0}
            />
          </div>
        ) : session.showDriveThroughQueue ? (
          <div className="min-h-0 min-w-0 flex-1">
            <PosDriveThroughQueue
              restaurantId={restaurantId}
              branchId={branchId}
              onNewOrder={() => session.startTakeawaySession()}
            />
          </div>
        ) : session.showMenu ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
            <PosCategoryRail
              orientation="vertical"
              className="hidden lg:flex"
              categories={activeCategories}
              selectedId={categoryId}
              onSelect={setCategoryId}
              isLoading={categoriesQuery.isLoading}
            />
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              <PosCategoryRail
                orientation="horizontal"
                className="lg:hidden"
                categories={activeCategories}
                selectedId={categoryId}
                onSelect={setCategoryId}
                isLoading={categoriesQuery.isLoading}
              />
              <div className="shrink-0 border-b border-orange-100 bg-white px-3 py-2.5 md:px-4 md:py-3">
                <div className="relative w-full max-w-xl">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search menu… (F2 or /)"
                    className="h-11 w-full rounded-xl border border-orange-100 pl-10 pr-4 text-base outline-none focus:border-[#FF5722] focus:ring-2 focus:ring-[#FF5722]/15"
                  />
                </div>
              </div>
              <div
                className={cn(
                  'min-h-0 flex-1 overflow-y-auto bg-white',
                  showOrderChrome && 'pb-[4.75rem] lg:pb-0',
                )}
              >
                <PosMenuGrid
                  items={filteredMenu}
                  qtyByKey={qtyByKey}
                  highlightedItemId={highlightedMenuItemId}
                  onItemClick={openMenuItemDetail}
                  disabled={!session.canAddItems}
                  isLoading={itemsQuery.isLoading && (itemsQuery.data ?? []).length === 0}
                />
              </div>
            </main>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center px-4 text-center text-sm text-slate-500">
            Select order type to continue
          </div>
        )}

        {showOrderChrome ? (
          <div className="hidden min-h-0 shrink-0 lg:flex">{renderOrderPanel(undefined, !orderSheetOpen)}</div>
        ) : null}
      </div>

      {showOrderChrome ? (
        <>
          {!splitBillOpen ? (
            <PosMobileOrderBar
              itemCount={cartItemCount}
              grandTotal={grandTotal}
              orderLabel={session.activeOrder?.order_number ?? null}
              phase={session.phase}
              onOpen={() => setOrderSheetOpen(true)}
            />
          ) : null}
          <Sheet open={orderSheetOpen} onOpenChange={setOrderSheetOpen}>
            <SheetContent
              side="bottom"
              className="flex h-[min(92dvh,820px)] flex-col gap-0 overflow-hidden rounded-t-2xl border-orange-100 p-0 [&>button]:right-3 [&>button]:top-3 [&>button]:z-10"
            >
              {renderOrderPanel('h-full border-0 shadow-none', orderSheetOpen)}
            </SheetContent>
          </Sheet>
        </>
      ) : null}

      {session.activeOrder ? (
        <PosSplitBillModal
          open={splitBillOpen}
          order={session.activeOrder}
          onClose={() => setSplitBillOpen(false)}
          onAllPaid={() => {
            setSplitBillOpen(false);
            handleBillFullyPaid({
              ...(session.activeBill ?? { id: 0, order_id: session.activeOrder!.id, total: session.activeOrder!.total_amount }),
              status: 'paid',
            } as PosBill);
            session.setActiveOrder({
              ...session.activeOrder!,
              payment_status: 'paid',
              status: 'completed',
              is_split: true,
            });
          }}
        />
      ) : null}

      <PosAmendRemovePicker
        open={removePicker != null}
        itemName={removePicker?.name ?? ''}
        maxQuantity={removePicker?.max ?? 1}
        onCancel={() => setRemovePicker(null)}
        onConfirm={(qty) => {
          if (!removePicker) return;
          setAmendRemoves((prev) => {
            const existing = prev.find((entry) => entry.order_item_id === removePicker.id);
            if (existing) {
              return prev.map((entry) =>
                entry.order_item_id === removePicker.id ? { ...entry, quantity: qty } : entry,
              );
            }
            return [
              ...prev,
              {
                order_item_id: removePicker.id,
                quantity: qty,
                name: removePicker.name,
                maxQuantity: removePicker.max,
              },
            ];
          });
          setRemovePicker(null);
        }}
      />

      <PosMenuItemDialog
        item={detailItem}
        open={detailItem != null}
        onOpenChange={(open) => !open && setDetailItem(null)}
        qty={detailItemQty}
        onAdd={addMenuItem}
        onRemove={removeMenuItemFromGrid}
        onCustomize={(item) => {
          setDetailItem(null);
          setCustomizeItem(item);
        }}
        disabled={!session.canAddItems}
      />

      <MenuItemCustomizeSheet
        item={customizeItem ? toApiMenuItem(customizeItem) : null}
        open={customizeItem != null}
        onOpenChange={(open) => !open && setCustomizeItem(null)}
        branchId={branchId}
        serviceType={session.orderType === 'delivery' ? 'delivery' : 'dine_in'}
        confirmLabel="Add to order"
        onConfirm={async (payload) => {
          if (!customizeItem) return;
          addCartLine(customizeItem, payload);
          setCustomizeItem(null);
        }}
      />

      <PosGuestCountDialog
        open={guestDialogOpen}
        onOpenChange={(open) => {
          setGuestDialogOpen(open);
          if (!open) setPendingTable(null);
        }}
        tableNumber={pendingTable?.table_number ?? session.selectedTable?.table_number ?? ''}
        capacity={pendingTable?.capacity ?? session.selectedTable?.capacity ?? 1}
        initialCount={
          guestDialogMode === 'open'
            ? 1
            : session.activeOrder?.number_of_guests ?? session.guestCount
        }
        title={guestDialogMode === 'open' ? `Open Table ${pendingTable?.table_number ?? ''}` : 'Edit guest count'}
        description={
          guestDialogMode === 'open'
            ? 'Set the number of guests before starting the order.'
            : 'Update covers for this dine-in order.'
        }
        confirmLabel={guestDialogMode === 'open' ? 'Open table' : 'Save'}
        isSubmitting={guestDialogMode === 'edit' && guestCountMutation.isPending}
        onConfirm={handleConfirmGuestCount}
      />

      <PosCancelOrderDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        orderType={session.orderType}
        onConfirm={(reason) => void handleCancelConfirm(reason)}
        isSubmitting={isCancelling}
      />

      <PosHeldOrdersDrawer
        open={heldDrawerOpen}
        onOpenChange={setHeldDrawerOpen}
        orders={heldOrdersQuery.data ?? []}
        isLoading={heldOrdersQuery.isLoading}
        isRecallingId={recallingOrderId}
        onRecall={(orderId) => recallOrderMutation.mutate(orderId)}
      />

      <PosDiscountModal
        open={discountDialogOpen}
        onOpenChange={setDiscountDialogOpen}
        bill={session.activeBill}
        autoLimitPercent={posDiscountAutoLimitPercent}
        hasManagerPin={branchHasManagerPin}
        isSubmitting={applyDiscountMutation.isPending}
        onSubmit={(payload) => applyDiscountMutation.mutate(payload)}
      />

      <PosTransferTableModal
        open={transferDialogOpen}
        onOpenChange={setTransferDialogOpen}
        tables={tablesQuery.data ?? []}
        currentTableId={session.selectedTable?.id ?? null}
        isSubmitting={transferTableMutation.isPending}
        onSelectTable={(table) => transferTableMutation.mutate(table.id)}
      />

      <PosKeyboardShortcutsHelp open={shortcutsHelpOpen} onOpenChange={setShortcutsHelpOpen} />
    </div>
  );
}

const PosWarehouseGate = ({ children }: { children: React.ReactNode }) => {
  const ownerPanel = useOwnerPanelContext(true);
  if (ownerPanel?.activeBranch?.is_warehouse) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-center text-white">
        <div className="max-w-md rounded-3xl border border-white/10 bg-white/5 p-8">
          <h1 className="text-2xl font-semibold">POS unavailable for warehouse</h1>
          <p className="mt-3 text-sm text-white/70">
            {ownerPanel.activeBranch.name} is a central warehouse branch. Switch to a customer-facing
            branch to use POS.
          </p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
};

const POS = () => (
  <PosSessionProvider>
    <PosWarehouseGate>
      <PosWorkspace />
    </PosWarehouseGate>
  </PosSessionProvider>
);

export default POS;
