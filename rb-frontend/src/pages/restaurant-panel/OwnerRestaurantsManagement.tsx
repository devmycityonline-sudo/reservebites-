import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Clock3,
  Crown,
  Loader2,
  MapPinned,
  Pencil,
  Plus,
  Star,
  Store,
  Trash2,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/ConfirmDialog';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
  deleteBranch,
  getBranches,
  getMyRestaurants,
  setPrimaryBranch,
  toggleBranchActive,
} from '@/services/restaurantService';
import type { Branch } from '@/types/restaurant';
import {
  DAYS,
  normalizeFlexibleOperatingHours,
} from '@/types/restaurantRegister';

const formatDaySlots = (branch: Branch) => {
  const hours = normalizeFlexibleOperatingHours(branch.operating_hours);
  const openDays = DAYS.filter((day) => hours[day.key].is_open && hours[day.key].slots.length > 0);
  if (!openDays.length) return 'Closed all week';

  return openDays
    .map((day) => {
      const slots = hours[day.key].slots.map((slot) => `${slot.open}–${slot.close}`).join(', ');
      return `${day.label}: ${slots}`;
    })
    .join(' · ');
};

const OwnerRestaurantsManagement = () => {
  const [loading, setLoading] = useState(true);
  const [restaurantId, setRestaurantId] = useState<number | null>(null);
  const [restaurantName, setRestaurantName] = useState('');
  const [branches, setBranches] = useState<Branch[]>([]);

  const loadBranches = useCallback(async (id: number) => {
    const restaurantBranches = await getBranches(id);
    setBranches(restaurantBranches);
    setRestaurantId(id);
  }, []);

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const list = await getMyRestaurants();
        if (!list.length) {
          toast.info('No restaurant found');
          return;
        }

        const restaurant = list[0];
        setRestaurantName(restaurant.name);
        await loadBranches(restaurant.id);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to load branches');
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [loadBranches]);

  const handleToggleActive = async (branch: Branch) => {
    if (!restaurantId) return;
    try {
      const updated = await toggleBranchActive(restaurantId, branch.id);
      setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      toast.success(updated.is_active ? 'Branch activated' : 'Branch deactivated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to toggle branch');
    }
  };

  const handleSetPrimary = async (branch: Branch) => {
    if (!restaurantId || branch.is_primary) return;
    try {
      const updated = await setPrimaryBranch(restaurantId, branch.id);
      setBranches((prev) =>
        prev.map((b) => ({ ...b, is_primary: b.id === updated.id })),
      );
      toast.success('Primary branch updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to set primary branch');
    }
  };

  const handleDeleteBranch = async (branch: Branch) => {
    if (!restaurantId || branch.is_primary) return;
    const ok = await confirmAction({
      title: `Delete branch "${branch.name}"?`,
      description: 'This branch and its linked data will be removed.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await deleteBranch(restaurantId, branch.id);
      setBranches((prev) => prev.filter((b) => b.id !== branch.id));
      toast.success('Branch deleted');
      await loadBranches(restaurantId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete branch');
    }
  };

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
        className="space-y-4 sm:space-y-6"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="flex flex-col gap-4 rounded-2xl border border-orange-100 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-orange-600">
              <Building2 className="h-3.5 w-3.5" /> Branch Hub
            </p>
            <h1 className="mt-2 text-xl font-bold text-slate-800 sm:text-2xl">Branch Management</h1>
            <p className="mt-1 text-sm text-slate-500">
              {restaurantName ? `${restaurantName} · ` : ''}
              Add and manage your outlet locations.
            </p>
          </div>
          {restaurantId ? (
            <Button className="w-full shrink-0 rounded-xl bg-orange-500 hover:bg-orange-600 sm:w-auto" asChild>
              <Link to="/restaurant-panel/branches/add">
                <Plus className="mr-2 h-4 w-4" /> Add Branch
              </Link>
            </Button>
          ) : null}
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm sm:rounded-3xl sm:p-5">
          <div className="mb-4">
            <h2 className="text-lg font-bold text-slate-800">Your branches</h2>
            <p className="text-sm text-slate-500">{branches.length} branches</p>
          </div>
          <BranchTable
            branches={branches}
            onToggle={handleToggleActive}
            onSetPrimary={handleSetPrimary}
            onDelete={handleDeleteBranch}
          />
        </div>
      </motion.div>
    </OwnerPanelLayout>
  );
};

type BranchTableProps = {
  branches: Branch[];
  onToggle: (branch: Branch) => void;
  onSetPrimary: (branch: Branch) => void;
  onDelete: (branch: Branch) => void;
};

const BranchTable = ({
  branches,
  onToggle,
  onSetPrimary,
  onDelete,
}: BranchTableProps) => {
  if (!branches.length) {
    return (
      <div className="py-8 text-center">
        <p className="text-sm text-slate-400">No branches yet</p>
        <Button className="mt-4 rounded-xl bg-orange-500 hover:bg-orange-600" asChild>
          <Link to="/restaurant-panel/branches/add">Add your first branch</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {branches.map((branch) => (
        <div
          key={branch.id}
          className="flex flex-col gap-4 rounded-xl border border-slate-100 p-4 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {branch.is_primary ? (
                <Crown className="h-4 w-4 shrink-0 text-amber-500" />
              ) : (
                <Store className="h-4 w-4 shrink-0 text-slate-400" />
              )}
              <p className="min-w-0 break-words font-semibold text-slate-800">{branch.name}</p>
              {branch.is_primary ? (
                <Badge className="bg-amber-100 text-amber-700">Primary</Badge>
              ) : null}
              {branch.is_warehouse ? (
                <Badge className="bg-violet-100 text-violet-700">Warehouse</Badge>
              ) : null}
            </div>
            <p className="flex items-start gap-1 text-sm text-slate-500">
              <MapPinned className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 break-words">
                {branch.city}, {branch.state} · {branch.phone || 'No phone'}
              </span>
            </p>
            <p className="flex items-start gap-1 text-xs text-slate-400">
              <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="line-clamp-2 sm:line-clamp-3" title={formatDaySlots(branch)}>
                {formatDaySlots(branch)}
              </span>
            </p>
          </div>

          <div
            className={cn(
              'flex w-full flex-col gap-2 sm:w-auto sm:min-w-[12rem] sm:items-stretch',
              'sm:flex-row sm:flex-wrap sm:items-center sm:justify-end',
            )}
          >
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2 sm:justify-start sm:py-1.5">
              <span className="text-xs text-slate-500">Active</span>
              <Switch checked={branch.is_active} onCheckedChange={() => onToggle(branch)} />
            </div>
            {!branch.is_primary && !branch.is_warehouse ? (
              <Button
                size="sm"
                variant="outline"
                className="w-full rounded-lg sm:w-auto"
                onClick={() => onSetPrimary(branch)}
              >
                <Star className="mr-1 h-3.5 w-3.5" /> Set primary
              </Button>
            ) : null}
            <Button size="sm" variant="outline" className="w-full rounded-lg sm:w-auto" asChild>
              <Link to={`/restaurant-panel/branches/${branch.id}/edit`}>
                <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
              </Link>
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="w-full rounded-lg text-red-600 hover:bg-red-50 sm:w-auto"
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
