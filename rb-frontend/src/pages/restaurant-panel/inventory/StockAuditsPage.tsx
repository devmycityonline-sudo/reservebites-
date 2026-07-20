import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ClipboardCheck, Plus } from 'lucide-react';
import { toast } from 'sonner';
import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import InventoryErrorState from '@/components/inventory/InventoryErrorState';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useBranchContext } from '@/hooks/useBranchContext';
import {
  invEmpty,
  invTable,
  invTableWrap,
  invTd,
  invTdNum,
  invTh,
  invThNum,
  invThead,
  posOrangeBtn,
} from '@/lib/inventoryUi';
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
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const loadAudits = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    setLoadError(false);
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
        setActiveAudit((prev) => (prev && prev.status === 'completed' ? prev : null));
        if (!open) setCounts({});
      }
    } catch (err) {
      setLoadError(true);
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
      setCounts(
        Object.fromEntries(
          completed.lines.map((line) => [line.inventory_item, line.counted_qty ?? line.system_qty]),
        ),
      );
      toast.success('Audit completed and variances posted');
      const rows = await listAudits(restaurantId, branchId!);
      setAudits(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not complete audit');
    } finally {
      setSaving(false);
    }
  };
  const openHistoryAudit = async (auditId: number) => {
    if (!restaurantId) return;
    try {
      const detail = await getAudit(restaurantId, auditId);
      setActiveAudit(detail);
      setCounts(
        Object.fromEntries(
          detail.lines.map((line) => [line.inventory_item, line.counted_qty ?? line.system_qty]),
        ),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open audit');
    }
  };
  const hasOpenAudit = Boolean(activeAudit && activeAudit.status !== 'completed');
  const viewingCompleted = Boolean(activeAudit && activeAudit.status === 'completed');
  return (
    <OwnerPanelLayout>
      <InventoryBranchGate>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-semibold text-slate-900">Stock Audit</h1>
            <Button
              size="sm"
              className={`h-8 ${posOrangeBtn}`}
              disabled={saving || hasOpenAudit}
              onClick={() => void handleStart()}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Start new audit
            </Button>
          </div>
          {loading || loadError ? (
            <InventoryErrorState
              loading={loading}
              message="Failed to load audits."
              onRetry={() => void loadAudits()}
            />
          ) : null}
          {!loading && !loadError && activeAudit ? (
            <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-semibold text-slate-800">Audit #{activeAudit.id}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500">{activeAudit.branch_name}</span>
                </div>
                <StatusPill
                  tone={viewingCompleted ? 'green' : 'amber'}
                  label={viewingCompleted ? 'Completed' : 'In progress'}
                />
              </div>
              <div className={invTableWrap}>
                <table className={invTable}>
                  <thead className={invThead}>
                    <tr>
                      <th className={invTh}>Item</th>
                      <th className={invThNum}>System</th>
                      <th className={invThNum}>{viewingCompleted ? 'Counted' : 'Count'}</th>
                      <th className={invThNum}>Variance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeAudit.lines.map((line) => {
                      const countedRaw = viewingCompleted
                        ? line.counted_qty ?? line.system_qty
                        : counts[line.inventory_item] ?? '';
                      const countedNum = Number(countedRaw);
                      const variance = Number.isFinite(countedNum)
                        ? countedNum - Number(line.system_qty)
                        : 0;
                      return (
                        <tr key={line.id} className="hover:bg-slate-50/80">
                          <td className={`${invTd} font-medium`}>{line.inventory_item_name}</td>
                          <td className={`${invTdNum} text-slate-600`}>
                            {line.system_qty} {line.inventory_item_unit}
                          </td>
                          <td className={invTdNum}>
                            {viewingCompleted ? (
                              <span>
                                {line.counted_qty ?? '—'} {line.inventory_item_unit}
                              </span>
                            ) : (
                              <Input
                                type="number"
                                inputMode="decimal"
                                className="ml-auto h-8 w-24 rounded-md text-sm"
                                value={counts[line.inventory_item] ?? ''}
                                onChange={(e) =>
                                  setCounts((prev) => ({
                                    ...prev,
                                    [line.inventory_item]: e.target.value,
                                  }))
                                }
                              />
                            )}
                          </td>
                          <td
                            className={`${invTdNum} font-medium ${
                              variance === 0
                                ? 'text-slate-500'
                                : variance > 0
                                  ? 'text-green-700'
                                  : 'text-red-600'
                            }`}
                          >
                            {variance > 0 ? '+' : ''}
                            {Number.isFinite(variance) ? variance : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!viewingCompleted && variancePreview.length > 0 ? (
                <div className="rounded-md border border-amber-100 bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
                  <p className="font-semibold">Variance summary</p>
                  <ul className="mt-0.5 space-y-0.5">
                    {variancePreview.map(({ line, variance }) => (
                      <li key={line.id}>
                        {line.inventory_item_name}: {variance > 0 ? '+' : ''}
                        {variance} {line.inventory_item_unit}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {!viewingCompleted ? (
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8"
                    disabled={saving}
                    onClick={() => void handleSaveCounts()}
                  >
                    Save counts
                  </Button>
                  <Button
                    size="sm"
                    className={`h-8 ${posOrangeBtn}`}
                    disabled={saving}
                    onClick={() => void handleComplete()}
                  >
                    <ClipboardCheck className="mr-1 h-3.5 w-3.5" />
                    Complete audit
                  </Button>
                </div>
              ) : (
                <Button variant="outline" size="sm" className="h-8" onClick={() => setActiveAudit(null)}>
                  Close detail
                </Button>
              )}
            </section>
          ) : null}
          {!loading && !loadError && !activeAudit ? (
            <p className={`${invEmpty} rounded-lg border border-dashed border-slate-200 bg-white`}>
              No open audit. Start a new audit to count stock, or open a completed audit from history.
            </p>
          ) : null}
          {!loading && !loadError ? (
            <section className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Audit history
              </p>
              {audits.length === 0 ? (
                <p className={`${invEmpty} rounded-lg border border-slate-200 bg-white`}>
                  No audits yet for this branch.
                </p>
              ) : (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {audits.map((audit) => (
                    <button
                      key={audit.id}
                      type="button"
                      className="flex w-full items-center justify-between gap-2 border-b border-slate-50 px-2 py-1.5 text-left last:border-0 hover:bg-slate-50"
                      onClick={() => void openHistoryAudit(audit.id)}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">
                          Audit #{audit.id}
                          <span className="ml-1.5 font-normal text-slate-400">
                            {format(new Date(audit.started_at), 'dd MMM yyyy, HH:mm')}
                          </span>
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
          ) : null}
        </div>
      </InventoryBranchGate>
    </OwnerPanelLayout>
  );
};
export default StockAuditsPage;
