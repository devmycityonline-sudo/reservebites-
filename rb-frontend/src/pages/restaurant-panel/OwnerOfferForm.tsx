import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Info, Loader2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  fromDateTimeLocalValue,
  generateOfferCode,
  offerApi,
  toDateTimeLocalValue,
} from "@/services/offerService";
import { getActiveRestaurantId } from "@/services/restaurantService";
import type {
  DiscountType,
  Offer,
  OfferMenuItem,
  OfferServiceType,
  OfferType,
  OfferWritePayload,
} from "@/types/offer";
import { OFFER_SERVICE_OPTIONS, OFFER_TYPE_OPTIONS } from "@/types/offer";

const defaultEnd = () => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString();
};

const emptyForm = (restaurantId: number): OfferWritePayload => ({
  restaurantId,
  title: "",
  code: generateOfferCode(),
  description: "",
  type: "FLAT",
  discountType: "PERCENTAGE",
  discountValue: 10,
  minOrderValue: null,
  maxDiscountCap: null,
  applicableTo: [],
  buyQuantity: null,
  getQuantity: null,
  startDate: new Date().toISOString(),
  endDate: defaultEnd(),
  allDay: true,
  maxTotalUses: null,
  maxUsesPerUser: 1,
  isActive: true,
  showOnPage: true,
  serviceTypes: [],
});

function SectionHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="border-b border-slate-100 pb-2">
      <h3 className="text-sm font-bold text-slate-800">{title}</h3>
      {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

const OwnerOfferForm = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const editingId = id ? Number(id) : null;
  const isEdit = Boolean(editingId && Number.isFinite(editingId));
  const restaurantId = getActiveRestaurantId();

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Offer | null>(null);
  const [form, setForm] = useState<OfferWritePayload | null>(null);
  const [menuItems, setMenuItems] = useState<OfferMenuItem[]>([]);
  const [allServices, setAllServices] = useState(true);
  const [itemSearch, setItemSearch] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [manualItemName, setManualItemName] = useState("");
  const [manualCategoryName, setManualCategoryName] = useState("");

  const menuCategories = useMemo(() => {
    const map = new Map<number, string>();
    menuItems.forEach((item) => map.set(item.categoryId, item.categoryName));
    return Array.from(map.entries())
      .map(([cid, name]) => ({ id: cid, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [menuItems]);

  const loadFormOptions = useCallback(async () => {
    if (!restaurantId) return;
    try {
      const itemsRes = await offerApi.menuItems(restaurantId);
      setMenuItems(itemsRes.data);
    } catch {
      toast.error("Failed to load menu items");
    }
  }, [restaurantId]);

  useEffect(() => {
    if (!restaurantId) return;
    void loadFormOptions();
    if (!isEdit) {
      setForm(emptyForm(restaurantId));
      setAllServices(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    offerApi
      .list(restaurantId)
      .then((res) => {
        const offer = res.data.find((o) => o.id === editingId);
        if (!offer) {
          toast.error("Offer not found");
          navigate("/restaurant-panel/offers", { replace: true });
          return;
        }
        const services = offer.serviceTypes ?? [];
        setEditing(offer);
        setAllServices(services.length === 0);
        setForm({
          restaurantId: offer.restaurantId,
          title: offer.title,
          code: offer.code,
          description: offer.description,
          type: offer.type,
          discountType: offer.discountType,
          discountValue: Number(offer.discountValue),
          minOrderValue: offer.minOrderValue != null ? Number(offer.minOrderValue) : null,
          maxDiscountCap: offer.maxDiscountCap != null ? Number(offer.maxDiscountCap) : null,
          applicableTo: offer.applicableTo ?? [],
          buyQuantity: offer.buyQuantity ?? null,
          getQuantity: offer.getQuantity ?? null,
          startDate: offer.startDate,
          endDate: offer.endDate,
          allDay: offer.allDay,
          maxTotalUses: offer.maxTotalUses ?? null,
          maxUsesPerUser: offer.maxUsesPerUser ?? null,
          isActive: offer.isActive,
          showOnPage: offer.showOnPage,
          serviceTypes: services,
        });
      })
      .catch(() => toast.error("Failed to load offer"))
      .finally(() => setLoading(false));
  }, [restaurantId, isEdit, editingId, navigate, loadFormOptions]);

  const toggleApplicable = (itemId: number, checked: boolean) => {
    if (!form) return;
    setForm((prev) => {
      if (!prev) return prev;
      const current = prev.applicableTo ?? [];
      return {
        ...prev,
        applicableTo: checked ? [...current, itemId] : current.filter((x) => x !== itemId),
      };
    });
  };

  const toggleServiceType = (value: OfferServiceType, checked: boolean) => {
    if (!form) return;
    setForm((prev) => {
      if (!prev) return prev;
      const current = prev.serviceTypes ?? [];
      const next = checked ? [...current, value] : current.filter((x) => x !== value);
      return { ...prev, serviceTypes: next };
    });
    if (checked) setAllServices(false);
  };

  const handleAllServicesChange = (checked: boolean) => {
    setAllServices(checked);
    if (checked && form) setForm({ ...form, serviceTypes: [] });
  };

  const addItemByName = () => {
    const query = manualItemName.trim().toLowerCase();
    if (!query) return;
    const matches = menuItems.filter((item) => item.name.toLowerCase().includes(query));
    if (matches.length === 0) {
      toast.error("No matching dish found. Add it to your menu first, or check the spelling.");
      return;
    }
    if (matches.length > 1) {
      toast.message("Multiple matches — select from the list below", {
        description: matches.slice(0, 3).map((m) => m.name).join(", "),
      });
      setItemSearch(query);
      return;
    }
    toggleApplicable(matches[0].id, true);
    setManualItemName("");
    toast.success(`Added ${matches[0].name}`);
  };

  const addCategoryByName = () => {
    const query = manualCategoryName.trim().toLowerCase();
    if (!query) return;
    const matches = menuCategories.filter((cat) => cat.name.toLowerCase().includes(query));
    if (matches.length === 0) {
      toast.error("No matching menu section found. Create the category in Menu first.");
      return;
    }
    if (matches.length > 1) {
      toast.message("Multiple matches — select from the list below");
      setCategorySearch(query);
      return;
    }
    toggleApplicable(matches[0].id, true);
    setManualCategoryName("");
    toast.success(`Added ${matches[0].name}`);
  };

  const saveOffer = async () => {
    if (!form || !restaurantId) return;
    if (!form.title.trim() || !form.code.trim()) {
      toast.error("Please add an offer name and promo code");
      return;
    }
    if (!allServices && !(form.serviceTypes?.length ?? 0)) {
      toast.error("Select at least one service, or choose “All services”");
      return;
    }
    if (form.type === "BOGO" && (!form.buyQuantity || !form.getQuantity)) {
      toast.error("Enter buy and free quantities for Buy X Get Y offers");
      return;
    }
    if (form.type === "CATEGORY" && !(form.applicableTo?.length ?? 0)) {
      toast.error("Select or add at least one menu section");
      return;
    }
    if (form.type === "ITEM" && !(form.applicableTo?.length ?? 0)) {
      toast.error("Select or add at least one dish");
      return;
    }

    setSaving(true);
    try {
      const payload: OfferWritePayload = {
        ...form,
        restaurantId,
        serviceTypes: allServices ? [] : form.serviceTypes ?? [],
      };
      if (editing) {
        await offerApi.update(editing.id, payload);
        toast.success("Offer updated");
      } else {
        await offerApi.create(payload);
        toast.success("Offer created");
      }
      navigate("/restaurant-panel/offers");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save offer");
    } finally {
      setSaving(false);
    }
  };

  const needsDiscountFields = form && form.type !== "FREE_DELIVERY";
  const needsApplicability = form && (form.type === "CATEGORY" || form.type === "ITEM" || form.type === "BOGO");
  const needsBogo = form && form.type === "BOGO";
  const selectedTypeHint = OFFER_TYPE_OPTIONS.find((o) => o.value === form?.type)?.hint;

  const filteredMenuItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter((item) => item.name.toLowerCase().includes(q));
  }, [menuItems, itemSearch]);

  const filteredMenuCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return menuCategories;
    return menuCategories.filter((cat) => cat.name.toLowerCase().includes(q));
  }, [menuCategories, categorySearch]);

  if (!restaurantId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">
          Select a restaurant from the header to manage offers.
        </div>
      </OwnerPanelLayout>
    );
  }

  if (loading || !form) {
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
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Button type="button" variant="ghost" size="icon" onClick={() => navigate("/restaurant-panel/offers")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">{isEdit ? "Edit Offer" : "Create Offer"}</h1>
            <p className="text-sm text-slate-500">Promo codes customers apply at cart and checkout</p>
          </div>
        </div>

        <div className="space-y-6">
              <section className="space-y-3">
                <SectionHeading
                  title="1. Name & promo code"
                  hint="Customers will see the name on your restaurant page and enter the code at checkout."
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Offer name</Label>
                    <Input
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="Weekend Special"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Promo code</Label>
                    <div className="flex gap-2">
                      <Input
                        value={form.code}
                        onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                        placeholder="WEEKEND20"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setForm({ ...form, code: generateOfferCode() })}
                      >
                        Auto
                      </Button>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Short description (optional)</Label>
                  <Textarea
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="e.g. Valid on weekends only"
                    rows={2}
                  />
                </div>
              </section>

              <section className="space-y-3">
                <SectionHeading
                  title="2. Which service is this for?"
                  hint="Choose all services for a general offer, or pick specific ones like Delivery only."
                />
                <label className="flex items-center gap-2 rounded-xl border bg-orange-50/50 p-3 text-sm">
                  <Checkbox checked={allServices} onCheckedChange={(c) => handleAllServicesChange(Boolean(c))} />
                  <span className="font-medium">All services (Delivery, Dine-in, Takeaway, Drive-through)</span>
                </label>
                {!allServices ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {OFFER_SERVICE_OPTIONS.map((service) => (
                      <label
                        key={service.value}
                        className="flex items-center gap-2 rounded-xl border p-3 text-sm"
                      >
                        <Checkbox
                          checked={form.serviceTypes?.includes(service.value)}
                          onCheckedChange={(c) => toggleServiceType(service.value, Boolean(c))}
                        />
                        <span>{service.label} only</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </section>

              <section className="space-y-3">
                <SectionHeading
                  title="3. What kind of discount?"
                  hint="Pick the option that best matches what you want to give customers."
                />
                <div className="space-y-2">
                  <Label>Discount type</Label>
                  <Select
                    value={form.type}
                    onValueChange={(v) =>
                      setForm({ ...form, type: v as OfferType, applicableTo: [] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {OFFER_TYPE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedTypeHint ? (
                    <p className="flex items-start gap-1.5 text-xs text-slate-500">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {selectedTypeHint}
                    </p>
                  ) : null}
                </div>
              </section>

              <section className="space-y-3">
                <SectionHeading title="4. Discount amount" hint="Set how much the customer saves." />
                {needsDiscountFields ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Percentage or flat ₹?</Label>
                      <Select
                        value={form.discountType}
                        onValueChange={(v) => setForm({ ...form, discountType: v as DiscountType })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PERCENTAGE">Percentage (%)</SelectItem>
                          <SelectItem value="FLAT">Fixed amount (₹)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>{form.discountType === "PERCENTAGE" ? "Discount %" : "Discount ₹"}</Label>
                      <Input
                        type="number"
                        min="0"
                        value={form.discountValue}
                        onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Minimum order (₹)</Label>
                      <Input
                        type="number"
                        min="0"
                        placeholder="Optional"
                        value={form.minOrderValue ?? ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            minOrderValue: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Maximum savings cap (₹)</Label>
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
                  </div>
                ) : form.type === "FREE_DELIVERY" ? (
                  <div className="space-y-2">
                    <Label>Minimum order for free delivery (₹)</Label>
                    <Input
                      type="number"
                      min="0"
                      placeholder="Optional"
                      value={form.minOrderValue ?? ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          minOrderValue: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  </div>
                ) : null}

                {needsBogo ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Customer buys (qty)</Label>
                      <Input
                        type="number"
                        min="1"
                        value={form.buyQuantity ?? ""}
                        onChange={(e) =>
                          setForm({ ...form, buyQuantity: Number(e.target.value) || null })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Customer gets free (qty)</Label>
                      <Input
                        type="number"
                        min="1"
                        value={form.getQuantity ?? ""}
                        onChange={(e) =>
                          setForm({ ...form, getQuantity: Number(e.target.value) || null })
                        }
                      />
                    </div>
                  </div>
                ) : null}
              </section>

              {needsApplicability && form.type === "CATEGORY" ? (
                <section className="space-y-3">
                  <SectionHeading
                    title="5. Which menu sections?"
                    hint="Discount applies when items from these sections are in the cart."
                  />
                  <Input
                    placeholder="Search menu sections..."
                    value={categorySearch}
                    onChange={(e) => setCategorySearch(e.target.value)}
                  />
                  <div className="max-h-36 overflow-y-auto rounded-xl border p-3 space-y-2">
                    {filteredMenuCategories.length === 0 ? (
                      <p className="text-xs text-slate-500">No menu sections found. Add categories in Menu first.</p>
                    ) : (
                      filteredMenuCategories.map((cat) => (
                        <label key={cat.id} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={form.applicableTo?.includes(cat.id)}
                            onCheckedChange={(c) => toggleApplicable(cat.id, Boolean(c))}
                          />
                          <span>{cat.name}</span>
                        </label>
                      ))
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Can't find it? Type section name and Add"
                      value={manualCategoryName}
                      onChange={(e) => setManualCategoryName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCategoryByName())}
                    />
                    <Button type="button" variant="outline" onClick={addCategoryByName}>
                      Add
                    </Button>
                  </div>
                </section>
              ) : null}

              {needsApplicability && (form.type === "ITEM" || form.type === "BOGO") ? (
                <section className="space-y-3">
                  <SectionHeading
                    title="5. Which dishes?"
                    hint="Discount applies when these items are in the cart."
                  />
                  <Input
                    placeholder="Search dishes..."
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                  />
                  <div className="max-h-44 overflow-y-auto rounded-xl border p-3 space-y-2">
                    {filteredMenuItems.length === 0 ? (
                      <p className="text-xs text-slate-500">No dishes found. Add items in Menu first.</p>
                    ) : (
                      filteredMenuItems.map((item) => (
                        <label key={item.id} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={form.applicableTo?.includes(item.id)}
                            onCheckedChange={(c) => toggleApplicable(item.id, Boolean(c))}
                          />
                          <span>
                            {item.name}{" "}
                            <span className="text-slate-400">({item.categoryName})</span>
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Can't find it? Type dish name and Add"
                      value={manualItemName}
                      onChange={(e) => setManualItemName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addItemByName())}
                    />
                    <Button type="button" variant="outline" onClick={addItemByName}>
                      Add
                    </Button>
                  </div>
                </section>
              ) : null}

              <section className="space-y-3">
                <SectionHeading title="6. When is it valid?" hint="Set start and end date for this offer." />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Starts</Label>
                    <Input
                      type="datetime-local"
                      value={toDateTimeLocalValue(form.startDate)}
                      onChange={(e) =>
                        setForm({ ...form, startDate: fromDateTimeLocalValue(e.target.value) })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Ends</Label>
                    <Input
                      type="datetime-local"
                      value={toDateTimeLocalValue(form.endDate)}
                      onChange={(e) =>
                        setForm({ ...form, endDate: fromDateTimeLocalValue(e.target.value) })
                      }
                    />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <SectionHeading
                  title="7. Usage limits (optional)"
                  hint="Leave blank for unlimited uses."
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Total times this code can be used</Label>
                    <Input
                      type="number"
                      min="0"
                      value={form.maxTotalUses ?? ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          maxTotalUses: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      placeholder="Unlimited"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Max uses per customer</Label>
                    <Input
                      type="number"
                      min="0"
                      value={form.maxUsesPerUser ?? ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          maxUsesPerUser: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      placeholder="Unlimited"
                    />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <SectionHeading title="8. Visibility" />
                <div className="flex flex-wrap gap-6">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={form.isActive}
                      onCheckedChange={(c) => setForm({ ...form, isActive: c })}
                    />
                    Live now
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={form.showOnPage}
                      onCheckedChange={(c) => setForm({ ...form, showOnPage: c })}
                    />
                    Show on restaurant page
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={form.allDay}
                      onCheckedChange={(c) => setForm({ ...form, allDay: c })}
                    />
                    All day (no time slots)
                  </label>
                </div>
              </section>
            </div>

        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={() => navigate("/restaurant-panel/offers")} disabled={saving}>
            Cancel
          </Button>
          <Button
            className="bg-[#E8471A] text-white hover:bg-[#d03d15]"
            disabled={saving}
            onClick={() => void saveOffer()}
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {isEdit ? "Save changes" : "Create offer"}
          </Button>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerOfferForm;
