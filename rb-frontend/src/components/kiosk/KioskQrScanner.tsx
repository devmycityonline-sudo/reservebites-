import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Loader2 } from 'lucide-react';

type KioskQrScannerProps = {
  onScan: (value: string) => void;
  onError?: (message: string) => void;
};

export default function KioskQrScanner({ onScan, onError }: KioskQrScannerProps) {
  const regionId = useId().replace(/:/g, '');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [starting, setStarting] = useState(true);
  const [active, setActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const scanner = new Html5Qrcode(regionId);
    scannerRef.current = scanner;

    const start = async () => {
      try {
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 8, qrbox: { width: 240, height: 240 } },
          (decoded) => {
            if (cancelled) return;
            onScan(decoded);
          },
          () => undefined,
        );
        if (!cancelled) {
          setActive(true);
          setCameraError(null);
        }
      } catch {
        if (!cancelled) {
          const message = 'Camera access denied or unavailable. Use PIN entry instead.';
          setCameraError(message);
          onError?.(message);
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    void start();

    return () => {
      cancelled = true;
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (!instance) return;
      void instance
        .stop()
        .catch(() => undefined)
        .finally(() => {
          try {
            instance.clear();
          } catch {
            // ignore cleanup errors
          }
        });
    };
  }, [onError, onScan, regionId]);

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black/40">
        <div id={regionId} className="min-h-[260px] w-full" />
        {starting ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <Loader2 className="h-8 w-8 animate-spin text-[#FF4500]" />
          </div>
        ) : null}
        {!starting && !active && cameraError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 p-6 text-center text-sm text-white/80">
            <CameraOff className="h-8 w-8 text-red-400" />
            <p>{cameraError}</p>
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
