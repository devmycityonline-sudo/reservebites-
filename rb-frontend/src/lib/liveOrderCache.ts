import type { QueryClient } from '@tanstack/react-query';

/**
 * Invalidate every staff/owner board that can show the same live orders.
 * Call after any order-status mutation so switching pages in the same session
 * does not require a manual refresh (and so WS-only viewers still catch up
 * when the mutator shares a QueryClient cache).
 */
export function invalidateLiveOrderCaches(
  queryClient: QueryClient,
  restaurantId: number | null | undefined,
  branchId: number | null | undefined,
): void {
  if (!restaurantId || !branchId) return;

  const rid = restaurantId;
  const bid = branchId;

  // Staff Live Orders (KDS)
  void queryClient.invalidateQueries({ queryKey: ['kds-queue', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['kds-aggregate', rid, bid] });

  // Owner Live Orders hub (all channels)
  void queryClient.invalidateQueries({ queryKey: ['delivery-orders', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['owner-hub-takeaway', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['owner-hub-takeaway-completed', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['owner-hub-drive-through', rid, bid] });
  void queryClient.invalidateQueries({
    queryKey: ['owner-hub-drive-through-completed', rid, bid],
  });
  void queryClient.invalidateQueries({ queryKey: ['owner-hub-kds', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['owner-kds-rail', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['owner-kds-aggregate', rid, bid] });

  // Channel-specific queues (prefix match where keys include date/search)
  void queryClient.invalidateQueries({ queryKey: ['takeaway-queue', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['owner-takeaway-orders', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['staff-drive-through-queue', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['owner-drive-through-queue', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['pos-drive-through-queue', rid, bid] });
  void queryClient.invalidateQueries({ queryKey: ['pos-staff-orders', rid, bid] });
}
