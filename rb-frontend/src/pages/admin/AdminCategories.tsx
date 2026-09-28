import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { Loader2, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import MasterFoodLibraryTab from "@/components/admin/MasterFoodLibraryTab";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  categoryApi,
  categoryRequestApi,
  type CategoryRequestAdminRow,
  type CategoryRequestStatus,
  type FoodCategory,
  type FoodCategoryUsage,
} from "@/services/catalogService";
import { unlinkBranchMenuCategory } from "@/services/menuService";
import api from "@/lib/axios";

const TAX_OVERRIDE_NONE = "__platform_default__";

type TaxCategoryOption = {
  id: number;
  name: string;
  is_active: boolean;
};

const PLACEHOLDER_IMG =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80&auto=format&fit=crop";

type GuardDialogState =
  | { kind: "delete-simple"; category: FoodCategory }
  | { kind: "delete-blocked"; category: FoodCategory; usage: FoodCategoryUsage }
  | { kind: "disable-warn"; category: FoodCategory; usage: FoodCategoryUsage };

function formatBranchList(branches: string[]): string {
  if (branches.length === 0) return "linked branches";
  if (branches.length === 1) return branches[0];
  if (branches.length === 2) return `${branches[0]} and ${branches[1]}`;
  return `${branches.slice(0, -1).join(", ")}, and ${branches[branches.length - 1]}`;
}

function formatDeleteBlockedInventoryNote(usage: FoodCategoryUsage): string {
  if (usage.active_menu_items <= 0) return " (currently with no items)";
  const count = usage.active_menu_items;
  return ` (with ${count} active menu item${count === 1 ? "" : "s"})`;
}

function categoryHasLiveUsage(usage: FoodCategoryUsage): boolean {
  return usage.menu_categories > 0 || usage.active_menu_items > 0;
}

function categoryNameTaken(categories: FoodCategory[], name: string, editingId?: number) {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return false;
  return categories.some(
    (category) => category.name.trim().toLowerCase() === normalized && category.id !== editingId,
  );
}

function categoryApiErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;
  const data = error.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data === "object") {
    const record = data as {
      name?: string | string[];
      error?: string;
      message?: string;
      detail?: string;
    };
    if (record.error?.trim()) return record.error;
    if (record.message?.trim()) return record.message;
    if (record.name) {
      if (Array.isArray(record.name) && record.name[0]) return String(record.name[0]);
      if (typeof record.name === "string" && record.name.trim()) return record.name;
    }
    if (record.detail?.trim()) return record.detail;
  }
  return fallback;
}

export default function AdminCategories() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab = tabParam === "requests" ? "requests" : tabParam === "library" ? "library" : "platform";
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryRequests, setCategoryRequests] = useState<CategoryRequestAdminRow[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestFilter, setRequestFilter] = useState<CategoryRequestStatus>("pending");
  const [approveTarget, setApproveTarget] = useState<CategoryRequestAdminRow | null>(null);
  const [approveTaxId, setApproveTaxId] = useState<string>(TAX_OVERRIDE_NONE);
  const [rejectTarget, setRejectTarget] = useState<CategoryRequestAdminRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [requestActionLoading, setRequestActionLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FoodCategory | null>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [taxCategories, setTaxCategories] = useState<TaxCategoryOption[]>([]);
  const [taxOverrideId, setTaxOverrideId] = useState<string>(TAX_OVERRIDE_NONE);
  const [taxSelectOpen, setTaxSelectOpen] = useState(false);
  const [guardDialog, setGuardDialog] = useState<GuardDialogState | null>(null);
  const [guardLoadingId, setGuardLoadingId] = useState<number | null>(null);
  const [guardSubmitting, setGuardSubmitting] = useState(false);
  const [unlinkingLinkId, setUnlinkingLinkId] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const fetchCategoryUsage = async (categoryId: number) => {
    const { data } = await categoryApi.usage(categoryId);
    return data;
  };

  const loadTaxCategories = async () => {
    try {
      const res = await api.get("/api/admin/tax-categories/", {
        params: { assignable: "menu" },
      });
      const rows = (res.data?.data ?? []) as TaxCategoryOption[];
      setTaxCategories(rows.filter((row) => row.is_active));
    } catch {
      /* optional — form still works without override list */
    }
  };

  const loadCategories = async () => {
    try {
      const { data } = await categoryApi.list();
      setCategories(data);
    } catch {
      toast.error("Failed to load categories");
    } finally {
      setLoading(false);
    }
  };

  const loadCategoryRequests = async (status: CategoryRequestStatus = requestFilter) => {
    setRequestsLoading(true);
    try {
      const { data } = await categoryRequestApi.listAdmin(status);
      setCategoryRequests(data);
    } catch {
      toast.error("Failed to load category requests");
    } finally {
      setRequestsLoading(false);
    }
  };

  useEffect(() => {
    void loadCategories();
    void loadTaxCategories();
  }, []);

  useEffect(() => {
    if (activeTab === "requests") {
      void loadCategoryRequests(requestFilter);
    }
  }, [activeTab, requestFilter]);

  const resetForm = () => {
    setEditing(null);
    setName("");
    setNameError("");
    setImageFile(null);
    setPreview(null);
    setTaxOverrideId(TAX_OVERRIDE_NONE);
    setTaxSelectOpen(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (category: FoodCategory) => {
    setEditing(category);
    setName(category.name);
    setImageFile(null);
    setPreview(category.image);
    setTaxOverrideId(
      category.default_tax_category_id
        ? String(category.default_tax_category_id)
        : TAX_OVERRIDE_NONE,
    );
    setDialogOpen(true);
  };

  const onFileChange = (file: File | null) => {
    setImageFile(file);
    if (file) {
      setPreview(URL.createObjectURL(file));
    }
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError("Category name is required");
      toast.error("Category name is required");
      return;
    }
    if (categoryNameTaken(categories, trimmedName, editing?.id)) {
      setNameError("A category with this name already exists");
      toast.error("A category with this name already exists");
      return;
    }
    if (!editing && !imageFile) {
      toast.error("Category image is required");
      return;
    }
    setNameError("");
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("name", trimmedName);
      if (imageFile) formData.append("image", imageFile);
      if (taxOverrideId === TAX_OVERRIDE_NONE) {
        formData.append("default_tax_category", "");
      } else {
        formData.append("default_tax_category", taxOverrideId);
      }

      if (editing) {
        await categoryApi.update(editing.id, formData);
        toast.success("Category updated");
      } else {
        await categoryApi.create(formData);
        toast.success("Category created");
      }
      setDialogOpen(false);
      resetForm();
      await loadCategories();
    } catch (error) {
      const message = categoryApiErrorMessage(
        error,
        editing ? "Failed to update category" : "Failed to create category",
      );
      if (message.toLowerCase().includes("name")) {
        setNameError(message);
      }
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category: FoodCategory) => {
    setGuardLoadingId(category.id);
    try {
      const usage = await fetchCategoryUsage(category.id);
      if (usage.can_delete) {
        setGuardDialog({ kind: "delete-simple", category });
      } else {
        setGuardDialog({ kind: "delete-blocked", category, usage });
      }
    } catch {
      toast.error("Failed to check category usage");
    } finally {
      setGuardLoadingId(null);
    }
  };

  const confirmDelete = async (category: FoodCategory) => {
    setGuardSubmitting(true);
    try {
      await categoryApi.delete(category.id);
      toast.success("Category deleted");
      setGuardDialog(null);
      await loadCategories();
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) {
        const data = error.response.data as {
          blockers?: FoodCategoryUsage;
        };
        if (data.blockers) {
          setGuardDialog({
            kind: "delete-blocked",
            category,
            usage: {
              menu_categories: data.blockers.menu_categories ?? 0,
              active_menu_items: data.blockers.active_menu_items ?? 0,
              branches: data.blockers.branches ?? [],
              blocking_links: data.blockers.blocking_links ?? [],
              order_items: data.blockers.order_items ?? 0,
              can_delete: false,
            },
          });
          return;
        }
      }
      toast.error(categoryApiErrorMessage(error, "Failed to delete category"));
    } finally {
      setGuardSubmitting(false);
    }
  };

  const handleUnlinkBlockingLink = async (
    category: FoodCategory,
    link: NonNullable<FoodCategoryUsage["blocking_links"]>[number],
  ) => {
    setUnlinkingLinkId(link.menu_category_id);
    try {
      await unlinkBranchMenuCategory(link.branch_id, link.menu_category_id);
      toast.success(`Unlinked from ${link.restaurant_name} — ${link.branch_name}`);
      const usage = await fetchCategoryUsage(category.id);
      if (usage.can_delete) {
        setGuardDialog({ kind: "delete-simple", category });
      } else {
        setGuardDialog({ kind: "delete-blocked", category, usage });
      }
    } catch (error) {
      toast.error(categoryApiErrorMessage(error, "Failed to unlink branch category"));
    } finally {
      setUnlinkingLinkId(null);
    }
  };

  const applyDisable = async (category: FoodCategory) => {
    setGuardSubmitting(true);
    setTogglingId(category.id);
    try {
      const formData = new FormData();
      formData.append("name", category.name);
      formData.append("is_disabled", "true");
      await categoryApi.update(category.id, formData);
      setCategories((prev) =>
        prev.map((row) => (row.id === category.id ? { ...row, is_disabled: true } : row)),
      );
      toast.success("Category disabled");
      setGuardDialog(null);
    } catch {
      toast.error("Failed to update category status");
    } finally {
      setTogglingId(null);
      setGuardSubmitting(false);
    }
  };

  const handleToggleDisabled = async (category: FoodCategory, enabled: boolean) => {
    if (enabled) {
      setTogglingId(category.id);
      try {
        const formData = new FormData();
        formData.append("name", category.name);
        formData.append("is_disabled", "false");
        await categoryApi.update(category.id, formData);
        setCategories((prev) =>
          prev.map((row) => (row.id === category.id ? { ...row, is_disabled: false } : row)),
        );
        toast.success("Category enabled");
      } catch {
        toast.error("Failed to update category status");
      } finally {
        setTogglingId(null);
      }
      return;
    }

    setGuardLoadingId(category.id);
    try {
      const usage = await fetchCategoryUsage(category.id);
      if (categoryHasLiveUsage(usage)) {
        setGuardDialog({ kind: "disable-warn", category, usage });
      } else {
        await applyDisable(category);
      }
    } catch {
      toast.error("Failed to check category usage");
    } finally {
      setGuardLoadingId(null);
    }
  };

  const switchTab = (tab: "platform" | "requests" | "library") => {
    if (tab === "requests") {
      setSearchParams({ tab: "requests" });
      return;
    }
    if (tab === "library") {
      setSearchParams({ tab: "library" });
      return;
    }
    setSearchParams({});
  };

  const openApproveDialog = (request: CategoryRequestAdminRow) => {
    setApproveTarget(request);
    setApproveTaxId(TAX_OVERRIDE_NONE);
  };

  const confirmApproveRequest = async () => {
    if (!approveTarget) return;
    setRequestActionLoading(true);
    try {
      await categoryRequestApi.approve(
        approveTarget.id,
        approveTaxId === TAX_OVERRIDE_NONE ? {} : { tax_category_id: Number(approveTaxId) },
      );
      toast.success(`Approved "${approveTarget.requested_name}"`);
      setApproveTarget(null);
      await loadCategoryRequests();
      if (requestFilter !== "pending") {
        await loadCategoryRequests("pending");
      }
    } catch (error) {
      toast.error(categoryApiErrorMessage(error, "Failed to approve category request"));
    } finally {
      setRequestActionLoading(false);
    }
  };

  const confirmRejectRequest = async () => {
    if (!rejectTarget || !rejectReason.trim()) {
      toast.error("Enter a rejection reason.");
      return;
    }
    setRequestActionLoading(true);
    try {
      await categoryRequestApi.reject(rejectTarget.id, rejectReason.trim());
      toast.success(`Rejected "${rejectTarget.requested_name}"`);
      setRejectTarget(null);
      setRejectReason("");
      await loadCategoryRequests();
    } catch (error) {
      toast.error(categoryApiErrorMessage(error, "Failed to reject category request"));
    } finally {
      setRequestActionLoading(false);
    }
  };

  return (
    <AdminPanelLayout pageTitle="Categories">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Category & Food Catalog</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {activeTab === "platform"
                ? 'Categories appear on the homepage "What\'s on your mind?" section. Disabled categories are hidden from customers and owners cannot enable them.'
                : activeTab === "requests"
                ? "Review restaurant requests for new platform categories. Approving creates the category and enables it on the requesting branch."
                : "Standard food items and high-quality images curated by Superadmin that appear as inline suggestions for restaurant owners."}
            </p>
          </div>
          {activeTab === "platform" ? (
            <Button onClick={openCreate} className="bg-[#E8471A] hover:bg-[#d03d16] text-white">
              <Plus className="mr-2 h-4 w-4" />
              Add Category
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={activeTab === "platform" ? "default" : "outline"}
            className={activeTab === "platform" ? "rounded-xl bg-[#E8471A] text-white hover:bg-[#d03d16]" : "rounded-xl"}
            onClick={() => switchTab("platform")}
          >
            Platform Categories
          </Button>
          <Button
            size="sm"
            variant={activeTab === "requests" ? "default" : "outline"}
            className={activeTab === "requests" ? "rounded-xl bg-[#E8471A] text-white hover:bg-[#d03d16]" : "rounded-xl"}
            onClick={() => switchTab("requests")}
          >
            Category Requests
          </Button>
          <Button
            size="sm"
            variant={activeTab === "library" ? "default" : "outline"}
            className={activeTab === "library" ? "rounded-xl bg-[#E8471A] text-white hover:bg-[#d03d16]" : "rounded-xl"}
            onClick={() => switchTab("library")}
          >
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Food Items & Photos Library
          </Button>
        </div>

        {activeTab === "library" ? (
          <MasterFoodLibraryTab categories={categories} />
        ) : activeTab === "platform" ? (
        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : categories.length === 0 ? (
            <p className="py-16 text-center text-muted-foreground">No categories yet. Add your first one.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Image</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Name</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Enabled</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <img
                        src={category.image ? resolveMediaUrl(category.image) : PLACEHOLDER_IMG}
                        alt={category.name}
                        className="h-12 w-12 rounded-full object-cover border"
                      />
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      <span className={category.is_disabled ? "text-muted-foreground line-through" : ""}>
                        {category.name}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Switch
                        checked={!category.is_disabled}
                        disabled={togglingId === category.id || guardLoadingId === category.id}
                        onCheckedChange={(checked) => void handleToggleDisabled(category, checked)}
                        aria-label={`${category.is_disabled ? "Enable" : "Disable"} ${category.name}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => openEdit(category)}>
                          <Pencil className="h-3.5 w-3.5 mr-1" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-red-600 hover:text-red-700"
                          disabled={guardLoadingId === category.id}
                          onClick={() => void handleDelete(category)}
                        >
                          {guardLoadingId === category.id ? (
                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5 mr-1" />
                          )}
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {(["pending", "approved", "rejected"] as const).map((status) => (
                <Button
                  key={status}
                  size="sm"
                  variant={requestFilter === status ? "default" : "outline"}
                  className={
                    requestFilter === status
                      ? "rounded-xl bg-orange-500 text-white hover:bg-orange-600"
                      : "rounded-xl"
                  }
                  onClick={() => setRequestFilter(status)}
                >
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </Button>
              ))}
            </div>

            <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
              {requestsLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : categoryRequests.length === 0 ? (
                <p className="py-16 text-center text-muted-foreground">
                  No {requestFilter} category requests.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="border-b bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold text-gray-600">Category</th>
                      <th className="px-4 py-3 text-left font-semibold text-gray-600">Restaurant</th>
                      <th className="px-4 py-3 text-left font-semibold text-gray-600">Branch</th>
                      <th className="px-4 py-3 text-left font-semibold text-gray-600">Requested by</th>
                      <th className="px-4 py-3 text-left font-semibold text-gray-600">Requested</th>
                      <th className="px-4 py-3 text-left font-semibold text-gray-600">Status</th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categoryRequests.map((request) => (
                      <tr key={request.id} className="border-b last:border-0">
                        <td className="px-4 py-3 font-medium text-gray-900">
                          <div>{request.requested_name}</div>
                          {request.requested_hsn ? (
                            <div className="text-xs text-muted-foreground">HSN {request.requested_hsn}</div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">{request.restaurant_name}</td>
                        <td className="px-4 py-3">{request.branch_name}</td>
                        <td className="px-4 py-3">{request.requested_by_name}</td>
                        <td className="px-4 py-3 text-xs text-gray-500">
                          {new Date(request.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <StatusPill
                            label={request.status}
                            tone={
                              request.status === "approved"
                                ? "green"
                                : request.status === "pending"
                                  ? "amber"
                                  : "red"
                            }
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            {request.status === "pending" ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openApproveDialog(request)}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-red-600 hover:text-red-700"
                                  onClick={() => {
                                    setRejectTarget(request);
                                    setRejectReason("");
                                  }}
                                >
                                  Reject
                                </Button>
                              </>
                            ) : request.status === "rejected" && request.admin_note ? (
                              <span className="max-w-[220px] text-right text-xs text-muted-foreground">
                                {request.admin_note}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Category" : "Add Category"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => e.preventDefault()}
            className="space-y-4 py-2"
          >
            <div>
              <Label htmlFor="category-name">Category Name</Label>
              <Input
                id="category-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError("");
                }}
                placeholder="e.g. Pizza"
                className={`mt-1 ${nameError ? "border-red-500" : ""}`}
              />
              {nameError ? <p className="mt-1 text-xs text-red-500">{nameError}</p> : null}
            </div>
            <div>
              <Label>Tax Override (optional)</Label>
              <Select
                value={taxOverrideId}
                open={taxSelectOpen}
                onOpenChange={setTaxSelectOpen}
                onValueChange={setTaxOverrideId}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Use platform default" />
                </SelectTrigger>
                <SelectContent
                  side="top"
                  onCloseAutoFocus={(e) => e.preventDefault()}
                >
                  <SelectItem value={TAX_OVERRIDE_NONE}>Use platform default</SelectItem>
                  {taxCategories.map((tax) => (
                    <SelectItem key={tax.id} value={String(tax.id)}>
                      {tax.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">
                Leave blank to inherit the platform default GST rate for this category.
              </p>
            </div>
            <div>
              <Label>Category Image</Label>
              <div className="mt-2 flex items-center gap-4">
                <img
                  src={preview ? resolveMediaUrl(preview) : PLACEHOLDER_IMG}
                  alt="Preview"
                  className="h-16 w-16 rounded-full object-cover border"
                />
                <Input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
                />
              </div>
            </div>
            <DialogFooter className={taxSelectOpen ? "pointer-events-none opacity-60" : undefined}>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || taxSelectOpen}
                className="bg-[#E8471A] hover:bg-[#d03d16] text-white"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(approveTarget)} onOpenChange={(open) => !open && !requestActionLoading && setApproveTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Approve category request</DialogTitle>
            <DialogDescription>
              Create or link platform category &quot;{approveTarget?.requested_name}&quot; and enable it on{" "}
              {approveTarget?.branch_name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Tax category (optional)</Label>
              <Select value={approveTaxId} onValueChange={setApproveTaxId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Use platform default" />
                </SelectTrigger>
                <SelectContent side="top">
                  <SelectItem value={TAX_OVERRIDE_NONE}>Use platform default</SelectItem>
                  {taxCategories.map((tax) => (
                    <SelectItem key={tax.id} value={String(tax.id)}>
                      {tax.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setApproveTarget(null)} disabled={requestActionLoading}>
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-[#E8471A] hover:bg-[#d03d16] text-white"
              disabled={requestActionLoading}
              onClick={() => void confirmApproveRequest()}
            >
              {requestActionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Approve"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && !requestActionLoading && setRejectTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject category request</DialogTitle>
            <DialogDescription>
              Provide a reason for rejecting &quot;{rejectTarget?.requested_name}&quot;. The restaurant owner will see this note.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Label htmlFor="reject-reason">Reason</Label>
            <Textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this category cannot be added yet"
              className="mt-1 min-h-[100px]"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRejectTarget(null)} disabled={requestActionLoading}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={requestActionLoading || !rejectReason.trim()}
              onClick={() => void confirmRejectRequest()}
            >
              {requestActionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(guardDialog)} onOpenChange={(open) => !open && !guardSubmitting && setGuardDialog(null)}>
        <DialogContent className="sm:max-w-md">
          {guardDialog?.kind === "delete-simple" ? (
            <>
              <DialogHeader>
                <DialogTitle>Delete &apos;{guardDialog.category.name}&apos;?</DialogTitle>
                <DialogDescription>This can&apos;t be undone.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setGuardDialog(null)} disabled={guardSubmitting}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={guardSubmitting}
                  onClick={() => void confirmDelete(guardDialog.category)}
                >
                  {guardSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete"}
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {guardDialog?.kind === "delete-blocked" ? (
            <>
              <DialogHeader>
                <DialogTitle>Can&apos;t delete &apos;{guardDialog.category.name}&apos;</DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-3 pt-1 text-sm text-muted-foreground">
                    <p>
                      <strong className="text-foreground">{guardDialog.category.name}</strong> is still
                      linked in branch menus{formatDeleteBlockedInventoryNote(guardDialog.usage)}.
                      Unlink each branch below (or use Branch Menu Moderation) to remove the
                      MenuCategory row. Disable alone does not unblock delete.
                    </p>
                    {(guardDialog.usage.blocking_links?.length ?? 0) > 0 ? (
                      <ul className="space-y-2 rounded-lg border bg-muted/30 p-3">
                        {guardDialog.usage.blocking_links?.map((link) => (
                          <li
                            key={link.menu_category_id}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <p className="font-medium text-foreground">
                                {link.restaurant_name} — {link.branch_name}
                              </p>
                              {link.active_menu_items > 0 ? (
                                <p className="text-xs">
                                  {link.active_menu_items} active menu item
                                  {link.active_menu_items === 1 ? "" : "s"} — move or delete in owner
                                  menu before unlinking
                                </p>
                              ) : (
                                <p className="text-xs">No active items — safe to unlink</p>
                              )}
                            </div>
                            {link.can_unlink ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={unlinkingLinkId === link.menu_category_id}
                                onClick={() =>
                                  void handleUnlinkBlockingLink(guardDialog.category, link)
                                }
                              >
                                {unlinkingLinkId === link.menu_category_id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  "Unlink"
                                )}
                              </Button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {guardDialog.usage.order_items > 0 ? (
                      <p className="text-xs">
                        {guardDialog.usage.order_items} past order line
                        {guardDialog.usage.order_items === 1 ? "" : "s"} reference these items
                        (historical snapshots are kept either way).
                      </p>
                    ) : null}
                  </div>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button type="button" variant="outline" onClick={() => setGuardDialog(null)}>
                  Cancel
                </Button>
                <Button type="button" asChild variant="outline">
                  <Link to="/admin/branch-menus">Branch menu moderation</Link>
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {guardDialog?.kind === "disable-warn" ? (
            <>
              <DialogHeader>
                <DialogTitle>Disable &apos;{guardDialog.category.name}&apos;?</DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-2 pt-1 text-sm text-muted-foreground">
                    <p>
                      <strong className="text-foreground">{guardDialog.category.name}</strong> has{" "}
                      {guardDialog.usage.active_menu_items} active menu item
                      {guardDialog.usage.active_menu_items === 1 ? "" : "s"} across{" "}
                      {formatBranchList(guardDialog.usage.branches)}.
                    </p>
                    <p>
                      Disabling this category will hide it from customers and restaurant owners
                      cannot re-enable it from their panel.
                    </p>
                  </div>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setGuardDialog(null)} disabled={guardSubmitting}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={guardSubmitting || togglingId === guardDialog.category.id}
                  onClick={() => void applyDisable(guardDialog.category)}
                >
                  {guardSubmitting || togglingId === guardDialog.category.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Disable category"
                  )}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
}
