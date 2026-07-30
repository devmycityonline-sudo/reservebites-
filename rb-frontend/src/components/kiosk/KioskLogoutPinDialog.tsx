import { useState } from 'react';
import { Loader2 } from 'lucide-react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { confirmKioskLogoutWithPin } from '@/lib/kioskLogoutPin';

type KioskLogoutPinDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called only after PIN is verified via /api/kiosk/verify-pin/. */
  onConfirmedLogout: () => void;
};

/**
 * Manual kiosk logout gate. Verifies PIN with the same backend credential lookup
 * as activate (via verify-pin). Programmatic exits (401, clearKioskSession) bypass this.
 */
export function KioskLogoutPinDialog({
  open,
  onOpenChange,
  onConfirmedLogout,
}: KioskLogoutPinDialogProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setPin('');
    setError('');
    setLoading(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await confirmKioskLogoutWithPin(pin);
      if (!result.ok) {
        setError(result.error);
        setPin('');
        return;
      }
      reset();
      onOpenChange(false);
      onConfirmedLogout();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Enter PIN to log out</AlertDialogTitle>
          <AlertDialogDescription>
            Confirm with the 6-digit kiosk PIN from Settings → Kiosk. This device will return to
            setup after a successful logout.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col items-center gap-3 py-2">
          <InputOTP
            maxLength={6}
            value={pin}
            onChange={(value) => {
              setError('');
              setPin(value.replace(/\D/g, '').slice(0, 6));
            }}
            autoFocus
            disabled={loading}
          >
            <InputOTPGroup className="gap-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <InputOTPSlot key={index} index={index} className="h-12 w-11 text-lg" />
              ))}
            </InputOTPGroup>
          </InputOTP>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
          <Button
            type="button"
            className="bg-[#FF4500] hover:bg-[#e63e00]"
            disabled={loading || pin.length !== 6}
            onClick={() => void handleConfirm()}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Log out'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
