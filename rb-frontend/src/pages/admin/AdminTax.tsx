import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Loader2, ReceiptIndianRupee } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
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
import { Switch } from "@/components/ui/switch";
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

type FoodMapping = {
  id: number;
  name: string;
  default_tax_category_id: number | null;
  default_tax_category_name: string | null;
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

  const categoriesQuery = useQuery({
    queryKey: ["admin-tax-categories"],
    queryFn: async () => {
      const res = await api.get("/api/admin/tax-categories/");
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

  useEffect(() => {
    if (!platformGstinQuery.data) return;
    setPlatformGstin(platformGstinQuery.data.platform_gstin ?? "");
    setPlatformState(platformGstinQuery.data.platform_state ?? "");
  }, [platformGstinQuery.data]);

  const mappingsQuery = useQuery({
    queryKey: ["admin-food-tax-mappings"],
    queryFn: async () => {
      const res = await api.get("/api/admin/food-category-tax-mappings/");
      return (res.data?.data ?? []) as FoodMapping[];
    },
  });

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

  const updateMapping = useMutation({
    mutationFn: async ({ id, taxId }: { id: number; taxId: number }) => {
      await api.patch(`/api/admin/food-category-tax-mappings/${id}/`, {
        default_tax_category_id: taxId,
        propagate_to_menu_items: true,
      });
    },
    onSuccess: () => {
      toast.success("Mapping updated");
      void qc.invalidateQueries({ queryKey: ["admin-food-tax-mappings"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const categories = categoriesQuery.data ?? [];
  const selected = categories.find((c) => c.id === selectedId) ?? null;

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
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

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-slate-800">Categories</h2>
            {categoriesQuery.isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto">
                {categories.map((cat) => (
                  <li key={cat.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(cat.id)}
                      className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                        selectedId === cat.id
                          ? "border-orange-300 bg-orange-50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{cat.name}</span>
                        <Switch checked={cat.is_active} disabled />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        HSN/SAC {cat.hsn_sac_code || "—"} · {cat.applies_to}
                        {cat.active_version
                          ? ` · CGST ${cat.active_version.cgst_percent}% / SGST ${cat.active_version.sgst_percent}%`
                          : " · no active rate"}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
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

        <section className="rounded-2xl border bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-800">
              Platform food category → default tax
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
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
              }}
            >
              Export tax report CSV
            </Button>
          </div>
          <div className="space-y-2">
            {(mappingsQuery.data ?? []).map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2"
              >
                <span className="text-sm font-medium text-slate-800">{row.name}</span>
                <Select
                  value={row.default_tax_category_id ? String(row.default_tax_category_id) : undefined}
                  onValueChange={(v) =>
                    updateMapping.mutate({ id: row.id, taxId: Number(v) })
                  }
                >
                  <SelectTrigger className="w-[240px]">
                    <SelectValue placeholder="Select tax category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminTax;
