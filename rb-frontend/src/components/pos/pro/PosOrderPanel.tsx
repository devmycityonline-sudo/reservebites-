import { formatDistanceToNow } from 'date-fns';
import { Car, CreditCard, MapPin, MessageSquare, Minus, PauseCircle, Pencil, Phone, Plus, Printer, Receipt, Send, Shuffle, Tag, User, X } from 'lucide-react';
import { useState, type RefObject } from 'react';

import PosAmendBasket from '@/components/pos/pro/PosAmendBasket';
import PosPaymentSection from '@/components/pos/pro/PosPaymentSection';
import { usePosSession } from '@/context/PosSessionContext';
import { POS_DRIVE_THROUGH_VEHICLE_TYPES } from '@/lib/driveThroughQueue';
import {
  cartLineKey,
  ORDER_STATUS_CHIP_COLOR,
  ORDER_STATUS_CHIP_LABEL,
  orderStatusChip,
  type PosCartItem,
} from '@/lib/posMenu';
import { POS_ORANGE, posActivePill, posPrimaryBtn } from '@/lib/posTheme';
import { cn } from '@/lib/utils';
import {
  POS_ORDER_TYPE_META,
  POS_PHASE_LABEL,
  type PosBill,
  type PosPaymentMethod,
} from '@/types/pos';
import type { OrderAmendment } from '@/types/order';
import { isOrderAmendable, type StagedAmendRemove } from '@/lib/posAmend';

type PosOrderPanelProps = {
  subtotal: number;
  tax: number;
  serviceCharge?: number;
  serviceChargePercent?: number;
  gstPercent?: number | null;
  gstNotConfigured?: boolean;
  taxPreviewMessage?: string | null;
  deliveryFee?: number;
  deliveryFeeNotConfigured?: boolean;
  checkoutBlocked?: boolean;
  checkoutBlockMessage?: string;
  grandTotal: number;
  paymentMethod: PosPaymentMethod;
  onPaymentMethodChange: (m: PosPaymentMethod) => void;
  onSendKitchen: () => void;
  onGenerateBill: () => void;
  onPay: () => void;
  onBillFullyPaid?: (bill: PosBill) => void;
  onPrintReceipt?: () => void;
  onClose: () => void;
  onCancel?: () => void;
  onHold?: () => void;
  onDiscount?: () => void;
  onTransferTable?: () => void;
  onPrintKot: () => void;
  onReprintAmendKot?: () => void;
  showReprintAmendKot?: boolean;
  onStageRemoveItem?: (orderItemId: number, name: string, maxQuantity: number) => void;
  onSplitBill?: () => void;
  amendAdds?: PosCartItem[];
  amendRemoves?: StagedAmendRemove[];
  onDiscardAmend?: () => void;
  onSendAmend?: () => void;
  isAmending?: boolean;
  amendments?: OrderAmendment[];
  onAddItem: (lineKey: string) => void;
  onRemoveItem: (lineKey: string) => void;
  onUpdateLineNote?: (lineKey: string, note: string) => void;
  onEditGuestCount?: () => void;
  isSubmitting?: boolean;
  activeBill?: PosBill | null;
  isGeneratingBill?: boolean;
  className?: string;
  cartPanelRef?: RefObject<HTMLElement | null>;
  focusedCartLineKey?: string | null;
  onCartLineFocus?: (lineKey: string) => void;
  onRazorpayOpenChange?: (open: boolean) => void;
  showPromoInput?: boolean;
  promoCode?: string;
  onPromoCodeChange?: (code: string) => void;
  promoCustomerPhone?: string;
  onPromoCustomerPhoneChange?: (phone: string) => void;
  appliedPromoCode?: string | null;
  promoDiscount?: number;
  onApplyPromo?: () => void;
  promoValidating?: boolean;
};

const formatRupee = (n: number) => `₹${n.toLocaleString('en-IN')}`;

const fieldClass =
  'h-10 w-full rounded-lg border border-orange-100 bg-white px-3 text-sm outline-none focus:border-[#FF5722] focus:ring-2 focus:ring-[#FF5722]/15';

const PAYMENT_METHODS: { id: PosPaymentMethod; label: string }[] = [
  { id: 'cash', label: 'Cash' },
  { id: 'card', label: 'Card' },
  { id: 'upi', label: 'UPI' },
];

const PosOrderPanel = ({
  subtotal,
  tax,
  serviceCharge = 0,
  serviceChargePercent = 0,
  gstPercent = null,
  gstNotConfigured = false,
  taxPreviewMessage = null,
  deliveryFee = 0,
  deliveryFeeNotConfigured = false,
  checkoutBlocked = false,
  checkoutBlockMessage,
  grandTotal,
  paymentMethod,
  onPaymentMethodChange,
  onSendKitchen,
  onGenerateBill,
  onPay,
  onBillFullyPaid,
  onPrintReceipt,
  onClose,
  onCancel,
  onHold,
  onDiscount,
  onTransferTable,
  onPrintKot,
  onReprintAmendKot,
  showReprintAmendKot,
  onStageRemoveItem,
  onSplitBill,
  amendAdds = [],
  amendRemoves = [],
  onDiscardAmend,
  onSendAmend,
  isAmending,
  amendments = [],
  onAddItem,
  onRemoveItem,
  onUpdateLineNote,
  onEditGuestCount,
  isSubmitting,
  activeBill,
  isGeneratingBill,
  className,
  cartPanelRef,
  focusedCartLineKey,
  onCartLineFocus,
  onRazorpayOpenChange,
  showPromoInput = false,
  promoCode = '',
  onPromoCodeChange,
  promoCustomerPhone = '',
  onPromoCustomerPhoneChange,
  appliedPromoCode = null,
  promoDiscount = 0,
  onApplyPromo,
  promoValidating = false,
}: PosOrderPanelProps) => {
  const {
    phase,
    orderType,
    selectedTable,
    guestCount,
    cart,
    activeOrder,
    sessionStartedAt,
    canSendKitchen,
    canGenerateBill,
    canPay,
    canClose,
    canAddItems,
    deliveryCustomer,
    setDeliveryCustomer,
    vehicleInfo,
    setVehicleInfo,
  } = usePosSession();

  const typeMeta = POS_ORDER_TYPE_META[orderType];
  const hasSession = phase !== 'idle';
  const displayGuestCount = activeOrder?.number_of_guests ?? guestCount;
  const canEditGuestCount =
    orderType === 'dine_in' &&
    Boolean(selectedTable) &&
    phase !== 'paid' &&
    !activeBill &&
    activeOrder?.payment_status !== 'paid' &&
    Boolean(onEditGuestCount);

  const canCancelOrder =
    Boolean(activeOrder) &&
    activeOrder?.payment_status !== 'paid' &&
    activeOrder?.status !== 'cancelled' &&
    activeOrder?.status !== 'completed' &&
    phase !== 'paid' &&
    phase !== 'draft' &&
    Boolean(onCancel);

  const isAmendMode =
    phase === 'kitchen' &&
    Boolean(activeOrder) &&
    isOrderAmendable(activeOrder?.status) &&
    activeOrder?.payment_status !== 'paid' &&
    !activeBill;

  const canSplitBill =
    orderType === 'dine_in' &&
    Boolean(activeOrder) &&
    activeOrder?.payment_status !== 'paid' &&
    activeOrder?.status !== 'cancelled' &&
    phase !== 'paid' &&
    Boolean(onSplitBill);

  const canHold =
    Boolean(onHold) &&
    !activeBill &&
    activeOrder?.payment_status !== 'paid' &&
    ((phase === 'draft' && cart.length > 0) ||
      (phase === 'kitchen' && Boolean(activeOrder)));

  const canDiscount =
    phase === 'billing' &&
    Boolean(activeBill) &&
    activeBill?.status === 'unpaid' &&
    Number(activeBill?.amount_paid ?? 0) === 0 &&
    Boolean(onDiscount);

  const canTransferTable =
    orderType === 'dine_in' &&
    Boolean(selectedTable) &&
    Boolean(activeOrder) &&
    !activeOrder?.is_held &&
    activeOrder?.payment_status !== 'paid' &&
    phase !== 'paid' &&
    phase !== 'draft' &&
    Boolean(onTransferTable);

  const [amendmentsExpanded, setAmendmentsExpanded] = useState(false);
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  type DisplayLine = PosCartItem & { lineKey: string; addon_labels?: string[] };

  const displayItems: DisplayLine[] =
    phase === 'draft'
      ? cart.map((line) => ({ ...line, lineKey: cartLineKey(line) }))
      : (activeOrder?.items
          .filter((item) => item.item_status !== 'cancelled')
          .map((item) => ({
          menu_item_id: item.menu_item ?? 0,
          name: item.menu_item_name,
          image: item.menu_item_image || '',
          variant_id: item.variant,
          variant_name: item.variant_name || null,
          addon_ids: (item.selected_addons ?? []).map((addon) => addon.id).filter(Boolean) as number[],
          addon_names: (item.selected_addons ?? []).map((addon) => addon.name),
          addon_labels: (item.selected_addons ?? []).map((addon) => addon.name),
          quantity: item.quantity,
          unit_price: Number(item.unit_price),
          special_instructions: item.special_instructions || '',
          lineKey: `${item.id}`,
        })) ?? []);

  const kitchenChip = activeOrder ? orderStatusChip(activeOrder.status) : null;
  const showBillBreakdown = Boolean(activeBill);
  const billSubtotal = Number(activeBill?.subtotal ?? subtotal);
  const billServiceCharge = Number(activeBill?.service_charge_amount ?? 0);
  const billServiceChargePercent = Number(activeBill?.service_charge_percent ?? 0);
  const billGst = Number(activeBill?.gst_amount ?? tax);
  const billGstPercent =
    activeBill?.gst_percent != null && activeBill.gst_percent !== ''
      ? Number(activeBill.gst_percent)
      : null;
  const billDiscount = Number(activeBill?.discount_amount ?? 0);
  const billDeliveryFee = Number(activeBill?.delivery_fee ?? deliveryFee);
  const billTotal = Number(activeBill?.total ?? grandTotal);

  if (!hasSession) {
    return (
      <aside
        className={cn(
          'flex w-full shrink-0 flex-col border-l border-orange-100 bg-gradient-to-b from-white to-orange-50/40 lg:w-[320px] xl:w-[360px]',
          className,
        )}
      >
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5722] shadow-sm">
            <Receipt className="h-7 w-7" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800">No active order</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {orderType === 'dine_in'
                ? 'Pick a table from the floor plan to begin'
                : orderType === 'takeaway'
                  ? 'Add items and send to kitchen'
                  : orderType === 'drive_through'
                    ? 'Enter vehicle details and add items'
                    : 'Enter customer details and add items'}
            </p>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      ref={cartPanelRef}
      tabIndex={-1}
      className={cn(
        'flex w-full shrink-0 flex-col border-l border-orange-100 bg-white shadow-[-4px_0_24px_rgba(255,87,34,0.06)] lg:w-[320px] xl:w-[360px] outline-none',
        className,
      )}
    >
      {/* Header */}
      <div className="shrink-0 border-b border-orange-100 bg-orange-50/40 p-3.5 md:p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF5722]">
              {typeMeta.label} · {POS_PHASE_LABEL[phase]}
            </p>
            <p className="text-lg font-bold text-slate-900">
              {activeOrder?.order_number ?? 'New order'}
            </p>
          </div>
          {kitchenChip ? (
            <span
              className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold uppercase text-white"
              style={{ backgroundColor: ORDER_STATUS_CHIP_COLOR[kitchenChip] }}
            >
              {ORDER_STATUS_CHIP_LABEL[kitchenChip]}
            </span>
          ) : null}
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-sm text-slate-600">
          {selectedTable && orderType === 'dine_in' ? (
            <span className="rounded-full bg-orange-50 px-2.5 py-0.5 font-semibold text-[#FF5722] ring-1 ring-orange-100">
              Table {selectedTable.table_number} · {displayGuestCount} Guests
              {canEditGuestCount ? (
                <button
                  type="button"
                  onClick={onEditGuestCount}
                  className="ml-1 inline-flex rounded p-0.5 align-middle text-[#FF5722]/70 hover:bg-white"
                  aria-label="Edit guest count"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              ) : null}
              {canTransferTable ? (
                <button
                  type="button"
                  onClick={onTransferTable}
                  className="ml-1.5 inline-flex items-center gap-0.5 rounded px-1 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-[#FF5722]/80 hover:bg-white"
                >
                  <Shuffle className="h-3 w-3" />
                  Transfer
                </button>
              ) : null}
            </span>
          ) : null}
          {orderType === 'drive_through' && activeOrder?.customer_vehicle_number ? (
            <span className="rounded-full bg-orange-50 px-2.5 py-0.5 font-semibold text-[#FF5722]">
              {activeOrder.customer_vehicle_number}
            </span>
          ) : null}
          {sessionStartedAt ? (
            <span className="text-slate-400">
              {formatDistanceToNow(sessionStartedAt, { addSuffix: true })}
            </span>
          ) : null}
          {showReprintAmendKot && onReprintAmendKot ? (
            <button
              type="button"
              onClick={onReprintAmendKot}
              className="w-full text-left text-[10px] font-semibold text-[#FF5722] underline"
            >
              Reprint Amend KOT
            </button>
          ) : null}
        </div>

        {phase === 'draft' && orderType === 'delivery' ? (
          <div className="mt-3 space-y-2 border-t border-orange-100 pt-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF5722]">
              Delivery details
            </p>
            <div className="relative">
              <User className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={deliveryCustomer.name}
                onChange={(e) =>
                  setDeliveryCustomer((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Customer name"
                className={fieldClass + ' pl-7'}
              />
            </div>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={deliveryCustomer.phone}
                onChange={(e) =>
                  setDeliveryCustomer((prev) => ({ ...prev, phone: e.target.value }))
                }
                placeholder="Phone number"
                className={fieldClass + ' pl-7'}
              />
            </div>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={deliveryCustomer.city}
                onChange={(e) =>
                  setDeliveryCustomer((prev) => ({ ...prev, city: e.target.value }))
                }
                placeholder="City (required)"
                className={fieldClass + ' pl-7'}
              />
            </div>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
              <textarea
                value={deliveryCustomer.address}
                onChange={(e) =>
                  setDeliveryCustomer((prev) => ({ ...prev, address: e.target.value }))
                }
                placeholder="Delivery address"
                rows={2}
                className={fieldClass + ' resize-none py-1.5 pl-7'}
              />
            </div>
          </div>
        ) : null}

        {phase === 'draft' && orderType === 'drive_through' ? (
          <div className="mt-3 space-y-2 border-t border-orange-100 pt-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF5722]">
              Vehicle details
            </p>
            <div className="relative">
              <Car className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={vehicleInfo.number}
                onChange={(e) =>
                  setVehicleInfo((prev) => ({ ...prev, number: e.target.value.toUpperCase() }))
                }
                placeholder="Vehicle number (e.g. MH12AB1234)"
                className={fieldClass + ' pl-7 uppercase'}
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {POS_DRIVE_THROUGH_VEHICLE_TYPES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() =>
                    setVehicleInfo((prev) => ({ ...prev, type: option.value }))
                  }
                  className={cn(
                    'rounded-lg border px-2 py-1 text-[10px] font-semibold',
                    vehicleInfo.type === option.value
                      ? posActivePill + ' border-transparent'
                      : 'border-orange-100 text-slate-600 hover:border-[#FF5722]/40',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <input
              value={vehicleInfo.color}
              onChange={(e) => setVehicleInfo((prev) => ({ ...prev, color: e.target.value }))}
              placeholder="Color (optional)"
              className={fieldClass}
            />
          </div>
        ) : null}
      </div>

      {/* Line items */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {displayItems.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">Add items from menu</p>
        ) : (
          <ul className="space-y-1.5">
            {displayItems.map((line) => {
              const orderItemId = Number(line.lineKey);
              const stagedRemove = amendRemoves.find((entry) => entry.order_item_id === orderItemId);
              const lineNote = line.special_instructions?.trim() ?? '';
              const canEditNote = phase === 'draft' && canAddItems && Boolean(onUpdateLineNote);
              const isEditingNote = editingNoteKey === line.lineKey;

              const openNoteEditor = () => {
                setEditingNoteKey(line.lineKey);
                setDraftNote(lineNote);
              };

              const saveNote = () => {
                onUpdateLineNote?.(line.lineKey, draftNote);
                setEditingNoteKey(null);
                setDraftNote('');
              };

              return (
              <li
                key={line.lineKey}
                data-pos-cart-line={line.lineKey}
                tabIndex={phase === 'draft' && canAddItems ? 0 : -1}
                onFocus={() => onCartLineFocus?.(line.lineKey)}
                className={cn(
                  'rounded-xl border p-2 outline-none focus:ring-2 focus:ring-[#FF5722]/40',
                  stagedRemove ? 'border-red-100 bg-red-50/50 line-through opacity-70' : 'border-orange-50 bg-orange-50/30',
                  focusedCartLineKey === line.lineKey && 'ring-2 ring-[#FF5722]/50',
                )}
              >
                <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">{line.name}</p>
                  {line.variant_name ? (
                    <p className="text-xs text-slate-500 sm:text-sm">{line.variant_name}</p>
                  ) : null}
                  {(line.addon_names ?? line.addon_labels ?? []).map((addonName) => (
                    <p key={addonName} className="pl-1 text-[10px] text-slate-400">
                      + {addonName}
                    </p>
                  ))}
                  {lineNote && !isEditingNote ? (
                    <p className="mt-0.5 pl-1 text-[10px] italic text-amber-800">↳ {lineNote}</p>
                  ) : null}
                  {isEditingNote ? (
                    <div className="mt-1 space-y-1">
                      <input
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                        placeholder="e.g. less spicy, no onion"
                        maxLength={500}
                        className={fieldClass}
                        autoFocus
                      />
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={saveNote}
                          className="rounded-md bg-[#FF5722] px-2 py-0.5 text-[10px] font-semibold text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteKey(null);
                            setDraftNote('');
                          }}
                          className="rounded-md border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                  <p className="text-sm text-slate-500">{formatRupee(line.unit_price)}</p>
                  {phase !== 'draft' && activeOrder && !isAmendMode ? (
                    <p className="text-[10px] text-emerald-600">✓ Sent to kitchen</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {canEditNote && !isEditingNote ? (
                    <button
                      type="button"
                      onClick={openNoteEditor}
                      title={lineNote ? 'Edit note' : 'Add note'}
                      className={cn(
                        'flex h-6 w-6 items-center justify-center rounded border',
                        lineNote
                          ? 'border-amber-200 bg-amber-50 text-amber-700'
                          : 'border-slate-200 text-slate-500 hover:border-[#FF5722]/40',
                      )}
                    >
                      <MessageSquare className="h-3 w-3" />
                    </button>
                  ) : null}
                {phase === 'draft' && canAddItems ? (
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => onRemoveItem(line.lineKey)}
                      className="flex h-6 w-6 items-center justify-center rounded border border-slate-200"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center text-sm font-bold">{line.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onAddItem(line.lineKey)}
                      className={cn('flex h-6 w-6 items-center justify-center rounded text-white', posPrimaryBtn)}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                ) : isAmendMode && onStageRemoveItem ? (
                  <div className="flex items-center gap-1">
                    <span className="text-sm font-bold text-slate-900">×{line.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onStageRemoveItem(orderItemId, line.name, line.quantity)}
                      className="flex h-6 w-6 items-center justify-center rounded border border-red-200 text-red-600"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <span className="text-sm font-bold text-slate-900">×{line.quantity}</span>
                )}
                </div>
                </div>
              </li>
            );
            })}
          </ul>
        )}

        {amendments.length > 0 ? (
          <div className="mt-3 border-t border-orange-100 pt-2">
            <button
              type="button"
              onClick={() => setAmendmentsExpanded((v) => !v)}
              className="text-[10px] font-semibold text-slate-500"
            >
              {amendmentsExpanded ? '▼' : '▶'} Amendments ({amendments.length})
            </button>
            {amendmentsExpanded ? (
              <ul className="mt-1 space-y-1">
                {[...amendments].reverse().map((amend) => (
                  <li key={amend.id} className="text-[10px] text-slate-600">
                    Amended {formatDistanceToNow(new Date(amend.amended_at), { addSuffix: true })}
                    {amend.amended_by_name ? ` by ${amend.amended_by_name}` : ''} — +{amend.added_count}, −
                    {amend.removed_count}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[10px] text-slate-500">
                Amended {formatDistanceToNow(new Date(amendments[amendments.length - 1].amended_at), { addSuffix: true })}
                {amendments[amendments.length - 1].amended_by_name
                  ? ` by ${amendments[amendments.length - 1].amended_by_name}`
                  : ''}{' '}
                — +{amendments[amendments.length - 1].added_count}, −
                {amendments[amendments.length - 1].removed_count}
              </p>
            )}
          </div>
        ) : null}
      </div>

      <PosAmendBasket
        adds={amendAdds}
        removes={amendRemoves}
        onDiscard={() => onDiscardAmend?.()}
        onSend={() => onSendAmend?.()}
        onUpdateLineNote={onUpdateLineNote}
        isSubmitting={isAmending}
      />

      {/* Summary — always visible when session active */}
      <div className="shrink-0 border-t border-slate-200 p-3">
        {showPromoInput ? (
          <div className="mb-3 space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => onPromoCodeChange?.(e.target.value.toUpperCase())}
                disabled={Boolean(appliedPromoCode) || promoValidating}
                placeholder="Promo code"
                className={cn(fieldClass, 'flex-1 uppercase')}
              />
              <button
                type="button"
                disabled={promoValidating}
                onClick={() => onApplyPromo?.()}
                className={cn(
                  'shrink-0 rounded-lg px-3 text-xs font-bold',
                  appliedPromoCode
                    ? 'border border-red-200 bg-red-50 text-red-700'
                    : 'bg-[#FF5722] text-white',
                )}
              >
                {promoValidating ? '…' : appliedPromoCode ? 'Remove' : 'Apply'}
              </button>
            </div>
            {orderType !== 'delivery' ? (
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <input
                  type="tel"
                  value={promoCustomerPhone}
                  onChange={(e) => onPromoCustomerPhoneChange?.(e.target.value)}
                  disabled={promoValidating}
                  placeholder="Customer phone (required for limited promos)"
                  className={cn(fieldClass, 'flex-1')}
                />
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span>{formatRupee(showBillBreakdown ? billSubtotal : subtotal)}</span>
          </div>
          {showBillBreakdown && billServiceCharge > 0 ? (
            <div className="flex justify-between text-slate-600">
              <span>Service charge ({billServiceChargePercent}%)</span>
              <span>{formatRupee(billServiceCharge)}</span>
            </div>
          ) : !showBillBreakdown && serviceCharge > 0 ? (
            <div className="flex justify-between text-slate-600">
              <span>Service charge ({serviceChargePercent}%)</span>
              <span>{formatRupee(serviceCharge)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-slate-600">
            <span>
              {showBillBreakdown
                ? billGstPercent != null
                  ? `GST (${billGstPercent}%)`
                  : 'GST'
                : gstNotConfigured
                  ? 'GST'
                  : 'GST'}
            </span>
            <span>{formatRupee(showBillBreakdown ? billGst : tax)}</span>
          </div>
          {(taxPreviewMessage || gstNotConfigured) && !showBillBreakdown ? (
            <p className="text-[11px] font-medium text-amber-700">
              {taxPreviewMessage || 'GST not available for this draft'}
            </p>
          ) : null}
          {(showBillBreakdown ? billDeliveryFee : deliveryFee) >= 0 &&
          (orderType === 'delivery' || (showBillBreakdown ? billDeliveryFee : deliveryFee) > 0) ? (
            <div className="flex justify-between text-slate-600">
              <span>Delivery fee</span>
              <span>
                {deliveryFeeNotConfigured && !showBillBreakdown
                  ? '—'
                  : formatRupee(showBillBreakdown ? billDeliveryFee : deliveryFee)}
              </span>
            </div>
          ) : null}
          {!showBillBreakdown && promoDiscount > 0 ? (
            <div className="flex justify-between text-emerald-700">
              <span>Promo{appliedPromoCode ? ` (${appliedPromoCode})` : ''}</span>
              <span>-{formatRupee(promoDiscount)}</span>
            </div>
          ) : null}
          {showBillBreakdown && billDiscount > 0 ? (
            <div className="flex justify-between text-emerald-700">
              <span>
                Discount
                {activeBill?.discount_type === 'percent' && activeBill.discount_value
                  ? ` (${activeBill.discount_value}%)`
                  : ''}
              </span>
              <span>-{formatRupee(billDiscount)}</span>
            </div>
          ) : null}
          {showBillBreakdown && activeBill?.discount_reason ? (
            <p className="text-[10px] italic text-emerald-700">↳ {activeBill.discount_reason}</p>
          ) : null}
          {deliveryFeeNotConfigured && !showBillBreakdown ? (
            <p className="text-[11px] font-medium text-red-700">
              {checkoutBlockMessage ?? 'Delivery fee not configured for this branch — contact admin'}
            </p>
          ) : null}
          <div className="flex justify-between border-t border-orange-100 pt-2 text-base font-bold" style={{ color: POS_ORANGE }}>
            <span>Total</span>
            <span>{formatRupee(showBillBreakdown ? billTotal : grandTotal)}</span>
          </div>
        </div>

        {/* Phase actions */}
        <div className="mt-3 space-y-2">
          {canSendKitchen ? (
            <button
              type="button"
              disabled={isSubmitting || checkoutBlocked}
              onClick={onSendKitchen}
              className={cn('flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold disabled:opacity-60', posPrimaryBtn)}
            >
              <Send className="h-4 w-4" />
              {isSubmitting ? 'Sending…' : 'Send to Kitchen'}
            </button>
          ) : null}

          {phase === 'kitchen' || phase === 'billing' || phase === 'paid' ? (
            <button
              type="button"
              onClick={onPrintKot}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700"
            >
              <Printer className="h-4 w-4" />
              Print KOT
            </button>
          ) : null}

          {canGenerateBill && !activeOrder?.is_split ? (
            <button
              type="button"
              disabled={isGeneratingBill || checkoutBlocked}
              onClick={onGenerateBill}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#FF5722] py-2.5 text-sm font-bold text-[#FF5722] disabled:opacity-60"
            >
              <Receipt className="h-4 w-4" />
              {isGeneratingBill ? 'Generating…' : 'Generate Bill'}
            </button>
          ) : null}

          {canDiscount ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onDiscount}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
            >
              <Tag className="h-4 w-4" />
              {billDiscount > 0 ? 'Edit Discount' : 'Apply Discount'}
            </button>
          ) : null}

          {canSplitBill ? (
            <button
              type="button"
              onClick={onSplitBill}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-200 py-2 text-xs font-semibold text-[#FF5722]"
            >
              {activeOrder?.is_split ? 'View / Edit Split' : 'Split Bill'}
            </button>
          ) : null}

          {canPay && activeBill ? (
            <PosPaymentSection
              bill={activeBill}
              onFullyPaid={(bill) => onBillFullyPaid?.(bill)}
              onPrintReceipt={onPrintReceipt}
              onRazorpayOpenChange={onRazorpayOpenChange}
            />
          ) : canPay ? (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                {PAYMENT_METHODS.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onPaymentMethodChange(id)}
                    className={cn(
                      'rounded-lg border py-2 text-[11px] font-semibold',
                      paymentMethod === id
                        ? posActivePill + ' border-transparent'
                        : 'border-orange-100 text-slate-600 hover:border-[#FF5722]/40',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onPay}
                className={cn('flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white disabled:opacity-60', posPrimaryBtn)}
              >
                <CreditCard className="h-4 w-4" />
                {isSubmitting ? 'Processing…' : 'Confirm Payment'}
              </button>
            </>
          ) : null}

          {canClose ? (
            <button
              type="button"
              onClick={onClose}
              className={cn('flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white', posPrimaryBtn)}
            >
              <X className="h-4 w-4" />
              {orderType === 'dine_in' ? 'Close & Release Table' : 'Close & New Order'}
            </button>
          ) : null}

          {canHold ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onHold}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 py-3 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
            >
              <PauseCircle className="h-4 w-4" />
              Hold Order
            </button>
          ) : null}

          {canCancelOrder ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onCancel}
              className="w-full py-1.5 text-xs font-semibold text-red-600 hover:text-red-700 disabled:opacity-60"
            >
              Cancel Order
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
};

export default PosOrderPanel;
