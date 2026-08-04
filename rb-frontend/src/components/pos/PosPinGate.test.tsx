import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const status = vi.fn();
const verify = vi.fn();
const confirmLogout = vi.fn();

vi.mock('@/services/posPinApi', () => ({
  posPinApi: {
    status: (...args: unknown[]) => status(...args),
    verify: (...args: unknown[]) => verify(...args),
    confirmLogout: (...args: unknown[]) => confirmLogout(...args),
  },
}));

import PosPinGate from '@/components/pos/PosPinGate';

describe('PosPinGate fixed 4-digit PIN', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    status.mockResolvedValue({
      has_pin: true,
      unlocked: false,
      requires_pin: true,
      length: 4,
      min_length: 4,
      max_length: 4,
      max_failed_attempts: 5,
      lockout_minutes: 15,
    });
    verify.mockResolvedValue({ unlocked: true });
  });

  it('renders exactly 4 dots and 4-digit copy', async () => {
    render(<PosPinGate branchId={1} sessionId="sess" onUnlocked={vi.fn()} />);

    await waitFor(() => {
      expect(screen.queryByTestId('pos-pin-status-loading')).not.toBeInTheDocument();
    });

    const dots = screen.getByTestId('pos-pin-dots').querySelectorAll('span');
    expect(dots).toHaveLength(4);
    expect(screen.getByText(/4-digit PIN/i)).toBeInTheDocument();
  });

  it('auto-submits verify when the 4th digit is entered', async () => {
    const onUnlocked = vi.fn();
    render(<PosPinGate branchId={1} sessionId="sess" onUnlocked={onUnlocked} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Unlock POS/i })).toBeInTheDocument();
    });

    for (const digit of '2468') {
      fireEvent.click(screen.getByRole('button', { name: digit }));
    }

    await waitFor(() => {
      expect(verify).toHaveBeenCalledWith({
        branch_id: 1,
        session_id: 'sess',
        pin: '2468',
      });
    });
    expect(onUnlocked).toHaveBeenCalled();
  });

  it('does not accept a 5th digit', async () => {
    render(<PosPinGate branchId={1} sessionId="sess" onUnlocked={vi.fn()} />);
    await waitFor(() => screen.getByRole('button', { name: /Unlock POS/i }));

    for (const digit of '12345') {
      fireEvent.click(screen.getByRole('button', { name: digit }));
    }

    await waitFor(() => {
      expect(verify).toHaveBeenCalledWith(expect.objectContaining({ pin: '1234' }));
    });
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('keeps Unlock disabled until exactly 4 digits are entered', async () => {
    // Disable auto-submit path by not reaching 4 — verify Unlock button state.
    render(<PosPinGate branchId={1} sessionId="sess" onUnlocked={vi.fn()} />);
    await waitFor(() => screen.getByRole('button', { name: /Unlock POS/i }));

    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '3' }));

    expect(screen.getByRole('button', { name: /Unlock POS/i })).toBeDisabled();
    expect(verify).not.toHaveBeenCalled();
  });
});
