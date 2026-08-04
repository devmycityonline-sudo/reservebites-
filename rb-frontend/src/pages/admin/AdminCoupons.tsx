import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminPlatformApi, type PlatformCoupon } from "@/services/adminPlatformService";
import { adminRestaurantApi } from "@/services/adminRestaurantService";

type CouponForm = {
  code: string;
  discount_type: PlatformCoupon["discount_type"];
  discount_value: string;
  max_discount: string;
  discount_funded_by: "restaurant" | "platform";
  min_order_amount: string;
  valid_from: string;
  valid_until: string;
  usage_limit: string;
  restaurant_id: string;
  is_active: boolean;
};

const EMPTY_FORM: CouponForm = {
  code: "",
  discount_type: "percent",
  discount_value: "",
  max_discount: "",
  discount_funded_by: "platform",
  min_order_amount: "0",
  valid_from: "",
  valid_until: "",
  usage_limit: "",
  restaurant_id: "",
  is_active: true,
};

function toLocalInputValue(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInputValue(value: string): string | null {
  if (!value.trim()) return null;
  return new Date(value).toISOString();
}

function apiErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;
  const data = error.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    for (const key of ["error", "message", "detail", "code"]) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value;
      if (Array.isArray(value) && value[0]) return String(value[0]);
    }
  }
  return fallback;
}

function statusBadgeClass(status: PlatformCoupon["display_status"]) {
  if (status === "active") return "bg-green-600/10 text-green-600 border-0";
  if (status === "scheduled") return "bg-blue-600/10 text-blue-600 border-0";
  return "bg-muted text-muted-foreground border-0";
}

export default function AdminCoupons() {
  const [coupons, setCoupons] = useState<PlatformCoupon[]>([]);
  const [restaurants, setRestaurants] = useState<Array<{ id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PlatformCoupon | null>(null);
  const [form, setForm] = useState<CouponForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const loadCoupons = async () => {
    try {
      const { data } = await adminPlatformApi.coupons();
      setCoupons(data.results);
    } catch {
      toast.error("Failed to load coupons");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCoupons();
    void adminRestaurantApi
      .list({ page_size: 500 })
      .then(({ data }) => setRestaurants(data.results.map((r) => ({ id: r.id, name: r.name }))))
      .catch(() => undefined);
  }, []);

  const resetForm = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
  };

  const openCreate = () => {
    resetForm();
    setForm({
      ...EMPTY_FORM,
      valid_from: toLocalInputValue(new Date().toISOString()),
    });
    setDialogOpen(true);
  };

  const openEdit = (coupon: PlatformCoupon) => {
    setEditing(coupon);
    setForm({
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      max_discount: coupon.max_discount ?? "",
      discount_funded_by: coupon.discount_funded_by ?? "platform",
      min_order_amount: coupon.min_order_amount,
      valid_from: toLocalInputValue(coupon.valid_from),
      valid_until: toLocalInputValue(coupon.valid_until),
      usage_limit: coupon.usage_limit != null ? String(coupon.usage_limit) : "",
      restaurant_id: coupon.restaurant != null ? String(coupon.restaurant) : "",
      is_active: coupon.is_active,
    });
    setDialogOpen(true);
  };

  const buildPayload = () => {
    const validFrom = fromLocalInputValue(form.valid_from);
    if (!validFrom) {
      toast.error("Valid from date is required");
      return null;
    }
    if (!form.code.trim()) {
      toast.error("Coupon code is required");
      return null;
    }
    return {
      code: form.code.trim().toUpperCase(),
      discount_type: form.discount_type,
      discount_value: form.discount_type === "free_delivery" ? "0" : form.discount_value || "0",
      max_discount: form.max_discount ? form.max_discount : null,
      discount_funded_by: form.discount_funded_by,
      min_order_amount: form.min_order_amount || "0",
      valid_from: validFrom,
      valid_until: fromLocalInputValue(form.valid_until),
      usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
      restaurant: form.restaurant_id ? Number(form.restaurant_id) : null,
      is_active: form.is_active,
    };
  };

  const handleSave = async () => {
    const payload = buildPayload();
    if (!payload) return;
    setSaving(true);
    try {
      if (editing) {
        await adminPlatformApi.updateCoupon(editing.id, payload);
        toast.success("Coupon updated");
      } else {
        await adminPlatformApi.createCoupon(payload);
        toast.success("Coupon created");
      }
      setDialogOpen(false);
      resetForm();
      await loadCoupons();
    } catch (error) {
      toast.error(apiErrorMessage(error, "Failed to save coupon"));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (coupon: PlatformCoupon) => {
    setTogglingId(coupon.id);
    try {
      await adminPlatformApi.updateCoupon(coupon.id, { is_active: !coupon.is_active });
      await loadCoupons();
      toast.success(coupon.is_active ? "Coupon deactivated" : "Coupon activated");
    } catch {
      toast.error("Failed to update coupon status");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    const ok = await confirmAction({
      title: "Delete this coupon?",
      description: "This coupon will be permanently removed.",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await adminPlatformApi.deleteCoupon(id);
      setCoupons((prev) => prev.filter((c) => c.id !== id));
      toast.success("Coupon deleted");
    } catch {
      toast.error("Failed to delete coupon");
    }
  };

  return (
    <AdminPanelLayout pageTitle="Promo & Coupons">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Platform-wide promo codes (separate from per-restaurant offers).
          </p>
          <Button className="gap-2" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Create Coupon
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-3 text-left font-medium">Code</th>
                  <th className="p-3 text-left font-medium">Discount</th>
                  <th className="p-3 text-left font-medium">Scope</th>
                  <th className="p-3 text-left font-medium">Usage</th>
                  <th className="p-3 text-left font-medium">Expires</th>
                  <th className="p-3 text-left font-medium">Status</th>
                  <th className="p-3 text-left font-medium">Active</th>
                  <th className="p-3 text-left font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      No coupons yet. Create your first promo code.
                    </td>
                  </tr>
                ) : (
                  coupons.map((coupon) => (
                    <tr key={coupon.id} className="border-b hover:bg-muted/30">
                      <td className="p-3">
                        <code className="rounded bg-muted px-2 py-0.5 text-xs font-bold">{coupon.code}</code>
                      </td>
                      <td className="p-3">{coupon.discount_label}</td>
                      <td className="p-3 text-muted-foreground">
                        {coupon.restaurant_name ?? "Platform-wide"}
                      </td>
                      <td className="p-3">
                        {coupon.usage_count}
                        {coupon.usage_limit != null ? ` / ${coupon.usage_limit}` : " / ∞"}
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {coupon.valid_until
                          ? new Date(coupon.valid_until).toLocaleDateString()
                          : "No expiry"}
                      </td>
                      <td className="p-3">
                        <Badge className={statusBadgeClass(coupon.display_status)}>
                          {coupon.display_status}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <Switch
                          checked={coupon.is_active}
                          disabled={togglingId === coupon.id}
                          onCheckedChange={() => void handleToggle(coupon)}
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(coupon)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={() => void handleDelete(coupon.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Coupon" : "Create Coupon"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="code">Code</Label>
              <Input
                id="code"
                value={form.code}
                onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
                placeholder="SAVE15"
              />
            </div>
            <div className="grid gap-2">
              <Label>Discount type</Label>
              <Select
                value={form.discount_type}
                onValueChange={(v) =>
                  setForm((prev) => ({ ...prev, discount_type: v as PlatformCoupon["discount_type"] }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="percent">Percentage off</SelectItem>
                  <SelectItem value="flat">Flat amount off</SelectItem>
                  <SelectItem value="free_delivery">Free delivery</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.discount_type !== "free_delivery" && (
              <div className="grid gap-2">
                <Label htmlFor="discount_value">
                  {form.discount_type === "percent" ? "Percent" : "Amount (₹)"}
                </Label>
                <Input
                  id="discount_value"
                  type="number"
                  min="0"
                  value={form.discount_value}
                  onChange={(e) => setForm((prev) => ({ ...prev, discount_value: e.target.value }))}
                />
              </div>
            )}
            {form.discount_type === "percent" && (
              <div className="grid gap-2">
                <Label htmlFor="max_discount">Max discount (₹, optional)</Label>
                <Input
                  id="max_discount"
                  type="number"
                  min="0"
                  value={form.max_discount}
                  onChange={(e) => setForm((prev) => ({ ...prev, max_discount: e.target.value }))}
                />
              </div>
            )}
            <div className="grid gap-2">
              <Label>Discount funded by</Label>
              <Select
                value={form.discount_funded_by}
                onValueChange={(v) =>
                  setForm((prev) => ({
                    ...prev,
                    discount_funded_by: v as "restaurant" | "platform",
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="platform">Platform (default — no restaurant GST reduction)</SelectItem>
                  <SelectItem value="restaurant">Restaurant (reduces GST taxable value)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="min_order_amount">Min order (₹)</Label>
              <Input
                id="min_order_amount"
                type="number"
                min="0"
                value={form.min_order_amount}
                onChange={(e) => setForm((prev) => ({ ...prev, min_order_amount: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="valid_from">Valid from</Label>
                <Input
                  id="valid_from"
                  type="datetime-local"
                  value={form.valid_from}
                  onChange={(e) => setForm((prev) => ({ ...prev, valid_from: e.target.value }))}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="valid_until">Valid until (optional)</Label>
                <Input
                  id="valid_until"
                  type="datetime-local"
                  value={form.valid_until}
                  onChange={(e) => setForm((prev) => ({ ...prev, valid_until: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="usage_limit">Usage limit (blank = unlimited)</Label>
              <Input
                id="usage_limit"
                type="number"
                min="1"
                value={form.usage_limit}
                onChange={(e) => setForm((prev) => ({ ...prev, usage_limit: e.target.value }))}
              />
            </div>
            <div className="grid gap-2">
              <Label>Restaurant scope</Label>
              <Select
                value={form.restaurant_id || "platform"}
                onValueChange={(v) =>
                  setForm((prev) => ({ ...prev, restaurant_id: v === "platform" ? "" : v }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Platform-wide" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="platform">Platform-wide</SelectItem>
                  {restaurants.map((r) => (
                    <SelectItem key={r.id} value={String(r.id)}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="is_active">Active</Label>
              <Switch
                id="is_active"
                checked={form.is_active}
                onCheckedChange={(checked) => setForm((prev) => ({ ...prev, is_active: checked }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? "Save changes" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
}
