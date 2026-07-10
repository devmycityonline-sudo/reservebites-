import { useCallback, useEffect, useRef, type RefObject } from 'react';

import { isEditableKeyboardTarget, isSearchInputTarget } from '@/lib/posKeyboardUtils';
import type { MenuItem } from '@/types/menu';

export type PosKeyboardModalState = {
  customizeOpen: boolean;
  menuDetailOpen: boolean;
  shortcutsHelpOpen: boolean;
  removePickerOpen: boolean;
  discountOpen: boolean;
  transferOpen: boolean;
  heldDrawerOpen: boolean;
  splitBillOpen: boolean;
  orderSheetOpen: boolean;
  guestDialogOpen: boolean;
  cancelDialogOpen: boolean;
  razorpayOpen: boolean;
};

export type PosKeyboardModalActions = {
  closeCustomize: () => void;
  closeMenuDetail: () => void;
  closeShortcutsHelp: () => void;
  closeRemovePicker: () => void;
  closeDiscount: () => void;
  closeTransfer: () => void;
  closeHeldDrawer: () => void;
  closeSplitBill: () => void;
  closeOrderSheet: () => void;
  closeGuestDialog: () => void;
  closeCancelDialog: () => void;
  closeRazorpay: () => void;
  openShortcutsHelp: () => void;
};

type UsePosKeyboardShortcutsOptions = {
  searchInputRef: RefObject<HTMLInputElement | null>;
  cartPanelRef: RefObject<HTMLElement | null>;
  enabled: boolean;
  modals: PosKeyboardModalState;
  modalActions: PosKeyboardModalActions;
  filteredMenu: MenuItem[];
  menuHighlightIndex: number;
  setMenuHighlightIndex: React.Dispatch<React.SetStateAction<number>>;
  canAdjustCartQty: boolean;
  onOpenMenuItem: (item: MenuItem) => void;
  onIncrementCartLine: (lineKey: string) => void;
  onDecrementCartLine: (lineKey: string) => void;
  onSetCartLineQuantity: (lineKey: string, quantity: number) => void;
  onCartLineFocus: (lineKey: string | null) => void;
};

const QTY_BUFFER_MS = 800;

export function usePosKeyboardShortcuts({
  searchInputRef,
  cartPanelRef,
  enabled,
  modals,
  modalActions,
  filteredMenu,
  menuHighlightIndex,
  setMenuHighlightIndex,
  canAdjustCartQty,
  onOpenMenuItem,
  onIncrementCartLine,
  onDecrementCartLine,
  onSetCartLineQuantity,
  onCartLineFocus,
}: UsePosKeyboardShortcutsOptions) {
  const qtyBufferRef = useRef<{ lineKey: string; digits: string; timer: ReturnType<typeof setTimeout> | null }>({
    lineKey: '',
    digits: '',
    timer: null,
  });

  const focusSearch = useCallback(() => {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [searchInputRef]);

  const focusCart = useCallback(() => {
    const panel = cartPanelRef.current;
    if (!panel) return;
    const firstLine = panel.querySelector<HTMLElement>('[data-pos-cart-line]');
    if (firstLine) {
      firstLine.focus();
      const lineKey = firstLine.getAttribute('data-pos-cart-line');
      onCartLineFocus(lineKey);
      return;
    }
    panel.focus();
    onCartLineFocus(null);
  }, [cartPanelRef, onCartLineFocus]);

  const closeTopmostModal = useCallback((): boolean => {
    const closers: Array<() => void> = [];
    if (modals.customizeOpen) closers.push(modalActions.closeCustomize);
    if (modals.menuDetailOpen) closers.push(modalActions.closeMenuDetail);
    if (modals.shortcutsHelpOpen) closers.push(modalActions.closeShortcutsHelp);
    if (modals.removePickerOpen) closers.push(modalActions.closeRemovePicker);
    if (modals.razorpayOpen) closers.push(modalActions.closeRazorpay);
    if (modals.discountOpen) closers.push(modalActions.closeDiscount);
    if (modals.transferOpen) closers.push(modalActions.closeTransfer);
    if (modals.guestDialogOpen) closers.push(modalActions.closeGuestDialog);
    if (modals.cancelDialogOpen) closers.push(modalActions.closeCancelDialog);
    if (modals.splitBillOpen) closers.push(modalActions.closeSplitBill);
    if (modals.heldDrawerOpen) closers.push(modalActions.closeHeldDrawer);
    if (modals.orderSheetOpen) closers.push(modalActions.closeOrderSheet);

    if (closers.length === 0) return false;
    closers[0]();
    return true;
  }, [modals, modalActions]);

  const applyQtyBuffer = useCallback(
    (lineKey: string) => {
      const buffer = qtyBufferRef.current;
      const parsed = Number(buffer.digits);
      if (!Number.isFinite(parsed) || parsed <= 0) return;
      onSetCartLineQuantity(lineKey, Math.min(parsed, 99));
      buffer.digits = '';
      buffer.lineKey = '';
      if (buffer.timer) {
        clearTimeout(buffer.timer);
        buffer.timer = null;
      }
    },
    [onSetCartLineQuantity],
  );

  const queueQtyDigit = useCallback(
    (lineKey: string, digit: string) => {
      const buffer = qtyBufferRef.current;
      if (buffer.timer) clearTimeout(buffer.timer);
      if (buffer.lineKey !== lineKey) {
        buffer.lineKey = lineKey;
        buffer.digits = digit;
      } else {
        buffer.digits = `${buffer.digits}${digit}`.slice(0, 2);
      }
      buffer.timer = setTimeout(() => applyQtyBuffer(lineKey), QTY_BUFFER_MS);
    },
    [applyQtyBuffer],
  );

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const editable = isEditableKeyboardTarget(target);
      const inSearch = isSearchInputTarget(target, searchInputRef);

      if (event.key === 'Escape') {
        const closed = closeTopmostModal();
        if (closed) {
          event.preventDefault();
          event.stopPropagation();
          window.setTimeout(() => focusCart(), 0);
        }
        return;
      }

      if (event.key === 'F2') {
        event.preventDefault();
        focusSearch();
        return;
      }

      if (event.key === '/' && !editable) {
        event.preventDefault();
        focusSearch();
        return;
      }

      if (event.key === '?' && !editable && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        modalActions.openShortcutsHelp();
        return;
      }

      if (inSearch) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          if (filteredMenu.length === 0) return;
          setMenuHighlightIndex((prev) => (prev < 0 ? 0 : Math.min(prev + 1, filteredMenu.length - 1)));
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          if (filteredMenu.length === 0) return;
          setMenuHighlightIndex((prev) => (prev <= 0 ? 0 : prev - 1));
          return;
        }
        if (event.key === 'Enter') {
          event.preventDefault();
          const index = menuHighlightIndex >= 0 ? menuHighlightIndex : 0;
          const item = filteredMenu[index];
          if (item) onOpenMenuItem(item);
          return;
        }
      }

      if (editable || !canAdjustCartQty) return;

      const cartLineEl =
        target instanceof HTMLElement ? target.closest<HTMLElement>('[data-pos-cart-line]') : null;
      if (!cartLineEl) return;

      const lineKey = cartLineEl.getAttribute('data-pos-cart-line');
      if (!lineKey) return;

      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        onIncrementCartLine(lineKey);
        return;
      }
      if (event.key === '-') {
        event.preventDefault();
        onDecrementCartLine(lineKey);
        return;
      }
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        queueQtyDigit(lineKey, event.key);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const buffer = qtyBufferRef.current;
      if (buffer.timer) clearTimeout(buffer.timer);
    };
  }, [
    enabled,
    searchInputRef,
    closeTopmostModal,
    focusSearch,
    focusCart,
    modalActions,
    filteredMenu,
    menuHighlightIndex,
    setMenuHighlightIndex,
    canAdjustCartQty,
    onOpenMenuItem,
    onIncrementCartLine,
    onDecrementCartLine,
    queueQtyDigit,
  ]);

  useEffect(() => {
    if (menuHighlightIndex >= filteredMenu.length) {
      setMenuHighlightIndex(filteredMenu.length > 0 ? filteredMenu.length - 1 : -1);
    }
  }, [filteredMenu.length, menuHighlightIndex, setMenuHighlightIndex]);

  return { focusSearch, focusCart };
}
