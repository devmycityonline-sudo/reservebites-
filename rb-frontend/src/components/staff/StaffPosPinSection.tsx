import { useEffect, useState } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import { toast } from 'sonner';

import { confirmAction } from '@/components/ui/ConfirmDialog';
import { posPinApi } from '@/services/posPinApi';
import {
  PRIMARY,
  PRIMARY_DARK,
  SectionTitle,
  fieldInputClass,
} from '@/pages/restaurant-panel/staffFormShared';

export const POS_PIN_ENABLE_NOTE = 'Enable POS access to assign a PIN';
export const POS_PIN_AFTER_CREATE_NOTE =
  'After this account is created, you can assign a POS PIN on the next step (optional).';

type StaffPosPinSectionManageProps = {
  mode?: 'manage';
  restaurantId: number;
  staffId: number;
  branchId: number | null;
  posEnabled: boolean;
  hasPosPin: boolean;
  onHasPosPinChange: (hasPin: boolean) => void;
  allowRevoke?: boolean;
};

type StaffPosPinSectionPreviewProps = {
  mode: 'preview';
  posEnabled: boolean;
};

export type StaffPosPinSectionProps = StaffPosPinSectionManageProps | StaffPosPinSectionPreviewProps;

const labelClass = 'mb-1.5 block text-[13px] text-[#555]';

const primaryButtonClass =
  'h-[38px] rounded-lg px-4 text-sm font-semibold text-white transition-all duration-200 ease-in-out hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60';

const secondaryButtonClass =
  'h-[38px] rounded-lg border border-[#D1D5DB] px-4 text-sm font-medium text-[#666] transition-all duration-200 ease-in-out hover:border-[#bbb] hover:bg-[#FAFAFA] disabled:cursor-not-allowed disabled:opacity-60';

const destructiveButtonClass =
  'h-[38px] rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-600 transition-all duration-200 ease-in-out hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60';

/**
 * Shared Assign / Reset / Revoke UI for staff POS PINs (Create post-step + Edit).
 * PIN APIs require an existing staff profile id — never call before create succeeds.
 */
export function StaffPosPinSection(props: StaffPosPinSectionProps) {
  if (props.mode === 'preview') {
    return (
      <div className="rounded-xl border border-[#F0F0F0] bg-white p-6" data-testid="staff-pos-pin-section">
        <div className="mb-3 flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#E8441A]" aria-hidden />
          <SectionTitle>POS PIN</SectionTitle>
        </div>
        <p
          className="text-xs text-[#888]"
          data-testid={props.posEnabled ? 'staff-pos-pin-preview-note' : 'staff-pos-pin-disabled-note'}
        >
          {props.posEnabled ? POS_PIN_AFTER_CREATE_NOTE : POS_PIN_ENABLE_NOTE}
        </p>
      </div>
    );
  }

  const {
    restaurantId,
    staffId,
    branchId,
    posEnabled,
    hasPosPin,
    onHasPosPinChange,
    allowRevoke = true,
  } = props;

  const [pinValue, setPinValue] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    if (!hasPosPin) setIsResetting(false);
  }, [hasPosPin]);

  const clearPinFields = () => {
    setPinValue('');
    setPinConfirm('');
  };

  const cancelReset = () => {
    setIsResetting(false);
    clearPinFields();
  };

  const savePin = async (asReset: boolean) => {
    if (!branchId) {
      toast.error('Select a branch first');
      return;
    }
    if (!/^\d{4}$/.test(pinValue)) {
      toast.error('PIN must be exactly 4 digits');
      return;
    }
    if (pinValue !== pinConfirm) {
      toast.error('PIN confirmation does not match');
      return;
    }
    setPinSaving(true);
    try {
      await posPinApi.setStaffPin(restaurantId, staffId, {
        pin: pinValue,
        branch_id: branchId,
      });
      onHasPosPinChange(true);
      clearPinFields();
      setIsResetting(false);
      toast.success(asReset ? 'POS PIN reset' : 'POS PIN assigned');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save PIN');
    } finally {
      setPinSaving(false);
    }
  };

  const handleRevoke = async () => {
    const ok = await confirmAction({
      title: 'Revoke POS PIN?',
      description:
        'This will remove POS PIN access for this staff member until a new one is assigned — continue?',
      confirmLabel: 'Revoke PIN',
      destructive: true,
    });
    if (!ok) return;

    setPinSaving(true);
    try {
      await posPinApi.revokeStaffPin(restaurantId, staffId, branchId ?? undefined);
      onHasPosPinChange(false);
      cancelReset();
      toast.success('POS PIN revoked');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not revoke PIN');
    } finally {
      setPinSaving(false);
    }
  };

  if (!posEnabled) {
    return (
      <div className="rounded-xl border border-[#F0F0F0] bg-white p-6" data-testid="staff-pos-pin-section">
        <div className="mb-3 flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#E8441A]" aria-hidden />
          <SectionTitle>POS PIN</SectionTitle>
        </div>
        <p className="text-xs text-[#888]" data-testid="staff-pos-pin-disabled-note">
          {POS_PIN_ENABLE_NOTE}
        </p>
      </div>
    );
  }

  const showPinForm = !hasPosPin || isResetting;

  return (
    <div className="rounded-xl border border-[#F0F0F0] bg-white p-6" data-testid="staff-pos-pin-section">
      <div className="mb-3 flex items-center gap-2">
        <Lock className="h-4 w-4 text-[#E8441A]" aria-hidden />
        <SectionTitle>POS PIN</SectionTitle>
      </div>
      <p className="mb-4 text-xs leading-relaxed text-[#888]">
        You set this PIN — staff cannot choose or view it. Required after login before POS use.
      </p>

      {hasPosPin && !isResetting ? (
        <div
          className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5"
          data-testid="staff-pos-pin-status"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
          <p className="text-sm font-medium text-emerald-900">PIN is set</p>
        </div>
      ) : null}

      {showPinForm ? (
        <div className="space-y-4" data-testid="staff-pos-pin-form">
          {isResetting ? (
            <p className="text-xs text-[#888]" data-testid="staff-pos-pin-reset-hint">
              Enter a new 4-digit PIN to replace the current one.
            </p>
          ) : null}
          <div>
            <label htmlFor={`staff-pos-pin-${staffId}`} className={labelClass}>
              {isResetting ? 'New PIN' : 'PIN'}
            </label>
            <input
              id={`staff-pos-pin-${staffId}`}
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={4}
              value={pinValue}
              onChange={(e) => setPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="4-digit PIN"
              className={fieldInputClass}
              aria-label="POS PIN"
            />
          </div>
          <div>
            <label htmlFor={`staff-pos-pin-confirm-${staffId}`} className={labelClass}>
              Confirm PIN
            </label>
            <input
              id={`staff-pos-pin-confirm-${staffId}`}
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={4}
              value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Re-enter 4-digit PIN"
              className={fieldInputClass}
              aria-label="Confirm POS PIN"
            />
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={pinSaving}
              onClick={() => void savePin(isResetting)}
              className={primaryButtonClass}
              style={{ background: `linear-gradient(135deg, ${PRIMARY}, ${PRIMARY_DARK})` }}
            >
              {pinSaving ? 'Saving…' : isResetting ? 'Save new PIN' : 'Assign PIN'}
            </button>
            {isResetting ? (
              <button
                type="button"
                disabled={pinSaving}
                onClick={cancelReset}
                className={secondaryButtonClass}
              >
                Cancel
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2" data-testid="staff-pos-pin-actions">
          <button
            type="button"
            disabled={pinSaving}
            onClick={() => {
              clearPinFields();
              setIsResetting(true);
            }}
            className={secondaryButtonClass}
          >
            Reset PIN
          </button>
          {allowRevoke ? (
            <button
              type="button"
              disabled={pinSaving}
              onClick={() => void handleRevoke()}
              className={destructiveButtonClass}
            >
              Revoke PIN
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default StaffPosPinSection;
