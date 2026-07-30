import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAccessToken } from '@/lib/auth';
import {
  buildBranchOrderStatusWebSocketUrl,
  buildOrderStatusWebSocketUrl,
  parseOrderStatusWsMessage,
  subscribeBranchOrderLiveUpdates,
  subscribeOrderStatusLiveUpdates,
} from '@/lib/orderStatusWebSocket';

vi.mock('@/lib/auth', () => ({
  getAccessToken: vi.fn(() => 'test-token'),
  isOwnerPortalPath: vi.fn(() => false),
}));

vi.mock('@/lib/staffAuth', () => ({
  getStaffAccessToken: vi.fn(() => null),
}));

vi.mock('@/lib/apiConfig', () => ({
  getApiBaseUrl: () => 'http://localhost:8000',
}));

vi.mock('@/lib/wsTicket', () => ({
  fetchWsTicket: vi.fn(async () => 'ticket-abc'),
}));

describe('orderStatusWebSocket', () => {
  beforeEach(() => {
    vi.mocked(getAccessToken).mockReturnValue('test-token');
  });

  it('builds websocket url with ticket query param', () => {
    expect(buildOrderStatusWebSocketUrl(42, 'abc')).toBe(
      'ws://localhost:8000/ws/orders/42/?ticket=abc',
    );
    expect(buildBranchOrderStatusWebSocketUrl(7, 'abc')).toBe(
      'ws://localhost:8000/ws/branches/7/orders/?ticket=abc',
    );
  });

  it('parses valid status payloads', () => {
    const payload = parseOrderStatusWsMessage(
      JSON.stringify({
        type: 'order.status_update',
        order_id: 1,
        order_number: 'RB123',
        status: 'preparing',
        updated_at: '2026-01-01T00:00:00Z',
      }),
    );
    expect(payload?.status).toBe('preparing');
  });

  it('falls back to polling when websocket construction fails', async () => {
    const onFallback = vi.fn();
    vi.stubGlobal(
      'WebSocket',
      class BrokenWebSocket {
        constructor() {
          throw new Error('ws unavailable');
        }
      },
    );

    const result = subscribeOrderStatusLiveUpdates({
      orderIds: [9],
      enabled: true,
      onUpdate: vi.fn(),
      onFallback,
    });

    await vi.waitFor(() => {
      expect(onFallback).toHaveBeenCalled();
    });
    expect(result.usePollingFallback).toBe(true);
    result.close();
  });

  it('falls back to polling when websocket errors after connect', async () => {
    const onFallback = vi.fn();

    vi.stubGlobal(
      'WebSocket',
      class MockWebSocket {
        onopen: (() => void) | null = null;
        onerror: (() => void) | null = null;
        onclose: (() => void) | null = null;
        onmessage: ((event: MessageEvent) => void) | null = null;
        readyState = 1;

        constructor() {
          queueMicrotask(() => {
            this.onopen?.();
            this.onerror?.();
          });
        }

        close() {
          this.onclose?.();
        }
      },
    );

    const result = subscribeOrderStatusLiveUpdates({
      orderIds: [11],
      enabled: true,
      onUpdate: vi.fn(),
      onFallback,
    });

    await vi.waitFor(() => {
      expect(onFallback).toHaveBeenCalled();
    });
    result.close();
  });

  it('falls back to polling when branch websocket construction fails', async () => {
    const onFallback = vi.fn();
    vi.stubGlobal(
      'WebSocket',
      class BrokenWebSocket {
        constructor() {
          throw new Error('ws unavailable');
        }
      },
    );

    const result = subscribeBranchOrderLiveUpdates({
      branchId: 3,
      enabled: true,
      onUpdate: vi.fn(),
      onFallback,
    });

    await vi.waitFor(() => {
      expect(onFallback).toHaveBeenCalled();
    });
    expect(result.usePollingFallback).toBe(true);
    result.close();
  });
});
