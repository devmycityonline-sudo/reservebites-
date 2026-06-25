import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  Crown,
  Loader2,
  MapPinned,
  Pencil,
  Plus,
  Star,
  Store,
  Trash2,
} from "lucide-react";
import { motion } from "framer-motion";
import { Link, useLocation, useParams } from "react-router-dom";
import { toast } from "sonner";

import CuisineChips from "@/components/restaurant-auth/CuisineChips";
import ServiceCard from "@/components/restaurant-auth/ServiceCard";
import OperatingHoursGrid from "@/components/restaurant-register/OperatingHoursGrid";
import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import UploadDropzone from "@/components/panel/UploadDropzone";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { INDIAN_STATES } from "@/constants/indianStates";
import { cn } from "@/lib/utils";
import {
  createBranch,
  deleteBranch,
  getBranches,
  getMyRestaurant,
  getMyRestaurants,
  getRestaurantStats,
  setPrimaryBranch,
  toggleBranchActive,
  updateBranch,
  updateRestaurant,
  uploadRestaurantImage,
} from "@/services/restaurantService";
import type { Branch, BranchWrite, Restaurant, RestaurantListItem, RestaurantStats } from "@/types/restaurant";
import { defaultOperatingHours, normalizeOperatingHours, toBackendOperatingHours, type OperatingHours } from "@/types/restaurantRegister";

const SERVICE_OPTIONS = [
  { value: "dine_in", label: "Dine In", description: "Guests dine at your place" },
  { value: "takeaway", label: "Takeaway", description: "Customers pick up their order" },
  { value: "drive_through", label: "Drive Thru", description: "Order from their car" },
  { value: "delivery", label: "Delivery", description: "We deliver to their doorstep" },
];

const PLACEHOLDER_LOGO =
  "https://images.unsplash.com/photo-1547592180-85f173990554?w=300&q=80&auto=format&fit=crop";
const PLACEHOLDER_BANNER =
  "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=900&q=80&auto=format&fit=crop";

const approvalBadgeClass: Record<string, string> = {
  approved: "bg-green-100 text-green-700",
  pending: "bg-amber-100 text-amber-700",
  rejected: "bg-red-100 text-red-700",
};

const emptyBranchForm = (): BranchWrite & { operating_hours: OperatingHours } => ({
  name: "",
  address_line1: "",
  address_line2: "",
  city: "",
  state: "",
  pincode: "",
  phone: "",
  email: "",
  google_maps_link: "",
  operating_hours: defaultOperatingHours(),
  is_active: true,
});

const OwnerRestaurantsManagement = () => {
  const { pathname } = useLocation();
  const { restaurantId: routeRestaurantId } = useParams<{ restaurantId?: string }>();
  const allBranchesView = pathname.endsWith("/restaurants/branches");
  const branchesOnly = Boolean(routeRestaurantId) || allBranchesView;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantListItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<Restaurant | null>(null);
  const [stats, setStats] = useState<RestaurantStats | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchForm, setBranchForm] = useState(emptyBranchForm());
  const [branchSaving, setBranchSaving] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);

  const [editForm, setEditForm] = useState({
    description: "",
    logo: "",
    banner: "",
    cuisine_types: [] as string[],
    service_types: [] as string[],
    avg_cost_for_two: "",
    price_range: "",
    operating_hours: defaultOperatingHours(),
    google_maps_link: "",
  });

  const loadRestaurantDetail = useCallback(async (id: number) => {
    const [restaurant, restaurantStats, restaurantBranches] = await Promise.all([
      getMyRestaurant(id),
      getRestaurantStats(id),
      getBranches(id),
    ]);
    setDetail(restaurant);
    setStats(restaurantStats);
    setBranches(restaurantBranches);
    setEditForm({
      description: restaurant.description || "",
      logo: restaurant.logo || "",
      banner: restaurant.banner || "",
      cuisine_types: restaurant.cuisine_types || [],
      service_types: restaurant.service_types || [],
      avg_cost_for_two: restaurant.avg_cost_for_two ? String(restaurant.avg_cost_for_two) : "",
      price_range: restaurant.price_range || "",
      operating_hours: normalizeOperatingHours(restaurant.operating_hours),
      google_maps_link: restaurant.google_maps_link || "",
    });
  }, []);

  const loadList = useCallback(async () => {
    const list = await getMyRestaurants();
    setRestaurants(list);
    return list;
  }, []);

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const list = await loadList();
        if (!list.length) {
          toast.info("No restaurants found");
          return;
        }

        const initialId = routeRestaurantId
          ? Number(routeRestaurantId)
          : list[0]?.id;
        if (initialId && list.some((r) => r.id === initialId)) {
          setSelectedId(initialId);
          await loadRestaurantDetail(initialId);
        } else if (allBranchesView && list[0]) {
          setSelectedId(list[0].id);
          await loadRestaurantDetail(list[0].id);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load restaurants");
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [loadList, loadRestaurantDetail, routeRestaurantId, allBranchesView]);

  const selectRestaurant = async (id: number) => {
    setSelectedId(id);
    try {
      await loadRestaurantDetail(id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load restaurant");
    }
  };

  const handleSaveRestaurant = async () => {
    if (!selectedId) return;
    if (editForm.service_types.length === 0) {
      toast.error("Select at least one service type");
      return;
    }
    setSaving(true);
    try {
      let logo = editForm.logo;
      let banner = editForm.banner;
      if (logoFile) {
        const uploaded = await uploadRestaurantImage(selectedId, logoFile, 'logo');
        logo = uploaded.url;
      }
      if (bannerFile) {
        const uploaded = await uploadRestaurantImage(selectedId, bannerFile, 'banner');
        banner = uploaded.url;
      }
      const updated = await updateRestaurant(selectedId, {
        description: editForm.description,
        logo: logo || null,
        banner: banner || null,
        cuisine_types: editForm.cuisine_types,
        service_types: editForm.service_types,
        avg_cost_for_two: editForm.avg_cost_for_two ? Number(editForm.avg_cost_for_two) : null,
        price_range: editForm.price_range,
        operating_hours: toBackendOperatingHours(editForm.operating_hours),
        google_maps_link: editForm.google_maps_link,
      });
      setDetail(updated);
      setLogoFile(null);
      setBannerFile(null);
      setRestaurants((prev) =>
        prev.map((r) =>
          r.id === updated.id
            ? {
                ...r,
                description: updated.description,
                logo: updated.logo,
                banner: updated.banner,
                cuisine_types: updated.cuisine_types,
                service_types: updated.service_types,
              }
            : r,
        ),
      );
      toast.success("Restaurant updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update restaurant");
    } finally {
      setSaving(false);
    }
  };

  const openBranchModal = (branch?: Branch) => {
    if (branch) {
      setEditingBranch(branch);
      setBranchForm({
        name: branch.name,
        address_line1: branch.address_line1,
        address_line2: branch.address_line2,
        city: branch.city,
        state: branch.state,
        pincode: branch.pincode,
        phone: branch.phone,
        email: branch.email,
        google_maps_link: branch.google_maps_link,
        operating_hours: normalizeOperatingHours(branch.operating_hours),
        is_active: branch.is_active,
      });
    } else {
      setEditingBranch(null);
      setBranchForm(emptyBranchForm());
    }
    setBranchModalOpen(true);
  };

  const handleSaveBranch = async () => {
    if (!selectedId) return;
    if (!branchForm.name?.trim()) {
      toast.error("Branch name is required");
      return;
    }
    setBranchSaving(true);
    try {
      const payload = {
        ...branchForm,
        operating_hours: toBackendOperatingHours(branchForm.operating_hours),
      };
      if (editingBranch) {
        const updated = await updateBranch(selectedId, editingBranch.id, payload);
        setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        toast.success("Branch updated");
      } else {
        const created = await createBranch(selectedId, payload);
        setBranches((prev) => [...prev, created]);
        toast.success("Branch created");
      }
      setBranchModalOpen(false);
      await loadList();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save branch");
    } finally {
      setBranchSaving(false);
    }
  };

  const handleToggleActive = async (branch: Branch) => {
    if (!selectedId) return;
    try {
      const updated = await toggleBranchActive(selectedId, branch.id);
      setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      toast.success(updated.is_active ? "Branch activated" : "Branch deactivated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle branch");
    }
  };

  const handleSetPrimary = async (branch: Branch) => {
    if (!selectedId || branch.is_primary) return;
    try {
      const updated = await setPrimaryBranch(selectedId, branch.id);
      setBranches((prev) =>
        prev.map((b) => ({ ...b, is_primary: b.id === updated.id })),
      );
      toast.success("Primary branch updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to set primary branch");
    }
  };

  const handleDeleteBranch = async (branch: Branch) => {
    if (!selectedId || branch.is_primary) return;
    if (!window.confirm(`Delete branch "${branch.name}"?`)) return;
    try {
      await deleteBranch(selectedId, branch.id);
      setBranches((prev) => prev.filter((b) => b.id !== branch.id));
      toast.success("Branch deleted");
      await loadList();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete branch");
    }
  };

  const toggleService = (value: string) => {
    setEditForm((prev) => {
      const exists = prev.service_types.includes(value);
      return {
        ...prev,
        service_types: exists
          ? prev.service_types.filter((s) => s !== value)
          : [...prev.service_types, value],
      };
    });
  };

  const selectedRestaurant = useMemo(
    () => restaurants.find((r) => r.id === selectedId) ?? null,
    [restaurants, selectedId],
  );

  if (loading) {
    return (
      <OwnerPanelLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <motion.div
        className="space-y-6"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-orange-600">
              <Building2 className="h-3.5 w-3.5" /> Restaurant Hub
            </p>
            <h1 className="mt-2 text-2xl font-bold text-slate-800">
              {branchesOnly ? "Branch Management" : "Restaurant Management"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage your restaurant profiles and branches from one place.
            </p>
          </div>
          {branchesOnly && selectedId ? (
            <Button
              className="rounded-xl bg-orange-500 hover:bg-orange-600"
              onClick={() => openBranchModal()}
            >
              <Plus className="mr-2 h-4 w-4" /> Add Branch
            </Button>
          ) : null}
        </div>

        {!branchesOnly ? (
          <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
            <div className="space-y-3">
              {restaurants.map((restaurant) => {
                const isSelected = restaurant.id === selectedId;
                return (
                  <button
                    key={restaurant.id}
                    type="button"
                    onClick={() => void selectRestaurant(restaurant.id)}
                    className={cn(
                      "w-full rounded-2xl border bg-white p-4 text-left shadow-sm transition-all",
                      isSelected
                        ? "border-orange-400 shadow-md shadow-orange-100"
                        : "border-slate-100 hover:border-orange-200",
                    )}
                  >
                    <div className="flex gap-3">
                      <img
                        src={restaurant.logo || PLACEHOLDER_LOGO}
                        alt={restaurant.name}
                        className="h-14 w-14 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate font-bold text-slate-800">{restaurant.name}</p>
                          <Badge
                            className={cn(
                              "shrink-0 capitalize",
                              approvalBadgeClass[restaurant.approval_status] || "bg-slate-100",
                            )}
                          >
                            {restaurant.approval_status}
                          </Badge>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {(restaurant.cuisine_types || []).join(", ") || "No cuisine set"}
                        </p>
                        <p className="mt-2 text-xs text-slate-400">
                          {restaurant.city || "—"} · {restaurant.branch_count} branch
                          {restaurant.branch_count === 1 ? "" : "es"}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {detail && selectedRestaurant ? (
              <div className="space-y-6 rounded-3xl bg-white p-5 shadow-sm">
                <img
                  src={detail.banner || detail.logo || PLACEHOLDER_BANNER}
                  alt={detail.name}
                  className="h-48 w-full rounded-2xl object-cover"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-800">{detail.name}</h2>
                    <p className="text-sm text-slate-500">
                      {detail.city}, {detail.state}
                    </p>
                  </div>
                  <Badge className={cn("capitalize", approvalBadgeClass[detail.approval_status])}>
                    {detail.approval_status}
                  </Badge>
                </div>

                {stats ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {[
                      { label: "Branches", value: stats.branch_count },
                      { label: "Staff", value: stats.staff_count },
                      { label: "Menu Items", value: stats.menu_item_count },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-xl border border-slate-100 bg-orange-50/40 p-4"
                      >
                        <p className="text-xs font-semibold uppercase text-slate-400">{item.label}</p>
                        <p className="mt-1 text-xl font-bold text-slate-800">{item.value}</p>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-4 rounded-2xl border border-slate-100 p-4">
                    <h3 className="font-semibold text-slate-800">Editable profile</h3>
                    <div className="space-y-3">
                      <div>
                        <Label>Description</Label>
                        <Textarea
                          value={editForm.description}
                          onChange={(e) =>
                            setEditForm((p) => ({ ...p, description: e.target.value }))
                          }
                          rows={3}
                        />
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <UploadDropzone
                          label="Logo"
                          value={logoFile}
                          existingUrl={editForm.logo}
                          onChange={setLogoFile}
                        />
                        <UploadDropzone
                          label="Banner"
                          value={bannerFile}
                          existingUrl={editForm.banner}
                          onChange={setBannerFile}
                        />
                      </div>
                      <div>
                        <Label>Avg cost for two (₹)</Label>
                        <Input
                          type="number"
                          value={editForm.avg_cost_for_two}
                          onChange={(e) =>
                            setEditForm((p) => ({ ...p, avg_cost_for_two: e.target.value }))
                          }
                        />
                      </div>
                      <div>
                        <Label>Price range</Label>
                        <Select
                          value={editForm.price_range || "none"}
                          onValueChange={(v) =>
                            setEditForm((p) => ({
                              ...p,
                              price_range: v === "none" ? "" : v,
                            }))
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select range" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Not set</SelectItem>
                            <SelectItem value="budget">Budget</SelectItem>
                            <SelectItem value="mid">Mid-range</SelectItem>
                            <SelectItem value="premium">Premium</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="mb-2 block">Cuisine types</Label>
                        <CuisineChips
                          value={editForm.cuisine_types}
                          onChange={(cuisine_types) =>
                            setEditForm((p) => ({ ...p, cuisine_types }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="mb-2 block">Services</Label>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {SERVICE_OPTIONS.map((service) => (
                            <ServiceCard
                              key={service.value}
                              value={service.value}
                              label={service.label}
                              description={service.description}
                              selected={editForm.service_types.includes(service.value)}
                              onToggle={() => toggleService(service.value)}
                            />
                          ))}
                        </div>
                      </div>
                      <div>
                        <Label className="mb-2 block">Operating hours</Label>
                        <OperatingHoursGrid
                          value={editForm.operating_hours}
                          onChange={(operating_hours) =>
                            setEditForm((p) => ({ ...p, operating_hours }))
                          }
                        />
                      </div>
                      <Button
                        className="rounded-xl bg-orange-500 hover:bg-orange-600"
                        disabled={saving}
                        onClick={() => void handleSaveRestaurant()}
                      >
                        {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        Save changes
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-4 rounded-2xl border border-slate-100 p-4">
                    <h3 className="font-semibold text-slate-800">Compliance (read-only)</h3>
                    <dl className="space-y-2 text-sm">
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">FSSAI</dt>
                        <dd className="font-medium text-slate-800">{detail.fssai_number || "—"}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">GST</dt>
                        <dd className="font-medium text-slate-800">{detail.gst_number || "—"}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">PAN</dt>
                        <dd className="font-medium text-slate-800">{detail.pan_number || "—"}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">Approved at</dt>
                        <dd className="font-medium text-slate-800">
                          {detail.approved_at
                            ? new Date(detail.approved_at).toLocaleDateString()
                            : "—"}
                        </dd>
                      </div>
                      {detail.rejection_reason ? (
                        <div>
                          <dt className="text-slate-500">Rejection reason</dt>
                          <dd className="mt-1 text-red-600">{detail.rejection_reason}</dd>
                        </div>
                      ) : null}
                    </dl>

                    <div className="border-t border-slate-100 pt-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="font-semibold text-slate-800">Branches</h3>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-lg"
                          onClick={() => openBranchModal()}
                        >
                          <Plus className="mr-1 h-3.5 w-3.5" /> Add
                        </Button>
                      </div>
                      <BranchTable
                        branches={branches}
                        onEdit={openBranchModal}
                        onToggle={handleToggleActive}
                        onSetPrimary={handleSetPrimary}
                        onDelete={handleDeleteBranch}
                      />
                      <Button
                        variant="link"
                        className="mt-2 px-0 text-orange-600"
                        asChild
                      >
                        <Link to={`/restaurant-panel/restaurants/${selectedId}/branches`}>
                          Manage all branches →
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  {selectedRestaurant?.name ?? "Branches"}
                </h2>
                <p className="text-sm text-slate-500">{branches.length} branches</p>
              </div>
              <Button variant="outline" className="rounded-xl" asChild>
                <Link to="/restaurant-panel/restaurants">← Back to restaurants</Link>
              </Button>
            </div>
            <BranchTable
              branches={branches}
              onEdit={openBranchModal}
              onToggle={handleToggleActive}
              onSetPrimary={handleSetPrimary}
              onDelete={handleDeleteBranch}
            />
          </div>
        )}
      </motion.div>

      <Dialog open={branchModalOpen} onOpenChange={setBranchModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingBranch ? "Edit Branch" : "Add Branch"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Name</Label>
              <Input
                value={branchForm.name || ""}
                onChange={(e) => setBranchForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div>
              <Label>Address line 1</Label>
              <Input
                value={branchForm.address_line1 || ""}
                onChange={(e) => setBranchForm((p) => ({ ...p, address_line1: e.target.value }))}
              />
            </div>
            <div>
              <Label>Address line 2</Label>
              <Input
                value={branchForm.address_line2 || ""}
                onChange={(e) => setBranchForm((p) => ({ ...p, address_line2: e.target.value }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>City</Label>
                <Input
                  value={branchForm.city || ""}
                  onChange={(e) => setBranchForm((p) => ({ ...p, city: e.target.value }))}
                />
              </div>
              <div>
                <Label>State</Label>
                <Select
                  value={branchForm.state || ""}
                  onValueChange={(v) => setBranchForm((p) => ({ ...p, state: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select state" />
                  </SelectTrigger>
                  <SelectContent>
                    {INDIAN_STATES.map((state) => (
                      <SelectItem key={state} value={state}>
                        {state}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Pincode</Label>
                <Input
                  value={branchForm.pincode || ""}
                  onChange={(e) => setBranchForm((p) => ({ ...p, pincode: e.target.value }))}
                />
              </div>
              <div>
                <Label>Phone</Label>
                <Input
                  value={branchForm.phone || ""}
                  onChange={(e) => setBranchForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <Label>Email</Label>
              <Input
                type="email"
                value={branchForm.email || ""}
                onChange={(e) => setBranchForm((p) => ({ ...p, email: e.target.value }))}
              />
            </div>
            <div>
              <Label>Google Maps link</Label>
              <Input
                value={branchForm.google_maps_link || ""}
                onChange={(e) =>
                  setBranchForm((p) => ({ ...p, google_maps_link: e.target.value }))
                }
              />
            </div>
            <div>
              <Label className="mb-2 block">Operating hours</Label>
              <OperatingHoursGrid
                value={branchForm.operating_hours}
                onChange={(operating_hours) =>
                  setBranchForm((p) => ({ ...p, operating_hours }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBranchModalOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-orange-500 hover:bg-orange-600"
              disabled={branchSaving}
              onClick={() => void handleSaveBranch()}
            >
              {branchSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingBranch ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </OwnerPanelLayout>
  );
};

type BranchTableProps = {
  branches: Branch[];
  onEdit: (branch: Branch) => void;
  onToggle: (branch: Branch) => void;
  onSetPrimary: (branch: Branch) => void;
  onDelete: (branch: Branch) => void;
};

const BranchTable = ({
  branches,
  onEdit,
  onToggle,
  onSetPrimary,
  onDelete,
}: BranchTableProps) => {
  if (!branches.length) {
    return <p className="py-6 text-center text-sm text-slate-400">No branches yet</p>;
  }

  return (
    <div className="space-y-3">
      {branches.map((branch) => (
        <div
          key={branch.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-4"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {branch.is_primary ? (
                <Crown className="h-4 w-4 text-amber-500" />
              ) : (
                <Store className="h-4 w-4 text-slate-400" />
              )}
              <p className="font-semibold text-slate-800">{branch.name}</p>
              {branch.is_primary ? (
                <Badge className="bg-amber-100 text-amber-700">Primary</Badge>
              ) : null}
            </div>
            <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
              <MapPinned className="h-3.5 w-3.5" />
              {branch.city}, {branch.state} · {branch.phone || "No phone"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-1.5">
              <span className="text-xs text-slate-500">Active</span>
              <Switch
                checked={branch.is_active}
                onCheckedChange={() => onToggle(branch)}
              />
            </div>
            {!branch.is_primary ? (
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg"
                onClick={() => onSetPrimary(branch)}
              >
                <Star className="mr-1 h-3.5 w-3.5" /> Set primary
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              className="rounded-lg"
              onClick={() => onEdit(branch)}
            >
              <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="rounded-lg text-red-600 hover:bg-red-50"
              disabled={branch.is_primary}
              onClick={() => onDelete(branch)}
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default OwnerRestaurantsManagement;
