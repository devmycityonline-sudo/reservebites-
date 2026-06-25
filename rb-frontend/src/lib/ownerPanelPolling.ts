/** Shared React Query polling intervals for the owner panel (ms). */
export const OWNER_POLL = {
  LIVE_ORDERS_MS: 10_000,
  DASHBOARD_MS: 30_000,
  TABLES_MS: 30_000,
  STANDARD_MS: 60_000,
  ANALYTICS_MS: 120_000,
} as const;
