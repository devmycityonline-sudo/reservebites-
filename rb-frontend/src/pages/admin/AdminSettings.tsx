import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { adminPlatformApi, type PlatformSettings } from "@/services/adminPlatformService";

const AdminSettings = () => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Partial<PlatformSettings>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      const { data: res } = await adminPlatformApi.settings();
      return res;
    },
  });

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: (payload: Partial<PlatformSettings>) => adminPlatformApi.updateSettings(payload),
    onSuccess: (res) => {
      setForm(res.data);
      queryClient.setQueryData(["admin-settings"], res.data);
      toast.success("Settings saved");
    },
    onError: () => toast.error("Failed to save settings"),
  });

  const update = (key: keyof PlatformSettings, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  if (isLoading) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Platform Settings</h1>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Commission & Fees</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Input
              placeholder="Delivery commission %"
              value={form.commission_delivery ?? ""}
              onChange={(e) => update("commission_delivery", e.target.value)}
            />
            <Input
              placeholder="Dine-in commission %"
              value={form.commission_dine_in ?? ""}
              onChange={(e) => update("commission_dine_in", e.target.value)}
            />
            <Input
              placeholder="Takeaway commission %"
              value={form.commission_takeaway ?? ""}
              onChange={(e) => update("commission_takeaway", e.target.value)}
            />
            <Input
              placeholder="Drive-through commission %"
              value={form.commission_drive_through ?? ""}
              onChange={(e) => update("commission_drive_through", e.target.value)}
            />
            <Input
              placeholder="Default delivery fee"
              value={form.default_delivery_fee ?? ""}
              onChange={(e) => update("default_delivery_fee", e.target.value)}
            />
            <Input
              placeholder="Minimum order amount"
              value={form.min_order_amount ?? ""}
              onChange={(e) => update("min_order_amount", e.target.value)}
            />
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-bold">Tax & Feature Flags</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              placeholder="GST %"
              value={form.gst_percent ?? ""}
              onChange={(e) => update("gst_percent", e.target.value)}
            />
            <label className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
              Enable Drive-through globally
              <Switch
                checked={Boolean(form.feature_flag_drive_through)}
                onCheckedChange={(v) => update("feature_flag_drive_through", v)}
              />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
              Enable Dine-in globally
              <Switch
                checked={Boolean(form.feature_flag_dine_in)}
                onCheckedChange={(v) => update("feature_flag_dine_in", v)}
              />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
              Enable Takeaway globally
              <Switch
                checked={Boolean(form.feature_flag_takeaway)}
                onCheckedChange={(v) => update("feature_flag_takeaway", v)}
              />
            </label>
          </div>
        </section>

        <Button
          className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate(form)}
        >
          {saveMutation.isPending ? "Saving…" : "Save Settings"}
        </Button>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminSettings;
