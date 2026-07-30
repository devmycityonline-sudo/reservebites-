import { getApiErrorMessage } from '@/lib/apiErrors';
import kioskApi from '@/services/kioskApi';

export type KioskLogoutPinResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Verify the device PIN via /api/kiosk/verify-pin/ (same credential lookup as activate).
 * Callers clear the local session only when ok is true.
 */
export async function confirmKioskLogoutWithPin(rawPin: string): Promise<KioskLogoutPinResult> {
  const pin = rawPin.replace(/\D/g, '').slice(0, 6);
  if (pin.length !== 6) {
    return { ok: false, error: 'Enter the 6-digit PIN from the owner panel.' };
  }
  try {
    const { data } = await kioskApi.verifyPin({ pin });
    if (!data.success || !data.data?.verified) {
      return { ok: false, error: 'Invalid PIN. Check with your manager.' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: getApiErrorMessage(err, 'Invalid PIN. Check with your manager.'),
    };
  }
}
