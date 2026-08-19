import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import { Button } from "@/components/ui/button";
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
  disableBranchMenuCategory,
  enableBranchMenuCategory,
  listAllBranchMenuCategories,
  unlinkBranchMenuCategory,
} from "@/services/menuService";
import type { MenuCategory } from "@/types/menu";

export default function AdminBranchMenus() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [disableTarget, setDisableTarget] = useState<MenuCategory | null>(null);
  const [disableReason, setDisableReason] = useState("");
  const [unlinkTarget, setUnlinkTarget] = useState<MenuCategory | null>(null);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await listAllBranchMenuCategories({
        flagged: flaggedOnly || undefined,
        search: search.trim() || undefined,
      });
      setCategories(rows);
    } catch {
      toast.error("Failed to load branch menu categories");
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, [flaggedOnly, search]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const summary = useMemo(() => {
    const disabled = categories.filter((row) => row.is_disabled_by_admin).length;
    return { total: categories.length, disabled };
  }, [categories]);

  const handleEnable = async (category: MenuCategory) => {
    setTogglingId(category.id);
    try {
      await enableBranchMenuCategory(category.branch, category.id);
      setCategories((prev) =>
        prev.map((row) =>
          row.id === category.id
            ? { ...row, is_disabled_by_admin: false, disabled_reason: "" }
            : row,
        ),
      );
      toast.success(`"${category.name}" enabled`);
    } catch {
      toast.error("Failed to enable category");
    } finally {
      setTogglingId(null);
    }
  };

  const confirmDisable = async () => {
    if (!disableTarget) return;
    setTogglingId(disableTarget.id);
    try {
      await disableBranchMenuCategory(disableTarget.branch, disableTarget.id, disableReason);
      setCategories((prev) =>
        prev.map((row) =>
          row.id === disableTarget.id
            ? { ...row, is_disabled_by_admin: true, disabled_reason: disableReason }
            : row,
        ),
      );
      toast.success(`"${disableTarget.name}" disabled`);
      setDisableTarget(null);
      setDisableReason("");
    } catch {
      toast.error("Failed to disable category");
    } finally {
      setTogglingId(null);
    }
  };

  const confirmUnlink = async () => {
    if (!unlinkTarget) return;
    setTogglingId(unlinkTarget.id);
    try {
      await unlinkBranchMenuCategory(unlinkTarget.branch, unlinkTarget.id);
      setCategories((prev) => prev.filter((row) => row.id !== unlinkTarget.id));
      toast.success(`"${unlinkTarget.name}" unlinked from branch menu`);
      setUnlinkTarget(null);
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Failed to unlink category";
      toast.error(message);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Branch Menu Moderation</h1>
          <p className="text-sm text-muted-foreground">
            Disable or enable branch menu categories across the platform. Use Unlink to permanently
            remove a branch category link (required before deleting a platform food category).
            Platform food categories (MENU-07) are managed separately under Categories.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow-sm">
          <div className="min-w-[220px] flex-1">
            <Label htmlFor="branch-menu-search">Search</Label>
            <Input
              id="branch-menu-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Category, branch, or restaurant"
            />
          </div>
          <div className="flex items-center gap-2 pb-2">
            <Switch id="flagged-only" checked={flaggedOnly} onCheckedChange={setFlaggedOnly} />
            <Label htmlFor="flagged-only">Disabled only</Label>
          </div>
          <Button variant="outline" onClick={() => void loadCategories()}>
            Refresh
          </Button>
        </div>

        <p className="text-sm text-muted-foreground">
          {summary.total} categories · {summary.disabled} disabled by admin
        </p>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading categories…
            </div>
          ) : categories.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No categories found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="border-b bg-muted/40 text-left">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Restaurant / Branch</th>
                    <th className="px-4 py-3 font-semibold">Items</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((category) => (
                    <tr key={category.id} className="border-b last:border-0">
                      <td className="px-4 py-3">
                        <p className={category.is_disabled_by_admin ? "line-through text-muted-foreground" : "font-medium"}>
                          {category.name}
                        </p>
                        {category.is_platform ? (
                          <span className="text-xs text-orange-600">Platform-linked</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <p>{category.restaurant_name || "—"}</p>
                        <p className="text-xs text-muted-foreground">{category.branch_name || `Branch #${category.branch}`}</p>
                      </td>
                      <td className="px-4 py-3">
                        {(category.active_item_count ?? category.item_count ?? 0) > 0 ? (
                          <span>{category.active_item_count ?? category.item_count ?? 0} active</span>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {category.is_disabled_by_admin ? (
                          <div>
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                              Disabled
                            </span>
                            {category.disabled_reason ? (
                              <p className="mt-1 max-w-xs text-xs text-muted-foreground">{category.disabled_reason}</p>
                            ) : null}
                          </div>
                        ) : (
                          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {category.is_disabled_by_admin ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={togglingId === category.id}
                              onClick={() => void handleEnable(category)}
                            >
                              Enable
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={togglingId === category.id}
                              onClick={() => {
                                setDisableTarget(category);
                                setDisableReason("");
                              }}
                            >
                              Disable
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={
                              togglingId === category.id ||
                              (category.active_item_count ?? category.item_count ?? 0) > 0
                            }
                            title={
                              (category.active_item_count ?? category.item_count ?? 0) > 0
                                ? "Move or delete active menu items before unlinking"
                                : "Permanently remove this branch category link"
                            }
                            onClick={() => setUnlinkTarget(category)}
                          >
                            Unlink
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Dialog open={Boolean(disableTarget)} onOpenChange={(open) => !open && setDisableTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disable category</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Hide <strong>{disableTarget?.name}</strong> from this branch&apos;s public menu.
          </p>
          <div>
            <Label htmlFor="disable-reason">Reason (optional)</Label>
            <Input
              id="disable-reason"
              value={disableReason}
              onChange={(e) => setDisableReason(e.target.value)}
              placeholder="Policy violation, duplicate category, etc."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisableTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void confirmDisable()}>
              Disable category
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(unlinkTarget)} onOpenChange={(open) => !open && setUnlinkTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Unlink category from branch</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Permanently remove <strong>{unlinkTarget?.name}</strong> from{" "}
            {unlinkTarget?.restaurant_name || "this restaurant"} — {unlinkTarget?.branch_name || "branch"}.
            This deletes the branch MenuCategory row and is required before deleting the linked
            platform food category.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUnlinkTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void confirmUnlink()}>
              Unlink category
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
}
