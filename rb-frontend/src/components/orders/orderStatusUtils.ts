import type { OrderStatus, OrderServiceType } from '@/types/customer';
import type { TakeawayOrderStatus } from '@/types/order';

type StatusMeta = { label: string; className: string };

export const orderStatusMap: Record<string, StatusMeta> = {
  pending: { label: 'Pending', className: 'bg-yellow-500/15 text-yellow-700 border-yellow-200' },
  accepted: { label: 'Confirmed', className: 'bg-blue-500/15 text-blue-700 border-blue-200' },
  confirmed: { label: 'Confirmed', className: 'bg-blue-500/15 text-blue-700 border-blue-200' },
  preparing: { label: 'Preparing', className: 'bg-orange-500/15 text-orange-700 border-orange-200' },
  ready: { label: 'Ready', className: 'bg-emerald-500/15 text-emerald-700 border-emerald-200' },
  ready_for_pickup: { label: 'Ready', className: 'bg-emerald-500/15 text-emerald-700 border-emerald-200' },
  picked_up: { label: 'Picked Up', className: 'bg-purple-500/15 text-purple-700 border-purple-200' },
  out_for_delivery: { label: 'Out for Delivery', className: 'bg-purple-500/15 text-purple-700 border-purple-200' },
  delivered: { label: 'Delivered', className: 'bg-green-500/15 text-green-700 border-green-200' },
  completed: { label: 'Delivered', className: 'bg-green-500/15 text-green-700 border-green-200' },
  cancelled: { label: 'Cancelled', className: 'bg-red-500/15 text-red-700 border-red-200' },
  rejected: { label: 'Rejected', className: 'bg-red-500/15 text-red-700 border-red-200' },
};

export function getOrderStatusDisplay(status: OrderStatus | TakeawayOrderStatus): StatusMeta {
  return orderStatusMap[status] ?? {
    label: status.replace(/_/g, ' '),
    className: 'bg-muted text-muted-foreground',
  };
}

/** Customer-facing banner/headline copy for the active order status. */
export function getOrderStatusHeadline(
  status: string,
  serviceType: OrderServiceType | string = 'delivery',
): string {
  const service = serviceType as OrderServiceType;

  switch (status) {
    case 'pending':
      return 'Waiting for restaurant confirmation';
    case 'accepted':
    case 'confirmed':
      if (service === 'dine_in') return 'Your table order is confirmed';
      if (service === 'drive_through') return 'Restaurant confirmed your drive-through order';
      if (service === 'takeaway') return 'Restaurant confirmed your pickup order';
      return 'Restaurant confirmed your order';
    case 'preparing':
      if (service === 'delivery') return 'Your food is being prepared for delivery';
      if (service === 'dine_in') return 'Your food is being prepared';
      if (service === 'drive_through') return 'Your order is being prepared';
      return 'Your food is being prepared';
    case 'ready':
    case 'ready_for_pickup':
      if (service === 'delivery') {
        return 'Your order is ready — a delivery partner will pick it up soon';
      }
      if (service === 'dine_in') return 'Your order is ready to be served';
      if (service === 'drive_through') return 'Your order is ready at the drive-through lane';
      return 'Order is ready for pickup';
    case 'picked_up':
      if (service === 'delivery') return 'Delivery partner picked up your order';
      if (service === 'drive_through') return 'Order collected from the drive-through';
      return 'Your order has been picked up';
    case 'out_for_delivery':
      return 'Your order is on the way';
    case 'delivered':
    case 'completed':
      if (service === 'delivery') return 'Order delivered — enjoy your meal!';
      if (service === 'dine_in') return 'Enjoy your meal!';
      return 'Order complete — enjoy your meal!';
    case 'cancelled':
      return 'This order was cancelled';
    case 'rejected':
      return 'This order was rejected';
    default:
      return 'Tracking your order';
  }
}

export const deliveryTimelineSteps = [
  { keys: ['pending'], label: 'Order Placed' },
  { keys: ['confirmed', 'accepted'], label: 'Confirmed' },
  { keys: ['preparing'], label: 'Preparing' },
  { keys: ['ready', 'ready_for_pickup'], label: 'Ready' },
  { keys: ['picked_up'], label: 'Picked Up' },
  { keys: ['out_for_delivery'], label: 'Out for Delivery' },
  { keys: ['delivered', 'completed'], label: 'Delivered' },
] as const;

export const pickupTimelineSteps = [
  { keys: ['pending'], label: 'Order Placed' },
  { keys: ['confirmed', 'accepted'], label: 'Confirmed' },
  { keys: ['preparing'], label: 'Preparing' },
  { keys: ['ready', 'ready_for_pickup'], label: 'Ready' },
  { keys: ['picked_up', 'completed'], label: 'Picked Up' },
] as const;

export const driveThroughTimelineSteps = [
  { keys: ['pending'], label: 'Order Placed' },
  { keys: ['confirmed', 'accepted'], label: 'Confirmed' },
  { keys: ['preparing'], label: 'Preparing' },
  { keys: ['ready', 'ready_for_pickup'], label: 'Ready at Lane' },
  { keys: ['picked_up', 'completed'], label: 'Collected' },
] as const;

export type TimelineStep = { readonly keys: readonly string[]; readonly label: string };

export const dineInTimelineSteps = [
  { keys: ['pending'], label: 'Order Placed' },
  { keys: ['confirmed', 'accepted'], label: 'Confirmed' },
  { keys: ['preparing'], label: 'Preparing' },
  { keys: ['ready', 'ready_for_pickup'], label: 'Ready to Serve' },
  { keys: ['picked_up', 'completed'], label: 'Served' },
] as const;

export function timelineStepsForService(serviceType: string): readonly TimelineStep[] {
  if (serviceType === 'delivery') return deliveryTimelineSteps;
  if (serviceType === 'drive_through') return driveThroughTimelineSteps;
  if (serviceType === 'dine_in') return dineInTimelineSteps;
  return pickupTimelineSteps;
}

export type PickupTrackingLabels = {
  pageTitle: string;
  backPath: string;
  statusSectionTitle: string;
  locationTitle: string;
  orderCodeLabel: string;
  orderCodeHint: string;
  readySectionTitle: string;
  readyCountdownSublabel: string;
  readyBannerHint: string;
  instructionsTitle: string;
  waitingConfirmHint: string;
  doneMessage: string;
};

export function getPickupTrackingLabels(serviceType = 'takeaway'): PickupTrackingLabels {
  if (serviceType === 'drive_through') {
    return {
      pageTitle: 'Drive-through tracking',
      backPath: '/drive-through',
      statusSectionTitle: 'Drive-through status',
      locationTitle: 'Drive-through location',
      orderCodeLabel: 'Drive-through order',
      orderCodeHint: 'Share this at the drive-through window',
      readySectionTitle: 'Estimated pickup',
      readyCountdownSublabel: 'Head to the drive-through window',
      readyBannerHint: 'Pull up to the drive-through window now.',
      instructionsTitle: 'Drive-through instructions',
      waitingConfirmHint: 'The restaurant will confirm your drive-through time shortly.',
      doneMessage: 'Enjoy your meal!',
    };
  }

  if (serviceType === 'dine_in') {
    return {
      pageTitle: 'Table order tracking',
      backPath: '/dine-in',
      statusSectionTitle: 'Order status',
      locationTitle: 'Your restaurant',
      orderCodeLabel: 'Table order',
      orderCodeHint: 'Keep this open — status updates when kitchen accepts your order',
      readySectionTitle: 'Ready to serve',
      readyCountdownSublabel: 'Coming to your table',
      readyBannerHint: 'Your order will be served at your table shortly.',
      instructionsTitle: 'Kitchen notes',
      waitingConfirmHint: 'Waiting for the restaurant to accept your order…',
      doneMessage: 'Enjoy your meal!',
    };
  }

  return {
    pageTitle: 'Takeaway tracking',
    backPath: '/takeaway',
    statusSectionTitle: 'Takeaway status',
    locationTitle: 'Pickup location',
    orderCodeLabel: 'Pickup code',
    orderCodeHint: 'Show this at the counter for pickup',
    readySectionTitle: 'Ready in',
    readyCountdownSublabel: 'Head to the counter',
    readyBannerHint: 'Show your order number at the counter to collect.',
    instructionsTitle: 'Pickup instructions',
    waitingConfirmHint: 'The restaurant will confirm your pickup time shortly.',
    doneMessage: 'Enjoy your meal!',
  };
}

export function timelineStepIndex(status: string, steps: readonly TimelineStep[]): number {
  const idx = steps.findIndex((step) => step.keys.includes(status as never));
  return idx >= 0 ? idx : 0;
}

export function timestampForStep(
  stepKeys: readonly string[],
  statusLogs: { old_status: string; new_status: string; changed_at: string }[] | undefined,
): string | null {
  if (!statusLogs?.length) return null;
  for (const log of statusLogs) {
    if (stepKeys.includes(log.new_status)) return log.changed_at;
  }
  return null;
}

export function canCustomerCancel(status: string): boolean {
  return status === 'pending';
}

export function getCustomerCancelBlockedMessage(status: string): string | null {
  if (canCustomerCancel(status) || status === 'cancelled' || status === 'rejected') {
    return null;
  }

  const cannotCancelLateStages = new Set([
    'preparing',
    'ready',
    'ready_for_pickup',
    'out_for_delivery',
    'picked_up',
    'delivered',
    'completed',
  ]);

  if (cannotCancelLateStages.has(status)) {
    return 'This order cannot be cancelled at this stage — the restaurant has started preparing or your order is already on the way.';
  }

  return 'This order cannot be cancelled — the restaurant has already accepted it.';
}
