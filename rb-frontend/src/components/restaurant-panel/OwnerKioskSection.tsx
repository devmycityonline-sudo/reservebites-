import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Monitor, Plus, Wifi, WifiOff } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getBranches, updateBranch } from "@/services/restaurantService";
import kioskApi, { type KioskStatus, type OwnerKiosk } from "@/services/kioskApi";

type OwnerKioskSectionProps = {
  restaurantId: number;
  branchId: number;
};

const statusLabel: Record<KioskStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  maintenance: "Maintenance",
};

export default function OwnerKioskSection({ restaurantId, branchId }: OwnerKioskSectionProps) {
  const queryClient = useQueryClient();
  const [newName, setNewName] = useState("");
  const [upiVpa, setUpiVpa] = useState("");
  const [savingUpi, setSavingUpi] = useState(false);

  const kiosksQuery = useQuery({
    queryKey: ["owner-kiosks", restaurantId, branchId],
    queryFn: async () => {
      const { data } = await kioskApi.list(restaurantId, branchId);
      if (!data.success) throw new Error("Failed to load kiosks");
      return data.data ?? [];
    },
    enabled: Boolean(restaurantId && branchId),
    refetchInterval: 30_000,
  });

  const branchesQuery = useQuery({
    queryKey: ["owner-branch", restaurantId, branchId],
    queryFn: async () => {
      const { data } = await getBranches(restaurantId);
      return (data.data ?? []).find((branch) => branch.id === branchId) ?? null;
    },
    enabled: Boolean(restaurantId && branchId),
  });

  useEffect(() => {
    if (branchesQuery.data?.kiosk_upi_vpa !== undefined) {
      setUpiVpa(branchesQuery.data.kiosk_upi_vpa ?? "");
    }
  }, [branchesQuery.data?.kiosk_upi_vpa]);

  const createMutation = useMutation({
    mutationFn: (name: string) => kioskApi.create(restaurantId, branchId, name),
    onSuccess: () => {
      toast.success("Kiosk created");
      setNewName("");
      void queryClient.invalidateQueries({ queryKey: ["owner-kiosks", restaurantId, branchId] });
    },
    onError: () => toast.error("Failed to create kiosk"),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      kioskId,
      payload,
    }: {
      kioskId: string;
      payload: Partial<Pick<OwnerKiosk, "name" | "status">>;
    }) => kioskApi.update(restaurantId, branchId, kioskId, payload),
    onSuccess: () => {
      toast.success("Kiosk updated");
      void queryClient.invalidateQueries({ queryKey: ["owner-kiosks", restaurantId, branchId] });
    },
    onError: () => toast.error("Failed to update kiosk"),
  });

  const handleCreate = () => {
    const name = newName.trim();
    if (!name) {
      toast.error("Enter a kiosk name");
      return;
    }
    createMutation.mutate(name);
  };

  const handleSaveUpi = async () => {
    setSavingUpi(true);
    try {
      await updateBranch(restaurantId, branchId, { kiosk_upi_vpa: upiVpa.trim() });
      toast.success("Kiosk UPI ID saved");
      void queryClient.invalidateQueries({ queryKey: ["owner-branch", restaurantId, branchId] });
    } catch {
      toast.error("Failed to save UPI ID");
    } finally {
      setSavingUpi(false);
    }
  };

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <Monitor className="h-5 w-5 text-orange-500" />
        <h2 className="text-lg font-bold">Kiosks</h2>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Each kiosk is tied to this branch. Share the PIN or QR with staff to activate the device at{" "}
        <code className="rounded bg-muted px-1">/kiosk/setup</code>.
      </p>

      <div className="mb-4 rounded-xl border bg-orange-50/40 p-4">
        <Label className="text-xs text-muted-foreground">Kiosk UPI VPA (for QR payments)</Label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="merchant@upi"
            value={upiVpa}
            onChange={(e) => setUpiVpa(e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            disabled={savingUpi}
            onClick={handleSaveUpi}
          >
            {savingUpi ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save UPI"}
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Customers scanning UPI QR on the kiosk pay to this ID. Online status refreshes every 30 seconds.
        </p>
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input
          placeholder='Kiosk name (e.g. "Entrance Kiosk")'
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <Button
          type="button"
          className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
          disabled={createMutation.isPending}
          onClick={handleCreate}
        >
          {createMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Plus className="mr-2 h-4 w-4" />
              Add Kiosk
            </>
          )}
        </Button>
      </div>

      {kiosksQuery.isLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
        </div>
      ) : null}

      {!kiosksQuery.isLoading && (kiosksQuery.data?.length ?? 0) === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No kiosks yet. Add one to generate a PIN and QR code.
        </p>
      ) : null}

      <div className="space-y-4">
        {(kiosksQuery.data ?? []).map((kiosk) => (
          <KioskCard
            key={kiosk.id}
            kiosk={kiosk}
            saving={updateMutation.isPending}
            onStatusChange={(status) =>
              updateMutation.mutate({ kioskId: kiosk.id, payload: { status } })
            }
          />
        ))}
      </div>
    </section>
  );
}

function KioskCard({
  kiosk,
  saving,
  onStatusChange,
}: {
  kiosk: OwnerKiosk;
  saving: boolean;
  onStatusChange: (status: KioskStatus) => void;
}) {
  const qrValue = JSON.stringify(kiosk.qr_payload);

  return (
    <div className="rounded-2xl border p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-3">
          <div>
            <p className="text-base font-semibold">{kiosk.name}</p>
            <p className="text-xs text-muted-foreground">
              {kiosk.is_online ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-green-600">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
                  </span>
                  <Wifi className="h-3.5 w-3.5" />
                  Online
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-gray-500">
                  <WifiOff className="h-3.5 w-3.5" />
                  Offline
                </span>
              )}
              {kiosk.last_sync ? ` · Last seen ${new Date(kiosk.last_sync).toLocaleString()}` : ""}
            </p>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground">6-digit PIN</Label>
            <p className="font-mono text-3xl font-bold tracking-[0.3em] text-orange-600">{kiosk.pin}</p>
          </div>

          <div className="max-w-xs">
            <Label className="text-xs text-muted-foreground">Status</Label>
            <Select
              value={kiosk.status}
              disabled={saving}
              onValueChange={(value) => onStatusChange(value as KioskStatus)}
            >
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(statusLabel).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-col items-center rounded-xl border bg-white p-4">
          <QRCodeSVG value={qrValue} size={160} />
          <p className="mt-2 text-center text-xs text-muted-foreground">Scan on device at /kiosk/setup</p>
        </div>
      </div>
    </div>
  );
}
