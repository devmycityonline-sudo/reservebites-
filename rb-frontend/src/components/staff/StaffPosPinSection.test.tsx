import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const setStaffPin = vi.fn();
const revokeStaffPin = vi.fn();
const confirmAction = vi.fn();

vi.mock('@/services/posPinApi', () => ({
  posPinApi: {
    setStaffPin: (...args: unknown[]) => setStaffPin(...args),
    revokeStaffPin: (...args: unknown[]) => revokeStaffPin(...args),
  },
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  confirmAction: (...args: unknown[]) => confirmAction(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import StaffPosPinSection, { POS_PIN_ENABLE_NOTE } from '@/components/staff/StaffPosPinSection';
import { toast } from 'sonner';

describe('StaffPosPinSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setStaffPin.mockResolvedValue({ has_pos_pin: true, staff_id: 9, branch_id: 3 });
    revokeStaffPin.mockResolvedValue({ has_pos_pin: false, revoked: true });
    confirmAction.mockResolvedValue(true);
  });

  it('shows enable-POS note when POS permission is off', () => {
    render(
      <StaffPosPinSection
        restaurantId={1}
        staffId={9}
        branchId={3}
        posEnabled={false}
        hasPosPin={false}
        onHasPosPinChange={vi.fn()}
      />,
    );

    expect(screen.getByTestId('staff-pos-pin-disabled-note')).toHaveTextContent(POS_PIN_ENABLE_NOTE);
    expect(screen.queryByRole('button', { name: /Assign PIN/i })).not.toBeInTheDocument();
  });

  it('preview mode explains post-create PIN step when POS is on', () => {
    render(<StaffPosPinSection mode="preview" posEnabled />);
    expect(screen.getByTestId('staff-pos-pin-preview-note')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Assign PIN/i })).not.toBeInTheDocument();
  });

  it('NOT ASSIGNED: shows inputs and Assign only', () => {
    render(
      <StaffPosPinSection
        restaurantId={1}
        staffId={9}
        branchId={3}
        posEnabled
        hasPosPin={false}
        onHasPosPinChange={vi.fn()}
      />,
    );

    expect(screen.getByTestId('staff-pos-pin-form')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Assign PIN/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reset PIN/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Revoke PIN/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('staff-pos-pin-status')).not.toBeInTheDocument();
  });

  it('ASSIGNED: shows status + Reset/Revoke only, no stray inputs', () => {
    render(
      <StaffPosPinSection
        restaurantId={1}
        staffId={9}
        branchId={3}
        posEnabled
        hasPosPin
        onHasPosPinChange={vi.fn()}
      />,
    );

    expect(screen.getByTestId('staff-pos-pin-status')).toHaveTextContent('PIN is set');
    expect(screen.getByTestId('staff-pos-pin-actions')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reset PIN/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Revoke PIN/i })).toBeInTheDocument();
    expect(screen.queryByTestId('staff-pos-pin-form')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('POS PIN')).not.toBeInTheDocument();
  });

  it('assigns a PIN when POS is enabled', async () => {
    const onHasPosPinChange = vi.fn();
    render(
      <StaffPosPinSection
        restaurantId={1}
        staffId={9}
        branchId={3}
        posEnabled
        hasPosPin={false}
        onHasPosPinChange={onHasPosPinChange}
      />,
    );

    fireEvent.change(screen.getByLabelText('POS PIN'), { target: { value: '1234' } });
    fireEvent.change(screen.getByLabelText('Confirm POS PIN'), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Assign PIN/i }));

    await waitFor(() => {
      expect(setStaffPin).toHaveBeenCalledWith(1, 9, { pin: '1234', branch_id: 3 });
    });
    expect(onHasPosPinChange).toHaveBeenCalledWith(true);
    expect(toast.success).toHaveBeenCalled();
  });

  it('rejects a 3-digit PIN client-side with exact-4 message', async () => {
    render(
      <StaffPosPinSection
        restaurantId={1}
        staffId={9}
        branchId={3}
        posEnabled
        hasPosPin={false}
        onHasPosPinChange={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('POS PIN'), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText('Confirm POS PIN'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /Assign PIN/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('PIN must be exactly 4 digits');
    });
    expect(setStaffPin).not.toHaveBeenCalled();
  });

  it('caps PIN inputs at 4 digits (5/6 cannot be entered)', () => {
    render(
      <StaffPosPinSection
        restaurantId={1}
        staffId={9}
        branchId={3}
        posEnabled
        hasPosPin={false}
        onHasPosPinChange={vi.fn()}
      />,
    );

    const pinInput = screen.getByLabelText('POS PIN') as HTMLInputElement;
    expect(pinInput).toHaveAttribute('maxLength', '4');
    fireEvent.change(pinInput, { target: { value: '123456' } });
    expect(pinInput).toHaveValue('1234');
  });

  it('Reset PIN reveals inputs inline and submitting updates via API', async () => {
    const onHasPosPinChange = vi.fn();
    render(
      <StaffPosPinSection
        restaurantId={1}
        staffId={9}
        branchId={3}
        posEnabled
        hasPosPin
        onHasPosPinChange={onHasPosPinChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Reset PIN/i }));

    expect(screen.getByTestId('staff-pos-pin-form')).toBeInTheDocument();
    expect(screen.getByTestId('staff-pos-pin-reset-hint')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Revoke PIN/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('POS PIN'), { target: { value: '5678' } });
    fireEvent.change(screen.getByLabelText('Confirm POS PIN'), { target: { value: '5678' } });
    fireEvent.click(screen.getByRole('button', { name: /Save new PIN/i }));

    await waitFor(() => {
      expect(setStaffPin).toHaveBeenCalledWith(1, 9, { pin: '5678', branch_id: 3 });
    });
    expect(toast.success).toHaveBeenCalledWith('POS PIN reset');
  });

  it('Revoke PIN asks for confirmation before calling the API', async () => {
    const onHasPosPinChange = vi.fn();
    render(
      <StaffPosPinSection
        restaurantId={1}
        staffId={9}
        branchId={3}
        posEnabled
        hasPosPin
        onHasPosPinChange={onHasPosPinChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Revoke PIN/i }));

    await waitFor(() => {
      expect(confirmAction).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Revoke POS PIN?',
          confirmLabel: 'Revoke PIN',
          destructive: true,
        }),
      );
    });
    await waitFor(() => {
      expect(revokeStaffPin).toHaveBeenCalledWith(1, 9, 3);
    });
    expect(onHasPosPinChange).toHaveBeenCalledWith(false);
  });

  it('cancelling revoke confirmation does not call the API', async () => {
    confirmAction.mockResolvedValueOnce(false);
    render(
      <StaffPosPinSection
        restaurantId={1}
        staffId={9}
        branchId={3}
        posEnabled
        hasPosPin
        onHasPosPinChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Revoke PIN/i }));

    await waitFor(() => {
      expect(confirmAction).toHaveBeenCalled();
    });
    expect(revokeStaffPin).not.toHaveBeenCalled();
  });
});
