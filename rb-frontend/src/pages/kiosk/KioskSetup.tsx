import { useCallback, useEffect, useState } from "react";
import { Loader2, Monitor, QrCode, Hash } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import KioskQrScanner from "@/components/kiosk/KioskQrScanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getApiErrorMessage } from "@/lib/apiErrors";
import { isKioskAuthenticated, saveKioskSession } from "@/lib/kioskAuth";
import kioskApi from "@/services/kioskApi";

type SetupMode = "pin" | "scan";

const KioskSetup = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<SetupMode>("scan");
  const [pin, setPin] = useState("");
  const [branchId, setBranchId] = useState("");
  const [qrSecret, setQrSecret] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isKioskAuthenticated()) {
      navigate("/kiosk", { replace: true });
    }
  }, [navigate]);

  const activateWithSecret = useCallback(
    async (rawSecret: string) => {
      setError("");
      let secret = rawSecret.trim();
      if (secret.startsWith("{")) {
        try {
          const parsed = JSON.parse(secret) as { qr_secret?: string };
          if (parsed.qr_secret) secret = parsed.qr_secret;
        } catch {
          // keep raw value
        }
      }
      if (!secret) {
        setError("Invalid QR code. Scan the code from Settings → Kiosk.");
        return;
      }

      setLoading(true);
      try {
        const { data } = await kioskApi.activate({ qr_secret: secret });
        if (!data.success || !data.data?.kiosk_token) {
          throw new Error("Activation failed.");
        }
        saveKioskSession(data.data);
        toast.success(`Kiosk "${data.data.kiosk.name}" is ready`);
        navigate("/kiosk", { replace: true });
      } catch (err) {
        setError(getApiErrorMessage(err, "Invalid PIN or QR code. Check with your manager."));
      } finally {
        setLoading(false);
      }
    },
    [navigate],
  );

  const handleActivate = async () => {
    setError("");
    const normalizedPin = pin.replace(/\D/g, "").slice(0, 6);
    const secret = qrSecret.trim();
    if (!secret && normalizedPin.length !== 6) {
      setError("Enter the 6-digit PIN from the owner panel, or scan the QR code.");
      return;
    }

    if (secret) {
      await activateWithSecret(secret);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        pin: normalizedPin,
        ...(branchId.trim() ? { branch_id: Number(branchId.trim()) } : {}),
      };
      const { data } = await kioskApi.activate(payload);
      if (!data.success || !data.data?.kiosk_token) {
        throw new Error("Activation failed.");
      }
      saveKioskSession(data.data);
      toast.success(`Kiosk "${data.data.kiosk.name}" is ready`);
      navigate("/kiosk", { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Invalid PIN or QR code. Check with your manager."));
    } finally {
      setLoading(false);
    }
  };

  const handleQrScan = useCallback(
    (value: string) => {
      if (loading) return;
      void activateWithSecret(value);
    },
    [activateWithSecret, loading],
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#1A1A1A] px-4 py-10 text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF4500]/20 text-[#FF4500]">
            <Monitor className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-bold">Kiosk Setup</h1>
          <p className="mt-2 text-sm text-white/60">
            Scan the QR from Settings → Kiosk, or enter the 6-digit PIN.
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
          <button
            type="button"
            onClick={() => setMode("scan")}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
              mode === "scan" ? "bg-[#FF4500] text-white" : "text-white/70 hover:text-white"
            }`}
          >
            <QrCode className="h-4 w-4" />
            Scan QR
          </button>
          <button
            type="button"
            onClick={() => setMode("pin")}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
              mode === "pin" ? "bg-[#FF4500] text-white" : "text-white/70 hover:text-white"
            }`}
          >
            <Hash className="h-4 w-4" />
            Enter PIN
          </button>
        </div>

        {mode === "scan" ? (
          <div className="space-y-4">
            <KioskQrScanner onScan={handleQrScan} onError={setError} />
            {loading ? (
              <div className="flex items-center justify-center gap-2 text-sm text-white/70">
                <Loader2 className="h-4 w-4 animate-spin" />
                Activating kiosk...
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <Label className="text-white/80">6-digit PIN</Label>
              <Input
                inputMode="numeric"
                maxLength={6}
                placeholder="482910"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="mt-1 h-12 border-white/15 bg-white/10 text-center text-2xl tracking-[0.4em] text-white"
              />
            </div>

            <div>
              <Label className="text-white/80">Branch ID (optional)</Label>
              <Input
                inputMode="numeric"
                placeholder="Only if PIN fails"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value.replace(/\D/g, ""))}
                className="mt-1 border-white/15 bg-white/10 text-white"
              />
            </div>

            <div>
              <Label className="text-white/80">QR secret (optional)</Label>
              <Input
                placeholder="Paste from owner panel"
                value={qrSecret}
                onChange={(e) => setQrSecret(e.target.value)}
                className="mt-1 border-white/15 bg-white/10 text-white"
              />
            </div>

            <Button
              type="button"
              disabled={loading}
              onClick={handleActivate}
              className="h-12 w-full rounded-xl bg-[#FF4500] text-base font-semibold hover:bg-[#e63e00]"
            >
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : "Activate Kiosk"}
            </Button>
          </div>
        )}

        {error ? <p className="mt-4 text-sm text-red-400">{error}</p> : null}
      </div>
    </div>
  );
};

export default KioskSetup;
