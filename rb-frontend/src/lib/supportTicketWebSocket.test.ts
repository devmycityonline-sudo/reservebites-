import { describe, expect, it } from 'vitest';

import {
  parseSupportTicketWsMessage,
  type SupportTicketMessageWsPayload,
  type SupportTicketStatusWsPayload,
} from '@/lib/supportTicketWebSocket';

describe('parseSupportTicketWsMessage', () => {
  it('parses ticket message payloads', () => {
    const payload: SupportTicketMessageWsPayload = {
      type: 'ticket.message',
      ticket_id: 12,
      message: {
        id: 5,
        sender_name: 'Support',
        sender_role: 'super_admin',
        is_staff: true,
        message: 'We are on it.',
        created_at: '2026-01-01T12:00:00Z',
      },
    };
    expect(parseSupportTicketWsMessage(JSON.stringify(payload))).toEqual(payload);
  });

  it('parses ticket status payloads', () => {
    const payload: SupportTicketStatusWsPayload = {
      type: 'ticket.status_update',
      ticket_id: 12,
      status: 'resolved',
      updated_at: '2026-01-01T12:05:00Z',
    };
    expect(parseSupportTicketWsMessage(JSON.stringify(payload))).toEqual(payload);
  });

  it('returns null for invalid payloads', () => {
    expect(parseSupportTicketWsMessage('not-json')).toBeNull();
    expect(parseSupportTicketWsMessage(JSON.stringify({ type: 'other' }))).toBeNull();
  });
});
