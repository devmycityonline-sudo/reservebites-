import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ClipboardCheck, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useBranchContext } from '@/hooks/useBranchContext';
import {
  completeAudit,
  getAudit,
  listAudits,
  startAudit,
  updateAuditLines,
} from '@/services/inventoryApi';
import type { StockAudit, StockAuditLine } from '@/types/inventory';

const StockAuditsPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [audits, setAudits] = useState<StockAudit[]>([]);
  const [activeAudit, setActiveAudit] = useState<StockAudit | null>(null);
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAudits = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    try {
      const rows = await listAudits(restaurantId, branchId);
      setAudits(rows);
      const open = rows.find((row) => row.status !== 'completed');
      if (open) {
        const detail = await getAudit(restaurantId, open.id);
        setActiveAudit(detail);
        setCounts(
          Object.fromEntries(
            detail.lines.map((line) => [line.inventory_item, line.counted_qty ?? line.system_qty]),
          ),
        );
      } else {
        setActiveAudit(null);
        setCounts({});
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load audits');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    void loadAudits();
  }, [loadAudits]);

  const variancePreview = useMemo(() => {
    if (!activeAudit) return [];
    return activeAudit.lines
      .map((line) => {
        const counted = counts[line.inventory_item];
        if (counted == null || counted === '') return null;
        const variance = Number(counted) - Number(line.system_qty);
        if (!Number.isFinite(variance) || variance === 0) return null;
        return { line, variance };
      })
      .filter(Boolean) as Array<{ line: StockAuditLine; variance: number }>;
  }, [activeAudit, counts]);

  const handleStart = async () => {
    if (!restaurantId || !branchId) return;
    setSaving(true);
    try {
      const audit = await startAudit(restaurantId, branchId);
      setActiveAudit(audit);
      setCounts(
        Object.fromEntries(audit.lines.map((line) => [line.inventory_item, line.system_qty])),
      );
      toast.success('Stock audit started');
      await loadAudits();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start audit');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCounts = async () => {
    if (!restaurantId || !activeAudit) return;
    setSaving(true);
    try {
      const lines = activeAudit.lines.map((line) => ({
        inventory_item_id: line.inventory_item,
        counted_qty: counts[line.inventory_item] ?? line.system_qty,
      }));
      const updated = await updateAuditLines(restaurantId, activeAudit.id, lines);
      setActiveAudit(updated);
      toast.success('Counts saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save counts');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    if (!restaurantId || !activeAudit) return;
    setSaving(true);
    try {
      await handleSaveCounts();
      const completed = await completeAudit(restaurantId, activeAudit.id);
      setActiveAudit(completed);
      toast.success('Audit completed and variances posted');
      await loadAudits();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not complete audit');
    } finally {
      setSaving(false);
    }
  };

  return (
    <OwnerPanelLayout>
      <InventoryBranchGate>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Stock Audit</h1>
              <p className="text-sm text-slate-500">Physical count with automatic variance adjustments.</p>
            </div>
            <Button className="rounded-xl" disabled={saving || Boolean(activeAudit && activeAudit.status !== 'completed')} onClick={() => void handleStart()}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
              Start new audit
            </Button>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : activeAudit && activeAudit.status !== 'completed' ? (
            <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-800">Audit #{activeAudit.id}</p>
                  <p className="text-sm text-slate-500">{activeAudit.branch_name}</p>
                </div>
                <StatusPill tone="amber" label="In progress" />
              </div>

              <div className="space-y-3">
                {activeAudit.lines.map((line) => (
                  <div key={line.id} className="rounded-2xl border border-slate-100 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-800">{line.inventory_item_name}</p>
                        <p className="text-sm text-slate-500">System: {line.system_qty} {line.inventory_item_unit}</p>
                      </div>
                      <Input
                        type="number"
                        inputMode="decimal"
                        className="h-12 w-36 rounded-xl text-lg"
                        value={counts[line.inventory_item] ?? ''}
                        onChange={(e) =>
                          setCounts((prev) => ({ ...prev, [line.inventory_item]: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>

              {variancePreview.length > 0 ? (
                <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="font-semibold">Variance summary</p>
                  <ul className="mt-2 space-y-1">
                    {variancePreview.map(({ line, variance }) => (
                      <li key={line.id}>
                        {line.inventory_item_name}: {variance > 0 ? '+' : ''}
                        {variance} {line.inventory_item_unit}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="rounded-xl" disabled={saving} onClick={() => void handleSaveCounts()}>
                  Save counts
                </Button>
                <Button className="rounded-xl" disabled={saving} onClick={() => void handleComplete()}>
                  <ClipboardCheck className="mr-2 h-4 w-4" />
                  Complete audit
                </Button>
              </div>
            </section>
          ) : null}

          <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-800">Audit history</h2>
            {audits.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No audits yet for this branch.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {audits.map((audit) => (
                  <button
                    key={audit.id}
                    type="button"
                    className="flex w-full items-center justify-between rounded-xl border border-slate-100 px-4 py-3 text-left hover:bg-slate-50"
                    onClick={() => void getAudit(restaurantId!, audit.id).then(setActiveAudit)}
                  >
                    <div>
                      <p className="font-medium text-slate-800">Audit #{audit.id}</p>
                      <p className="text-xs text-slate-500">
                        {format(new Date(audit.started_at), 'dd MMM yyyy, HH:mm')}
                      </p>
                    </div>
                    <StatusPill
                      tone={audit.status === 'completed' ? 'green' : 'amber'}
                      label={audit.status.replace('_', ' ')}
                    />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </InventoryBranchGate>
    </OwnerPanelLayout>
  );
};

export default StockAuditsPage;
