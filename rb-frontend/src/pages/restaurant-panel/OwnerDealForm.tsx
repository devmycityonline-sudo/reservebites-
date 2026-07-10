import { useEffect, useState } from "react";
import { addDays, format } from "date-fns";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { useBranchContext } from "@/hooks/useBranchContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { dealApi } from "@/services/dealService";
import { offerApi } from "@/services/offerService";
import {
  DEAL_SERVICE_OPTIONS,
  type DealDiscountType,
  type RestaurantDealWritePayload,
} from "@/types/deal";
import type { Offer } from "@/types/offer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const defaultValidFrom = () => format(new Date(), "yyyy-MM-dd");
const defaultValidTill = () => format(addDays(new Date(), 30), "yyyy-MM-dd");

const emptyForm = (): RestaurantDealWritePayload => ({
  title: "",
  badgeText: "",
  description: "",
  discountType: "PERCENTAGE",
  discountValue: 10,
  maxDiscountCap: null,
  minOrderValue: 0,
  applicableService: "all",
  validFrom: defaultValidFrom(),
  validTill: defaultValidTill(),
  isActive: true,
  isFeatured: false,
  linkedOfferId: null,
});

const OwnerDealForm = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const editingId = id ? Number(id) : null;
  const isEdit = Boolean(editingId && Number.isFinite(editingId));
  const { restaurantId } = useBranchContext();

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<RestaurantDealWritePayload>(emptyForm);
  const [restaurantOffers, setRestaurantOffers] = useState<Offer[]>([]);

  useEffect(() => {
    if (!restaurantId) return;
    offerApi
      .list(restaurantId)
      .then((res) => setRestaurantOffers(res.data.filter((o) => o.isActive)))
      .catch(() => setRestaurantOffers([]));
  }, [restaurantId]);

  useEffect(() => {
    if (!restaurantId || !isEdit) {
      setLoading(false);
      return;
    }
    setLoading(true);
    dealApi
      .list(restaurantId)
      .then((deals) => {
        const deal = deals.find((d) => d.id === editingId);
        if (!deal) {
          toast.error("Deal not found");
          navigate("/restaurant-panel/deals", { replace: true });
          return;
        }
        setForm({
          title: deal.title,
          badgeText: deal.badgeText,
          description: deal.description,
          discountType: deal.discountType,
          discountValue: Number(deal.discountValue),
          maxDiscountCap: deal.maxDiscountCap != null ? Number(deal.maxDiscountCap) : null,
          minOrderValue: Number(deal.minOrderValue),
          applicableService: deal.applicableService,
          validFrom: deal.validFrom,
          validTill: deal.validTill,
          isActive: deal.isActive,
          isFeatured: deal.isFeatured,
          linkedOfferId: deal.linkedOfferId ?? null,
        });
      })
      .catch(() => toast.error("Failed to load deal"))
      .finally(() => setLoading(false));
  }, [restaurantId, isEdit, editingId, navigate]);

  const saveDeal = async () => {
    if (!restaurantId) return;
    if (!form.title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!form.badgeText.trim()) {
      toast.error("Badge text is required");
      return;
    }
    if (form.badgeText.length > 20) {
      toast.error("Badge text must be 20 characters or fewer");
      return;
    }
    if (form.validTill < form.validFrom) {
      toast.error("Valid till must be on or after valid from");
      return;
    }

    setSaving(true);
    try {
      if (isEdit && editingId) {
        await dealApi.update(restaurantId, editingId, form);
        toast.success("Deal updated");
      } else {
        await dealApi.create(restaurantId, form);
        toast.success("Deal created");
      }
      navigate("/restaurant-panel/deals");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save deal");
    } finally {
      setSaving(false);
    }
  };

  if (!restaurantId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">
          Select a restaurant from the header to manage deals.
        </div>
      </OwnerPanelLayout>
    );
  }

  if (loading) {
    return (
      <OwnerPanelLayout>
        <div className="flex justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-[#E8471A]" />
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_280px]">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" size="icon" onClick={() => navigate("/restaurant-panel/deals")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">{isEdit ? "Edit Deal" : "Create Deal"}</h1>
              <p className="text-sm text-slate-500">Badge shown on restaurant listing — no coupon code</p>
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm">
            <div className="space-y-2">
              <Label>Title</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="20% off this weekend"
              />
            </div>

            <div className="space-y-2">
              <Label>Badge text (max 20 chars)</Label>
              <Input
                maxLength={20}
                value={form.badgeText}
                onChange={(e) => setForm({ ...form, badgeText: e.target.value.toUpperCase() })}
                placeholder="20% OFF"
              />
              <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">
                {form.badgeText.trim() || "PREVIEW"}
              </span>
            </div>

            <div className="space-y-2">
              <Label>Description (optional)</Label>
              <Textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Valid on all mains this weekend"
              />
            </div>

            <div className="space-y-2">
              <Label>Discount type</Label>
              <div className="flex gap-2">
                {(["PERCENTAGE", "FLAT"] as DealDiscountType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setForm({ ...form, discountType: type })}
                    className={cn(
                      "rounded-xl border px-4 py-2 text-sm font-semibold transition",
                      form.discountType === type
                        ? "border-[#E8471A] bg-orange-50 text-[#E8471A]"
                        : "border-slate-200 text-slate-600 hover:border-orange-200",
                    )}
                  >
                    {type === "PERCENTAGE" ? "Percentage" : "Flat ₹"}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{form.discountType === "PERCENTAGE" ? "Discount %" : "Discount ₹"}</Label>
                <Input
                  type="number"
                  min="0"
                  value={form.discountValue}
                  onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                />
              </div>
              {form.discountType === "PERCENTAGE" ? (
                <div className="space-y-2">
                  <Label>Max discount cap (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="Optional"
                    value={form.maxDiscountCap ?? ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        maxDiscountCap: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </div>
              ) : null}
              <div className="space-y-2">
                <Label>Min order value (₹)</Label>
                <Input
                  type="number"
                  min="0"
                  value={form.minOrderValue ?? 0}
                  onChange={(e) => setForm({ ...form, minOrderValue: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Applicable service</Label>
              <div className="flex flex-wrap gap-2">
                {DEAL_SERVICE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setForm({ ...form, applicableService: opt.value })}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                      form.applicableService === opt.value
                        ? "border-[#E8471A] bg-[#E8471A] text-white"
                        : "border-slate-200 text-slate-600 hover:border-orange-200",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Link to offer code (optional)</Label>
              <Select
                value={form.linkedOfferId != null ? String(form.linkedOfferId) : "none"}
                onValueChange={(value) =>
                  setForm({
                    ...form,
                    linkedOfferId: value === "none" ? null : Number(value),
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="No linked offer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No linked offer (display only)</SelectItem>
                  {restaurantOffers.map((offer) => (
                    <SelectItem key={offer.id} value={String(offer.id)}>
                      {offer.code} — {offer.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-500">
                When linked, customers can apply the real promo code from this deal badge.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Valid from</Label>
                <Input
                  type="date"
                  value={form.validFrom}
                  onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Valid till</Label>
                <Input
                  type="date"
                  value={form.validTill}
                  onChange={(e) => setForm({ ...form, validTill: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-3 border-t pt-4">
              <label className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-700">Show in homepage offers section</span>
                <Switch
                  checked={form.isFeatured}
                  onCheckedChange={(checked) => setForm({ ...form, isFeatured: checked })}
                />
              </label>
              <label className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-700">Active</span>
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(checked) => setForm({ ...form, isActive: checked })}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => navigate("/restaurant-panel/deals")} disabled={saving}>
              Cancel
            </Button>
            <Button
              className="bg-[#E8471A] text-white hover:bg-[#d03d15]"
              disabled={saving}
              onClick={() => void saveDeal()}
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {isEdit ? "Save changes" : "Create deal"}
            </Button>
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              How it appears on restaurant listing
            </p>
            <div className="mt-4 overflow-hidden rounded-xl border">
              <div className="h-28 bg-gradient-to-br from-orange-100 to-amber-50" />
              <div className="relative p-3">
                <span className="absolute -top-3 left-3 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700 shadow-sm">
                  {form.badgeText.trim() || "DEAL"}
                </span>
                <p className="mt-4 text-sm font-bold text-slate-800">Your Restaurant</p>
                <p className="text-xs text-slate-500">North Indian · 4.2 ★</p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerDealForm;
