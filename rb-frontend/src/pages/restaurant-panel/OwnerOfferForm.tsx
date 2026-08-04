import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Info, Loader2 } from "lucide-react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { toast } from "sonner";
import axios from "axios";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import OfferBogoRulesSection from "@/components/offers/OfferBogoRulesSection";
import OfferScheduleSection from "@/components/offers/OfferScheduleSection";
import { Button } from "@/components/ui/button";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useOwnerPanelContext } from "@/context/OwnerPanelContext";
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
  fetchUniqueOfferCode,
  generateOfferCode,
  isDuplicateOfferCodeError,
  offerApi,
} from "@/services/offerService";
import { buildOfferPreviewSummary } from "@/lib/offerPreview";
import { buildScheduleFromForm, parseScheduleToForm, type OfferScheduleMode } from "@/lib/offerSchedule";
import { getApiErrorMessage, getApiFieldError } from "@/lib/apiErrors";
import type {
  DiscountType,
  Offer,
  OfferBogoRules,
  OfferMenuItem,
  OfferServiceType,
  OfferType,
  OfferWritePayload,
} from "@/types/offer";
import { OFFER_SERVICE_OPTIONS, OFFER_TYPE_OPTIONS } from "@/types/offer";
import { cn } from "@/lib/utils";

const defaultEnd = () => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString();
};

const emptyForm = (restaurantId: number, code: string): OfferWritePayload => ({
  restaurantId,
  title: "",
  code: code.trim().toUpperCase(),
  description: "",
  type: "FLAT",
  discountType: "PERCENTAGE",
  discountValue: 10,
  discountFundedBy: "restaurant",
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
  branchIds: [],
});


function FormBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border-b border-slate-100 pb-6 last:border-b-0 last:pb-0">
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      {children}
    </section>
  );
}

const fieldRow2 = "grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-x-6";
const fieldRow3 = "grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-x-6";

function FieldGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[4.5rem] flex-col gap-2">
      <Label>{label}</Label>
      <div className="flex flex-1 flex-col justify-start">{children}</div>
    </div>
  );
}

const servicePillClass = (active: boolean) =>
  cn(
    "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
    active
      ? "border-[#E8471A] bg-[#E8471A] text-white"
      : "border-slate-200 text-slate-600 hover:border-orange-200",
  );

const togglePillClass = (active: boolean) =>
  cn(
    "rounded-xl border px-4 py-2 text-sm font-semibold transition",
    active
      ? "border-[#E8471A] bg-orange-50 text-[#E8471A]"
      : "border-slate-200 text-slate-600 hover:border-orange-200",
  );

const OwnerOfferForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams<{ id: string }>();
  const editingId = id ? Number(id) : null;
  const isEdit = Boolean(editingId && Number.isFinite(editingId));
  const { restaurantId } = useBranchContext();
  const ownerPanel = useOwnerPanelContext(true);
  const restaurantBranches = ownerPanel?.activeRestaurant?.branches ?? [];

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Offer | null>(null);
  const [form, setForm] = useState<OfferWritePayload | null>(null);
  const [menuItems, setMenuItems] = useState<OfferMenuItem[]>([]);
  const [allServices, setAllServices] = useState(true);
  const [allBranches, setAllBranches] = useState(true);
  const [itemSearch, setItemSearch] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [manualItemName, setManualItemName] = useState("");
  const [manualCategoryName, setManualCategoryName] = useState("");
  const [scheduleForm, setScheduleForm] = useState({
    mode: "date_range" as OfferScheduleMode,
    startDate: new Date().toISOString(),
    endDate: defaultEnd(),
    specificDates: [] as string[],
    daysOfWeek: [] as string[],
    restrictTime: false,
    timeStart: "18:00",
    timeEnd: "21:00",
  });
  const [bogoRules, setBogoRules] = useState<OfferBogoRules>({
    buy_item_ids: [],
    get_item_ids: [],
    buy_quantity: 2,
    get_quantity: 1,
    get_discount_percent: 100,
  });
  const [codeError, setCodeError] = useState<string | null>(null);
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [codeSource, setCodeSource] = useState<"auto" | "manual">("auto");
  const lastAutoCodeRef = useRef("");

  const regenerateOfferCode = useCallback(async (options?: { force?: boolean }) => {
    if (!restaurantId) return null;
    setRegeneratingCode(true);
    setCodeError(null);
    try {
      let code: string;
      try {
        code = await fetchUniqueOfferCode();
      } catch {
        code = generateOfferCode();
        toast.error("Could not reach the server — using a local code. Tap Auto to try again.");
      }
      lastAutoCodeRef.current = code;
      setCodeSource("auto");
      setForm((prev) => {
        if (!prev) return emptyForm(restaurantId, code);
        if (!options?.force && codeSource === "manual") return prev;
        return { ...prev, code };
      });
      return code;
    } finally {
      setRegeneratingCode(false);
    }
  }, [restaurantId, codeSource]);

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
  }, [restaurantId, loadFormOptions]);

  useEffect(() => {
    if (!restaurantId || isEdit) return;

    let cancelled = false;
    setLoading(true);
    setForm(null);
    setCodeError(null);
    setCodeSource("auto");
    lastAutoCodeRef.current = "";
    setAllServices(true);
    setAllBranches(true);

    void (async () => {
      try {
        let code: string;
        try {
          code = await fetchUniqueOfferCode();
        } catch {
          if (cancelled) return;
          code = generateOfferCode();
          toast.error("Could not generate a code from the server. Tap Auto to try again.");
        }
        if (cancelled) return;
        lastAutoCodeRef.current = code;
        setForm(emptyForm(restaurantId, code));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [restaurantId, isEdit, editingId, location.key]);

  useEffect(() => {
    if (!restaurantId || !isEdit) return;
    setLoading(true);
    setCodeError(null);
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
        const branches = offer.branchIds ?? [];
        setEditing(offer);
        setCodeSource("manual");
        lastAutoCodeRef.current = offer.code;
        setAllServices(services.length === 0);
        setAllBranches(branches.length === 0);
        setForm({
          restaurantId: offer.restaurantId,
          title: offer.title,
          code: offer.code,
          description: offer.description,
          type: offer.type,
          discountType: offer.discountType,
          discountValue: Number(offer.discountValue),
          discountFundedBy: offer.discountFundedBy ?? "restaurant",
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
          branchIds: branches,
          schedule: offer.schedule,
          rules: offer.rules,
        });
        setScheduleForm(
          parseScheduleToForm(offer.schedule, {
            startDate: offer.startDate,
            endDate: offer.endDate,
            allDay: offer.allDay,
          }),
        );
        if (offer.rules) {
          setBogoRules({
            buy_item_ids: offer.rules.buy_item_ids ?? offer.applicableTo ?? [],
            get_item_ids: offer.rules.get_item_ids ?? [],
            buy_quantity: offer.rules.buy_quantity ?? offer.buyQuantity ?? 2,
            get_quantity: offer.rules.get_quantity ?? offer.getQuantity ?? 1,
            get_discount_percent: offer.rules.get_discount_percent ?? 100,
          });
        }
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

  const handleAllBranchesChange = (checked: boolean) => {
    setAllBranches(checked);
    if (checked && form) setForm({ ...form, branchIds: [] });
  };

  const toggleBranchId = (branchId: number, checked: boolean) => {
    if (!form) return;
    setForm((prev) => {
      if (!prev) return prev;
      const current = prev.branchIds ?? [];
      const next = checked ? [...current, branchId] : current.filter((x) => x !== branchId);
      return { ...prev, branchIds: next };
    });
    if (checked) setAllBranches(false);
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
    if (!allBranches && !(form.branchIds?.length ?? 0)) {
      toast.error("Select at least one branch, or choose “All branches”");
      return;
    }
    if (form.type === "BOGO") {
      if (!bogoRules.buy_quantity || !bogoRules.get_quantity) {
        toast.error("Enter buy and free quantities for Buy X Get Y offers");
        return;
      }
      if (!(bogoRules.buy_item_ids?.length ?? 0)) {
        toast.error("Select at least one buy item for BOGO");
        return;
      }
      if (!(bogoRules.get_item_ids?.length ?? 0)) {
        toast.error("Select at least one get item for BOGO");
        return;
      }
    }
    if (form.type === "CATEGORY" && !(form.applicableTo?.length ?? 0)) {
      toast.error("Select or add at least one menu section");
      return;
    }
    if (form.type === "ITEM" && !(form.applicableTo?.length ?? 0)) {
      toast.error("Select or add at least one dish");
      return;
    }
    if (form.type === "COMBO" && !(form.applicableTo?.length ?? 0)) {
      toast.error("Select at least one combo item");
      return;
    }

    setSaving(true);
    setCodeError(null);
    try {
      const schedule = buildScheduleFromForm(scheduleForm);
      const rules =
        form.type === "BOGO"
          ? {
              ...bogoRules,
              buy_quantity: bogoRules.buy_quantity ?? form.buyQuantity ?? 2,
              get_quantity: bogoRules.get_quantity ?? form.getQuantity ?? 1,
            }
          : form.rules ?? {};
      const payload: OfferWritePayload = {
        ...form,
        restaurantId,
        serviceTypes: allServices ? [] : form.serviceTypes ?? [],
        branchIds: allBranches ? [] : form.branchIds ?? [],
        schedule,
        rules,
        startDate: scheduleForm.startDate,
        endDate: scheduleForm.endDate,
        allDay: !scheduleForm.restrictTime,
        buyQuantity: form.type === "BOGO" ? rules.buy_quantity ?? null : form.buyQuantity,
        getQuantity: form.type === "BOGO" ? rules.get_quantity ?? null : form.getQuantity,
        applicableTo:
          form.type === "BOGO"
            ? rules.buy_item_ids ?? form.applicableTo
            : form.applicableTo,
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
      if (isDuplicateOfferCodeError(err)) {
        const fieldMsg = axios.isAxiosError(err)
          ? getApiFieldError(err.response?.data, "code")
          : null;
        setCodeError(
          fieldMsg ??
            "This promo code is already in use. Generate a new unique code or enter a different one.",
        );
      } else {
        toast.error(getApiErrorMessage(err, "Failed to save offer"));
      }
    } finally {
      setSaving(false);
    }
  };

  const needsDiscountFields = form && form.type !== "FREE_DELIVERY";
  const needsApplicability =
    form && (form.type === "CATEGORY" || form.type === "ITEM" || form.type === "BOGO" || form.type === "COMBO");
  const needsBogo = form && form.type === "BOGO";
  const comboMenuItems = useMemo(
    () => menuItems.filter((item) => item.itemType === "combo"),
    [menuItems],
  );
  const previewSummary =
    form &&
    buildOfferPreviewSummary({
      type: form.type,
      discountType: form.discountType,
      discountValue: form.discountValue,
      buyQuantity: form.buyQuantity,
      getQuantity: form.getQuantity,
      rules: form.type === "BOGO" ? bogoRules : form.rules,
      applicableTo: form.applicableTo,
      menuItems,
      schedule: buildScheduleFromForm(scheduleForm),
      startDate: scheduleForm.startDate,
      endDate: scheduleForm.endDate,
      allDay: !scheduleForm.restrictTime,
      code: form.code,
    });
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

  const previewDiscountLabel = useMemo(() => {
    if (!form) return "10% off";
    if (form.type === "FREE_DELIVERY") return "Free delivery";
    if (form.discountType === "PERCENTAGE") return `${form.discountValue}% off`;
    return `₹${form.discountValue} off`;
  }, [form]);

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
      <div className="mx-auto w-full max-w-screen-2xl grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-10">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" size="icon" onClick={() => navigate("/restaurant-panel/offers")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">{isEdit ? "Edit Offer" : "Create Offer"}</h1>
              <p className="text-sm text-slate-500">Promo codes customers apply at cart and checkout</p>
            </div>
          </div>

          <div className="space-y-6 rounded-2xl border bg-white p-6 shadow-sm lg:p-8">
            <FormBlock title="Basic details">
              <div className={fieldRow2}>
                <FieldGroup label="Offer name">
                  <Input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Weekend Special"
                  />
                </FieldGroup>
                <FieldGroup label="Promo code">
                  <div className="flex gap-2">
                    <Input
                      value={form.code}
                      onChange={(e) => {
                        const next = e.target.value.toUpperCase();
                        setCodeError(null);
                        setForm({ ...form, code: next });
                        if (codeSource === "auto" && next !== lastAutoCodeRef.current) {
                          setCodeSource("manual");
                        }
                      }}
                      placeholder="WEEKEND20"
                      className={cn(
                        "font-mono uppercase",
                        codeError && "border-destructive focus-visible:ring-destructive",
                      )}
                      aria-invalid={Boolean(codeError)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0 rounded-xl"
                      disabled={regeneratingCode}
                      onClick={() => void regenerateOfferCode({ force: true })}
                    >
                      {regeneratingCode ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Auto"
                      )}
                    </Button>
                  </div>
                  {codeError ? (
                    <div className="mt-2 space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">
                      <p className="text-xs text-destructive">{codeError}</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 rounded-lg border-destructive/40 text-xs text-destructive hover:bg-destructive/10"
                        disabled={regeneratingCode}
                        onClick={() => void regenerateOfferCode({ force: true })}
                      >
                        {regeneratingCode ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        Generate a new code
                      </Button>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-500">
                      {codeSource === "auto" ? (
                        <>
                          Fresh unique code from server:{" "}
                          <span className="font-mono font-semibold text-[#E8471A]">
                            {form.code.trim() || "—"}
                          </span>
                        </>
                      ) : (
                        <>
                          Custom code:{" "}
                          <span className="font-mono font-semibold text-[#E8471A]">
                            {form.code.trim() || "—"}
                          </span>
                        </>
                      )}
                    </p>
                  )}
                </FieldGroup>
              </div>
              <div className="space-y-2">
                <Label>Short description (optional)</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="e.g. Valid on weekends only"
                  rows={2}
                  className="resize-none"
                />
              </div>
            </FormBlock>

            <FormBlock title="Applicable service">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={servicePillClass(allServices)}
                  onClick={() => handleAllServicesChange(true)}
                >
                  All services
                </button>
                {OFFER_SERVICE_OPTIONS.map((service) => (
                  <button
                    key={service.value}
                    type="button"
                    className={servicePillClass(
                      !allServices && Boolean(form.serviceTypes?.includes(service.value)),
                    )}
                    onClick={() => {
                      handleAllServicesChange(false);
                      toggleServiceType(service.value, !form.serviceTypes?.includes(service.value));
                    }}
                  >
                    {service.label}
                  </button>
                ))}
              </div>
            </FormBlock>

            {restaurantBranches.length > 1 ? (
              <FormBlock title="Applicable branches">
                <p className="text-xs text-slate-500">
                  Limit this offer to specific branches, or leave as all branches.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={servicePillClass(allBranches)}
                    onClick={() => handleAllBranchesChange(true)}
                  >
                    All branches
                  </button>
                  {restaurantBranches.map((branch) => (
                    <button
                      key={branch.id}
                      type="button"
                      className={servicePillClass(
                        !allBranches && Boolean(form.branchIds?.includes(branch.id)),
                      )}
                      onClick={() => {
                        handleAllBranchesChange(false);
                        toggleBranchId(branch.id, !form.branchIds?.includes(branch.id));
                      }}
                    >
                      {branch.name}
                    </button>
                  ))}
                </div>
              </FormBlock>
            ) : null}

            <FormBlock title="Discount rules">
              <div className={fieldRow2}>
                <FieldGroup label="Offer type">
                  <Select
                    value={form.type}
                    onValueChange={(v) => setForm({ ...form, type: v as OfferType, applicableTo: [] })}
                  >
                    <SelectTrigger className="rounded-xl">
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
                    <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-500">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {selectedTypeHint}
                    </p>
                  ) : null}
                </FieldGroup>

                {needsDiscountFields ? (
                  <FieldGroup label="Discount type">
                    <div className="flex flex-wrap gap-2">
                      {(["PERCENTAGE", "FLAT"] as DiscountType[]).map((type) => (
                        <button
                          key={type}
                          type="button"
                          className={togglePillClass(form.discountType === type)}
                          onClick={() => setForm({ ...form, discountType: type })}
                        >
                          {type === "PERCENTAGE" ? "Percentage" : "Flat ₹"}
                        </button>
                      ))}
                    </div>
                  </FieldGroup>
                ) : (
                  <div className="hidden md:block" aria-hidden />
                )}
              </div>

              {needsDiscountFields ? (
                <div className={fieldRow3}>
                  <FieldGroup label={form.discountType === "PERCENTAGE" ? "Discount %" : "Discount ₹"}>
                    <Input
                      type="number"
                      min="0"
                      value={form.discountValue}
                      onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                    />
                  </FieldGroup>
                  <FieldGroup label="Minimum order (₹)">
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
                  </FieldGroup>
                  <FieldGroup label="Maximum savings cap (₹)">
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
                  </FieldGroup>
                </div>
              ) : form.type === "FREE_DELIVERY" ? (
                <FieldGroup label="Minimum order for free delivery (₹)">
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
                </FieldGroup>
              ) : null}

              {needsDiscountFields ? (
                <FieldGroup label="Discount funded by">
                  <Select
                    value={form.discountFundedBy ?? "restaurant"}
                    onValueChange={(v) =>
                      setForm({ ...form, discountFundedBy: v as "restaurant" | "platform" })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="restaurant">Restaurant (reduces GST taxable value)</SelectItem>
                      <SelectItem value="platform">Platform (does not reduce restaurant GST base)</SelectItem>
                    </SelectContent>
                  </Select>
                </FieldGroup>
              ) : null}

            </FormBlock>

            {needsBogo || form.type === "COMBO" || (needsApplicability && (form.type === "CATEGORY" || form.type === "ITEM")) ? (
              <FormBlock title="What this offer applies to">
                {needsBogo ? (
                  <OfferBogoRulesSection menuItems={menuItems} rules={bogoRules} onChange={setBogoRules} />
                ) : null}

                {form.type === "COMBO" ? (
                  <div className="space-y-2">
                    <Label>Combo items</Label>
                    <p className="text-xs text-slate-500">Only combo-type menu items qualify.</p>
                    <div className="max-h-44 space-y-2 overflow-y-auto rounded-xl border border-slate-100 p-3">
                      {comboMenuItems.length === 0 ? (
                        <p className="text-xs text-slate-500">No combo items found. Create combos in Menu first.</p>
                      ) : (
                        comboMenuItems.map((item) => (
                          <label key={item.id} className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={form.applicableTo?.includes(item.id)}
                              onCheckedChange={(c) => toggleApplicable(item.id, Boolean(c))}
                            />
                            <span>{item.name}</span>
                          </label>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}

                {needsApplicability && form.type === "CATEGORY" ? (
                  <div className="space-y-2">
                    <Label>Menu sections</Label>
                    <Input
                      placeholder="Search menu sections..."
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                    />
                    <div className="max-h-36 space-y-2 overflow-y-auto rounded-xl border border-slate-100 p-3">
                      {filteredMenuCategories.length === 0 ? (
                        <p className="text-xs text-slate-500">No menu sections found.</p>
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
                        placeholder="Type section name and Add"
                        value={manualCategoryName}
                        onChange={(e) => setManualCategoryName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCategoryByName())}
                      />
                      <Button type="button" variant="outline" className="rounded-xl" onClick={addCategoryByName}>
                        Add
                      </Button>
                    </div>
                  </div>
                ) : null}

                {needsApplicability && form.type === "ITEM" ? (
                  <div className="space-y-2">
                    <Label>Dishes</Label>
                    <Input
                      placeholder="Search dishes..."
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                    />
                    <div className="max-h-44 space-y-2 overflow-y-auto rounded-xl border border-slate-100 p-3">
                      {filteredMenuItems.length === 0 ? (
                        <p className="text-xs text-slate-500">No dishes found.</p>
                      ) : (
                        filteredMenuItems.map((item) => (
                          <label key={item.id} className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={form.applicableTo?.includes(item.id)}
                              onCheckedChange={(c) => toggleApplicable(item.id, Boolean(c))}
                            />
                            <span>
                              {item.name} <span className="text-slate-400">({item.categoryName})</span>
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Type dish name and Add"
                        value={manualItemName}
                        onChange={(e) => setManualItemName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addItemByName())}
                      />
                      <Button type="button" variant="outline" className="rounded-xl" onClick={addItemByName}>
                        Add
                      </Button>
                    </div>
                  </div>
                ) : null}
              </FormBlock>
            ) : null}

            <FormBlock title="Schedule">
              <p className="-mt-2 text-xs text-slate-500">Time windows and weekdays apply at checkout.</p>
              <OfferScheduleSection
                {...scheduleForm}
                onChange={(patch) => setScheduleForm((prev) => ({ ...prev, ...patch }))}
              />
            </FormBlock>

            <FormBlock title="Usage & visibility">
              <div className={fieldRow2}>
                <FieldGroup label="Total uses (optional)">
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
                </FieldGroup>
                <FieldGroup label="Max per customer (optional)">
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
                </FieldGroup>
              </div>
              <div className={fieldRow2}>
                <label className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3 text-sm">
                  <span className="font-medium text-slate-700">Live now</span>
                  <Switch checked={form.isActive} onCheckedChange={(c) => setForm({ ...form, isActive: c })} />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3 text-sm">
                  <span className="font-medium text-slate-700">Show on restaurant page</span>
                  <Switch checked={form.showOnPage} onCheckedChange={(c) => setForm({ ...form, showOnPage: c })} />
                </label>
              </div>
            </FormBlock>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-6">
              <Button
                type="button"
                variant="outline"
                className="rounded-xl"
                onClick={() => navigate("/restaurant-panel/offers")}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                className="rounded-xl bg-[#E8471A] text-white hover:bg-[#d03d15]"
                disabled={saving}
                onClick={() => void saveOffer()}
              >
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {isEdit ? "Save changes" : "Create offer"}
              </Button>
            </div>
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border bg-white p-5 xl:p-6 2xl:p-8 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              How customers see this offer
            </p>
            <div className="mt-4 overflow-hidden rounded-xl border border-[#f8ddd3] bg-[#fff7f4] p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900">
                  {form.title.trim() || "Your offer title"}
                </p>
                <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  {previewDiscountLabel}
                </span>
              </div>
              {form.description.trim() ? (
                <p className="mt-1 text-[11px] text-gray-500 line-clamp-2">{form.description}</p>
              ) : null}
              <div className="mt-3 flex items-center justify-between rounded-lg border border-[#f8ddd3] bg-white px-2.5 py-2">
                <span className="font-mono text-xs font-bold tracking-wide text-[#E8471A]">
                  {form.code.trim() || "PROMO"}
                </span>
                <span className="text-[10px] text-gray-400">Tap to apply at checkout</span>
              </div>
              {previewSummary ? (
                <p className="mt-2 text-[11px] leading-relaxed text-gray-500">{previewSummary}</p>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerOfferForm;
