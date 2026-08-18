import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useEffect, useState } from "react";
import { Loader2, ReceiptIndianRupee, Trash2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getApiErrorMessage } from "@/lib/apiErrors";
import api from "@/lib/axios";

type TaxCategory = {
  id: number;
  name: string;
  hsn_sac_code: string;
  applies_to: string;
  is_active: boolean;
  is_system: boolean;
  menu_item_count?: number;
  active_version?: {
    id: number;
    cgst_percent: string;
    sgst_percent: string;
    igst_percent: string;
    cess_percent: string;
    effective_from: string;
    rates_locked: boolean;
  } | null;
};

const exportTaxReportCsv = async () => {
  try {
    const res = await api.get("/api/admin/tax-report/?format=csv", {
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement("a");
    a.href = url;
    a.download = "tax_collected_report.csv";
    a.click();
    window.URL.revokeObjectURL(url);
  } catch {
    toast.error("Failed to export tax report");
  }
};

const AdminTax = () => {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [newName, setNewName] = useState("");
  const [newHsn, setNewHsn] = useState("");
  const [versionForm, setVersionForm] = useState({
    cgst_percent: "2.5",
    sgst_percent: "2.5",
    igst_percent: "5",
    cess_percent: "0",
    effective_from: "",
  });
  const [preview, setPreview] = useState<string | null>(null);
  const [platformGstin, setPlatformGstin] = useState("");
  const [platformState, setPlatformState] = useState("");
  const [platformDefaultTaxId, setPlatformDefaultTaxId] = useState<string>("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["admin-tax-categories"],
    queryFn: async () => {
      const res = await api.get("/api/admin/tax-categories/");
      return (res.data?.data ?? []) as TaxCategory[];
    },
  });

  const assignableCategoriesQuery = useQuery({
    queryKey: ["admin-tax-categories", "assignable-menu"],
    queryFn: async () => {
      const res = await api.get("/api/admin/tax-categories/", {
        params: { assignable: "menu" },
      });
      return (res.data?.data ?? []) as TaxCategory[];
    },
  });

  const platformGstinQuery = useQuery({
    queryKey: ["admin-platform-gstin"],
    queryFn: async () => {
      const res = await api.get("/api/admin/platform-gstin/");
      return (res.data?.data ?? {}) as {
        platform_gstin?: string;
        platform_state?: string;
        configured?: boolean;
        warning?: string | null;
      };
    },
  });

  const platformTaxDefaultQuery = useQuery({
    queryKey: ["admin-platform-tax-default"],
    queryFn: async () => {
      const res = await api.get("/api/admin/platform-tax-default/");
      return (res.data?.data ?? {}) as {
        default_tax_category_id?: number | null;
        default_tax_category_name?: string | null;
        active_version?: TaxCategory["active_version"];
      };
    },
  });

  const savePlatformGstin = useMutation({
    mutationFn: async () => {
      await api.patch("/api/admin/platform-gstin/", {
        platform_gstin: platformGstin,
        platform_state: platformState,
      });
    },
    onSuccess: () => {
      toast.success("Platform GSTIN saved");
      void qc.invalidateQueries({ queryKey: ["admin-platform-gstin"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const savePlatformTaxDefault = useMutation({
    mutationFn: async () => {
      if (!platformDefaultTaxId) throw new Error("Select a default tax category");
      await api.patch("/api/admin/platform-tax-default/", {
        default_tax_category_id: Number(platformDefaultTaxId),
      });
    },
    onSuccess: () => {
      toast.success("Platform default tax rate saved");
      void qc.invalidateQueries({ queryKey: ["admin-platform-tax-default"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  useEffect(() => {
    if (!platformGstinQuery.data) return;
    setPlatformGstin(platformGstinQuery.data.platform_gstin ?? "");
    setPlatformState(platformGstinQuery.data.platform_state ?? "");
  }, [platformGstinQuery.data]);

  useEffect(() => {
    if (!platformTaxDefaultQuery.data) return;
    const id = platformTaxDefaultQuery.data.default_tax_category_id;
    setPlatformDefaultTaxId(id ? String(id) : "");
  }, [platformTaxDefaultQuery.data]);

  const createCategory = useMutation({
    mutationFn: async () => {
      await api.post("/api/admin/tax-categories/", {
        name: newName,
        hsn_sac_code: newHsn,
        applies_to: "food",
        is_active: true,
      });
    },
    onSuccess: () => {
      toast.success("Tax category created");
      setNewName("");
      setNewHsn("");
      void qc.invalidateQueries({ queryKey: ["admin-tax-categories"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const createVersion = useMutation({
    mutationFn: async () => {
      if (!selectedId) throw new Error("Select a category");
      // datetime-local is wall-clock in the admin's timezone; send as aware ISO UTC.
      const effectiveFromIso = versionForm.effective_from
        ? new Date(versionForm.effective_from).toISOString()
        : new Date().toISOString();
      const res = await api.post(`/api/admin/tax-categories/${selectedId}/versions/`, {
        ...versionForm,
        effective_from: effectiveFromIso,
      });
      return res.data?.data;
    },
    onSuccess: (data) => {
      toast.success("Rate version created");
      setPreview(data?.preview?.message ?? null);
      void qc.invalidateQueries({ queryKey: ["admin-tax-categories"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const categories = categoriesQuery.data ?? [];
  const assignableCategories = assignableCategoriesQuery.data ?? [];
  const selected = categories.find((c) => c.id === selectedId) ?? null;

  const handleDeleteCategory = async (cat: TaxCategory) => {
    const ok = await confirmAction({
      title: `Delete '${cat.name}'?`,
      description: "This cannot be undone.",
      confirmLabel: "Delete",
    });
    if (!ok) return;

    setDeletingId(cat.id);
    try {
      await api.delete(`/api/admin/tax-categories/${cat.id}/`);
      toast.success(`Deleted "${cat.name}"`);
      if (selectedId === cat.id) {
        setSelectedId(null);
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin-tax-categories"] }),
        qc.invalidateQueries({ queryKey: ["admin-tax-categories", "assignable-menu"] }),
        qc.invalidateQueries({ queryKey: ["admin-platform-tax-default"] }),
      ]);
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) {
        const blockers = getApiErrorMessage(error, "This category is referenced elsewhere.");
        toast.error(`Can't delete: ${blockers}`, { duration: 8000 });
        return;
      }
      toast.error(getApiErrorMessage(error, "Failed to delete tax category"));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#f05a28]">
              <ReceiptIndianRupee className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">GST Tax Categories</h1>
              <p className="text-sm text-slate-500">
                Platform-managed rates. Restaurant owners cannot edit these. Past invoices keep
                snapshotted rates.
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => void exportTaxReportCsv()}>
            Export tax report CSV
          </Button>
        </div>

        <section className="rounded-2xl border bg-white p-4 shadow-sm">
          <h2 className="mb-1 text-sm font-semibold text-slate-800">
            ReserveBites platform GSTIN
          </h2>
          {platformGstinQuery.data && platformGstinQuery.data.configured === false ? (
            <div
              role="alert"
              className="mb-3 rounded-xl border-2 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-950"
            >
              <p className="font-semibold">Platform GSTIN / state not configured</p>
              <p className="mt-1 text-xs">
                {platformGstinQuery.data.warning ||
                  "Platform-fee tax will silently use CGST+SGST until both fields are set."}
              </p>
            </div>
          ) : null}
          <p className="mb-3 text-xs text-slate-500">
            Platform / convenience fee tax is invoiced under this GSTIN — never the restaurant&apos;s.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1 space-y-1">
              <Label>Platform GSTIN</Label>
              <Input
                value={platformGstin}
                onChange={(e) => setPlatformGstin(e.target.value)}
                placeholder="e.g. 29AAAAA0000A1Z5"
              />
            </div>
            <div className="min-w-[160px] space-y-1">
              <Label>Platform state</Label>
              <Input
                value={platformState}
                onChange={(e) => setPlatformState(e.target.value)}
                placeholder="e.g. Karnataka"
              />
            </div>
            <Button
              type="button"
              onClick={() => savePlatformGstin.mutate()}
              disabled={savePlatformGstin.isPending}
            >
              Save
            </Button>
          </div>
        </section>

        <section className="rounded-2xl border bg-white p-4 shadow-sm">
          <h2 className="mb-1 text-sm font-semibold text-slate-800">
            Platform default GST rate
          </h2>
          <p className="mb-3 text-xs text-slate-500">
            Applied to menu items when neither item nor food-category overrides are set.
            Changes affect new orders only — past invoices keep snapshotted rates.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1 space-y-1">
              <Label>Default tax category</Label>
              <Select
                value={platformDefaultTaxId}
                onValueChange={setPlatformDefaultTaxId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select default rate" />
                </SelectTrigger>
                <SelectContent>
                  {assignableCategories
                    .filter((cat) => cat.is_active)
                    .map((cat) => (
                      <SelectItem key={cat.id} value={String(cat.id)}>
                        {cat.name}
                        {cat.active_version
                          ? ` (CGST ${cat.active_version.cgst_percent}% + SGST ${cat.active_version.sgst_percent}%)`
                          : ""}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              onClick={() => savePlatformTaxDefault.mutate()}
              disabled={savePlatformTaxDefault.isPending || !platformDefaultTaxId}
            >
              Save default
            </Button>
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-slate-800">Categories</h2>
            {categoriesQuery.isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
            ) : (
              <TooltipProvider delayDuration={200}>
                <ul className="max-h-80 space-y-2 overflow-y-auto">
                  {categories.map((cat) => (
                    <li
                      key={cat.id}
                      className={`rounded-xl border ${
                        selectedId === cat.id
                          ? "border-orange-300 bg-orange-50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-start gap-2 px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(cat.id)}
                          className="min-w-0 flex-1 text-left text-sm"
                        >
                          <span className="font-semibold text-slate-900">{cat.name}</span>
                          <p className="mt-0.5 text-xs text-slate-500">
                            HSN/SAC {cat.hsn_sac_code || "—"} · {cat.applies_to}
                            {cat.active_version
                              ? ` · CGST ${cat.active_version.cgst_percent}% / SGST ${cat.active_version.sgst_percent}%`
                              : " · no active rate"}
                          </p>
                        </button>
                        <div className="flex shrink-0 items-center gap-1 pt-0.5">
                          <Switch checked={cat.is_active} disabled />
                          {cat.is_system ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="inline-flex">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-slate-300"
                                    disabled
                                    aria-label="System categories can't be deleted"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>System categories can&apos;t be deleted.</TooltipContent>
                            </Tooltip>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-500 hover:text-red-600"
                              disabled={deletingId === cat.id}
                              aria-label={`Delete ${cat.name}`}
                              onClick={() => void handleDeleteCategory(cat)}
                            >
                              {deletingId === cat.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </Button>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </TooltipProvider>
            )}

            <div className="mt-4 space-y-2 border-t pt-3">
              <Label>New category</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name"
              />
              <Input
                value={newHsn}
                onChange={(e) => setNewHsn(e.target.value)}
                placeholder="HSN/SAC"
              />
              <Button
                className="bg-[#f05a28] hover:bg-[#d94f21]"
                disabled={!newName || createCategory.isPending}
                onClick={() => createCategory.mutate()}
              >
                Create category
              </Button>
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-slate-800">New rate version</h2>
            {!selected ? (
              <p className="text-sm text-slate-500">Select a category to schedule a rate change.</p>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-slate-700">
                  Editing <span className="font-semibold">{selected.name}</span>. Locked versions
                  cannot be edited — create a new version instead.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["cgst_percent", "CGST %"],
                      ["sgst_percent", "SGST %"],
                      ["igst_percent", "IGST %"],
                      ["cess_percent", "Cess %"],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <Label>{label}</Label>
                      <Input
                        value={versionForm[key]}
                        onChange={(e) =>
                          setVersionForm((f) => ({ ...f, [key]: e.target.value }))
                        }
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <Label>Effective from (your local time)</Label>
                  <Input
                    type="datetime-local"
                    value={versionForm.effective_from}
                    onChange={(e) =>
                      setVersionForm((f) => ({
                        ...f,
                        // Keep local wall-clock string for the picker; convert to ISO on submit.
                        effective_from: e.target.value,
                      }))
                    }
                  />
                </div>
                <Button
                  className="bg-[#f05a28] hover:bg-[#d94f21]"
                  disabled={createVersion.isPending}
                  onClick={() => createVersion.mutate()}
                >
                  Schedule new rate
                </Button>
                {preview ? (
                  <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                    {preview}
                  </p>
                ) : null}
              </div>
            )}
          </section>
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminTax;
