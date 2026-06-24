import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';

type KioskQrScannerProps = {
  enabled?: boolean;
  onScan: (value: string) => void;
  onError?: (message: string) => void;
  onCameraUnavailable?: () => void;
};

export default function KioskQrScanner({
  enabled = true,
  onScan,
  onError,
  onCameraUnavailable,
}: KioskQrScannerProps) {
  const regionId = useId().replace(/:/g, '');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onError);
  const onCameraUnavailableRef = useRef(onCameraUnavailable);
  const [starting, setStarting] = useState(true);
  const [active, setActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  onScanRef.current = onScan;
  onErrorRef.current = onError;
  onCameraUnavailableRef.current = onCameraUnavailable;

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;
    let running = false;
    const scanner = new Html5Qrcode(regionId);
    scannerRef.current = scanner;
    setStarting(true);
    setActive(false);
    setCameraError(null);

    const releaseScanner = async () => {
      if (running) {
        running = false;
        try {
          await scanner.stop();
        } catch {
          // Scanner may already be stopped if start failed or unmounted mid-flight.
        }
      }
      try {
        scanner.clear();
      } catch {
        // ignore cleanup errors
      }
    };

    const start = async () => {
      try {
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 8, qrbox: { width: 240, height: 240 } },
          (decoded) => {
            if (cancelled) return;
            onScanRef.current(decoded);
          },
          () => undefined,
        );
        running = true;
        if (cancelled) {
          await releaseScanner();
          return;
        }
        setActive(true);
        setCameraError(null);
      } catch {
        if (!cancelled) {
          const message = 'Camera access denied or unavailable. Use PIN entry instead.';
          setCameraError(message);
          onErrorRef.current?.(message);
          onCameraUnavailableRef.current?.();
        }
        try {
          scanner.clear();
        } catch {
          // ignore cleanup errors
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    void start();

    return () => {
      cancelled = true;
      scannerRef.current = null;
      void releaseScanner();
    };
  }, [enabled, regionId]);

  if (!enabled) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="relative isolate overflow-hidden rounded-2xl border border-white/15 bg-black/40">
        <div id={regionId} className="min-h-[260px] w-full max-w-full" />
        {starting ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50">
            <Loader2 className="h-8 w-8 animate-spin text-[#FF4500]" />
          </div>
        ) : null}
        {!starting && !active && cameraError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 p-6 text-center text-sm text-white/80">
            <CameraOff className="h-8 w-8 text-red-400" />
            <p>{cameraError}</p>
            <Button
              type="button"
              variant="outline"
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              onClick={() => onCameraUnavailableRef.current?.()}
            >
              Enter PIN instead
            </Button>
          </div>
        ) : null}
      </div>
      <p className="flex items-center justify-center gap-2 text-center text-xs text-white/60">
        <Camera className="h-4 w-4" />
        Point the camera at the QR code from Settings → Kiosk
      </p>
    </div>
  );
}
