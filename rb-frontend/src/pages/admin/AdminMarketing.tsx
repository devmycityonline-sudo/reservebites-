import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminPlatformApi, type PlatformOffer } from "@/services/adminPlatformService";

const AdminMarketing = () => {
  const queryClient = useQueryClient();
  const [offerForm, setOfferForm] = useState<Partial<PlatformOffer>>({
    applicable_to: "all",
    is_active: true,
  });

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

  const loading = bannersQuery.isLoading || offersQuery.isLoading;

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
                      onClick={() => deleteOffer.mutate(row.id)}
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
                      <img src={row.image_url} alt={row.title} className="h-12 w-20 rounded object-cover" />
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
                      onClick={() => deleteBanner.mutate(row.id)}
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
