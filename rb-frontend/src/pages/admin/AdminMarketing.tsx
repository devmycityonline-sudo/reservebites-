import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import UploadDropzone from "@/components/panel/UploadDropzone";
import { resolveMediaUrl } from "@/lib/mediaUrl";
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
import { adminPlatformApi, type PlatformOffer } from "@/services/adminPlatformService";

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

const AdminMarketing = () => {
  const queryClient = useQueryClient();
  const [offerForm, setOfferForm] = useState<Partial<PlatformOffer>>({
    applicable_to: "all",
    is_active: true,
  });
  const [experimentName, setExperimentName] = useState("");
  const [experimentStartAt, setExperimentStartAt] = useState("");
  const [experimentEndAt, setExperimentEndAt] = useState("");
  const [variantA, setVariantA] = useState({ title: "", link: "", weight: "50", image: null as File | null });
  const [variantB, setVariantB] = useState({ title: "", link: "", weight: "50", image: null as File | null });

  const bannersQuery = useQuery({
    queryKey: ["admin-banners"],
    queryFn: async () => {
      const { data } = await adminPlatformApi.banners();
      return data.results;
    },
  });

  const offersQuery = useQuery({
    queryKey: ["admin-offers"],
    queryFn: async () => {
      const { data } = await adminPlatformApi.offers();
      return data.results;
    },
  });

  const experimentsQuery = useQuery({
    queryKey: ["admin-marketing-experiments"],
    queryFn: async () => {
      const { data } = await adminPlatformApi.experiments();
      return data.results;
    },
  });

  const createExperiment = useMutation({
    mutationFn: async () => {
      if (!experimentName.trim()) throw new Error("Name required");
      if (!variantA.image || !variantB.image) throw new Error("Both variant images are required");
      const formData = new FormData();
      formData.append("name", experimentName.trim());
      formData.append("variant_a_title", variantA.title.trim() || "Variant A");
      formData.append("variant_a_link_url", variantA.link.trim());
      formData.append("variant_a_traffic_weight", variantA.weight || "50");
      formData.append("variant_a_image", variantA.image);
      formData.append("variant_b_title", variantB.title.trim() || "Variant B");
      formData.append("variant_b_link_url", variantB.link.trim());
      formData.append("variant_b_traffic_weight", variantB.weight || "50");
      formData.append("variant_b_image", variantB.image);
      const startAt = fromLocalInputValue(experimentStartAt);
      const endAt = fromLocalInputValue(experimentEndAt);
      if (startAt) formData.append("start_at", startAt);
      if (endAt) formData.append("end_at", endAt);
      const shouldStartNow = !startAt || new Date(startAt) <= new Date();
      if (shouldStartNow) formData.append("start", "true");
      return adminPlatformApi.createExperiment(formData);
    },
    onSuccess: () => {
      toast.success("Experiment started");
      setExperimentName("");
      setExperimentStartAt("");
      setExperimentEndAt("");
      setVariantA({ title: "", link: "", weight: "50", image: null });
      setVariantB({ title: "", link: "", weight: "50", image: null });
      void queryClient.invalidateQueries({ queryKey: ["admin-marketing-experiments"] });
    },
    onError: (err: Error) => toast.error(err.message || "Failed to create experiment"),
  });

  const updateExperiment = useMutation({
    mutationFn: ({ id, action }: { id: number; action: "start" | "end" }) =>
      adminPlatformApi.updateExperiment(id, { action }),
    onSuccess: () => {
      toast.success("Experiment updated");
      void queryClient.invalidateQueries({ queryKey: ["admin-marketing-experiments"] });
    },
    onError: () => toast.error("Failed to update experiment"),
  });

  const createOffer = useMutation({
    mutationFn: () => adminPlatformApi.createOffer(offerForm),
    onSuccess: () => {
      toast.success("Offer created");
      setOfferForm({ applicable_to: "all", is_active: true });
      void queryClient.invalidateQueries({ queryKey: ["admin-offers"] });
    },
    onError: () => toast.error("Failed to create offer"),
  });

  const deleteBanner = useMutation({
    mutationFn: (id: number) => adminPlatformApi.deleteBanner(id),
    onSuccess: () => {
      toast.success("Banner deleted");
      void queryClient.invalidateQueries({ queryKey: ["admin-banners"] });
    },
    onError: () => toast.error("Failed to delete banner"),
  });

  const deleteOffer = useMutation({
    mutationFn: (id: number) => adminPlatformApi.deleteOffer(id),
    onSuccess: () => {
      toast.success("Offer deleted");
      void queryClient.invalidateQueries({ queryKey: ["admin-offers"] });
    },
    onError: () => toast.error("Failed to delete offer"),
  });

  const loading = bannersQuery.isLoading || offersQuery.isLoading || experimentsQuery.isLoading;

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Offers & Banners</h1>
          <Link to="/admin/marketing/add">
            <Button className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">
              Add Banner
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <>
            <section className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-1 text-lg font-bold">Banner A/B Experiments</h2>
              <p className="mb-4 text-sm text-gray-500">
                Running experiments replace the homepage hero banner. Standard banners still show when no experiment is active.
              </p>

              <div className="mb-6 grid gap-4 rounded-xl border border-dashed border-orange-200 bg-orange-50/40 p-4">
                <Input
                  placeholder="Experiment name"
                  value={experimentName}
                  onChange={(e) => setExperimentName(e.target.value)}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="experiment_start_at">Start at</Label>
                    <Input
                      id="experiment_start_at"
                      type="datetime-local"
                      value={experimentStartAt}
                      onChange={(e) => setExperimentStartAt(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="experiment_end_at">End at</Label>
                    <Input
                      id="experiment_end_at"
                      type="datetime-local"
                      value={experimentEndAt}
                      onChange={(e) => setExperimentEndAt(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2 rounded-xl border bg-white p-3">
                    <p className="text-sm font-semibold">Variant A</p>
                    <Input placeholder="Title" value={variantA.title} onChange={(e) => setVariantA((p) => ({ ...p, title: e.target.value }))} />
                    <Input placeholder="Link URL" value={variantA.link} onChange={(e) => setVariantA((p) => ({ ...p, link: e.target.value }))} />
                    <Input placeholder="Traffic weight" value={variantA.weight} onChange={(e) => setVariantA((p) => ({ ...p, weight: e.target.value.replace(/[^\d]/g, "") }))} />
                    <UploadDropzone label="Variant A image" value={variantA.image} onChange={(file) => setVariantA((p) => ({ ...p, image: file }))} />
                  </div>
                  <div className="space-y-2 rounded-xl border bg-white p-3">
                    <p className="text-sm font-semibold">Variant B</p>
                    <Input placeholder="Title" value={variantB.title} onChange={(e) => setVariantB((p) => ({ ...p, title: e.target.value }))} />
                    <Input placeholder="Link URL" value={variantB.link} onChange={(e) => setVariantB((p) => ({ ...p, link: e.target.value }))} />
                    <Input placeholder="Traffic weight" value={variantB.weight} onChange={(e) => setVariantB((p) => ({ ...p, weight: e.target.value.replace(/[^\d]/g, "") }))} />
                    <UploadDropzone label="Variant B image" value={variantB.image} onChange={(file) => setVariantB((p) => ({ ...p, image: file }))} />
                  </div>
                </div>
                <Button
                  className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
                  disabled={createExperiment.isPending}
                  onClick={() => createExperiment.mutate()}
                >
                  {createExperiment.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {experimentStartAt && new Date(experimentStartAt) > new Date()
                    ? "Save scheduled experiment"
                    : "Start experiment"}
                </Button>
              </div>

              <div className="space-y-3">
                {(experimentsQuery.data ?? []).map((experiment) => (
                  <div key={experiment.id} className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold">{experiment.name}</p>
                        <p className="text-xs uppercase tracking-wide text-gray-500">{experiment.status}</p>
                        {experiment.start_at || experiment.end_at ? (
                          <p className="text-xs text-gray-500">
                            {experiment.start_at
                              ? new Date(experiment.start_at).toLocaleString()
                              : "Immediate"}
                            {" → "}
                            {experiment.end_at
                              ? new Date(experiment.end_at).toLocaleString()
                              : "Open ended"}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex gap-2">
                        {experiment.status === "draft" ? (
                          <Button size="sm" variant="outline" onClick={() => updateExperiment.mutate({ id: experiment.id, action: "start" })}>
                            Start
                          </Button>
                        ) : null}
                        {experiment.status === "running" ? (
                          <Button size="sm" variant="outline" onClick={() => updateExperiment.mutate({ id: experiment.id, action: "end" })}>
                            End
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b text-left text-gray-500">
                            <th className="px-2 py-2">Variant</th>
                            <th className="px-2 py-2">Title</th>
                            <th className="px-2 py-2">Weight</th>
                            <th className="px-2 py-2">Impressions</th>
                            <th className="px-2 py-2">Clicks</th>
                            <th className="px-2 py-2">CTR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {experiment.variants.map((variant) => (
                            <tr key={variant.id} className="border-b">
                              <td className="px-2 py-2 font-medium">{variant.label}</td>
                              <td className="px-2 py-2">{variant.title}</td>
                              <td className="px-2 py-2">{variant.traffic_weight}</td>
                              <td className="px-2 py-2">{variant.impression_count}</td>
                              <td className="px-2 py-2">{variant.click_count}</td>
                              <td className="px-2 py-2">{variant.ctr_percent}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
                {(experimentsQuery.data ?? []).length === 0 ? (
                  <p className="text-sm text-gray-500">No experiments yet.</p>
                ) : null}
              </div>
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-bold">Create Platform Offer</h2>
              <div className="grid gap-3 md:grid-cols-3">
                <Input
                  placeholder="Offer title"
                  value={offerForm.title ?? ""}
                  onChange={(e) => setOfferForm((p) => ({ ...p, title: e.target.value }))}
                />
                <Input
                  placeholder="Description"
                  value={offerForm.description ?? ""}
                  onChange={(e) => setOfferForm((p) => ({ ...p, description: e.target.value }))}
                />
                <Input
                  placeholder="Discount %"
                  value={offerForm.discount_percent ?? ""}
                  onChange={(e) => setOfferForm((p) => ({ ...p, discount_percent: e.target.value }))}
                />
                <Input
                  placeholder="Min order amount"
                  value={offerForm.min_order ?? ""}
                  onChange={(e) => setOfferForm((p) => ({ ...p, min_order: e.target.value }))}
                />
                <Input
                  type="datetime-local"
                  value={offerForm.valid_until?.slice(0, 16) ?? ""}
                  onChange={(e) =>
                    setOfferForm((p) => ({
                      ...p,
                      valid_until: e.target.value ? new Date(e.target.value).toISOString() : null,
                    }))
                  }
                />
                <Select
                  value={offerForm.applicable_to ?? "all"}
                  onValueChange={(v) =>
                    setOfferForm((p) => ({
                      ...p,
                      applicable_to: v as PlatformOffer["applicable_to"],
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Applicable to" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="delivery">Delivery</SelectItem>
                    <SelectItem value="takeaway">Takeaway</SelectItem>
                    <SelectItem value="dine_in">Dine-in</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                className="mt-3 rounded-xl bg-orange-500 text-white hover:bg-orange-600"
                disabled={createOffer.isPending}
                onClick={() => createOffer.mutate()}
              >
                Save Offer
              </Button>
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-bold">Active Offers</h2>
              <div className="space-y-2">
                {(offersQuery.data ?? []).map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold">{row.title}</p>
                      <p className="text-gray-600">
                        {row.discount_percent}% off • min Rs {row.min_order} • {row.applicable_to}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        void (async () => {
                          const ok = await confirmAction({
                            title: `Delete offer "${row.title}"?`,
                            description: "This offer will be permanently removed.",
                            confirmLabel: "Delete",
                          });
                          if (ok) deleteOffer.mutate(row.id);
                        })();
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                ))}
                {(offersQuery.data ?? []).length === 0 && (
                  <p className="text-sm text-gray-500">No offers yet.</p>
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-bold">Homepage Banners</h2>
              <div className="space-y-2">
                {(bannersQuery.data ?? []).map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm"
                  >
                    {row.image_url ? (
                      <img src={resolveMediaUrl(row.image_url)} alt={row.title} className="h-12 w-20 rounded object-cover" />
                    ) : null}
                    <div className="flex-1">
                      <p className="font-semibold">{row.title}</p>
                      <p className="text-gray-600">
                        {row.link_url || "No link"} • {row.is_active ? "Active" : "Inactive"}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        void (async () => {
                          const ok = await confirmAction({
                            title: "Delete this banner?",
                            description: "This homepage banner will be permanently removed.",
                            confirmLabel: "Delete",
                          });
                          if (ok) deleteBanner.mutate(row.id);
                        })();
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                ))}
                {(bannersQuery.data ?? []).length === 0 && (
                  <p className="text-sm text-gray-500">No banners yet.</p>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </AdminPanelLayout>
  );
};

export default AdminMarketing;
