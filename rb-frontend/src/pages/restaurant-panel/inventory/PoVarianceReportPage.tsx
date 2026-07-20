import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import InventoryErrorState from '@/components/inventory/InventoryErrorState';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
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
  invToolbar,
} from '@/lib/inventoryUi';
import { exportPoVarianceCsv, getPoVarianceReport } from '@/services/inventoryApi';
import type { POStatus, POVarianceRow } from '@/types/inventory';
const poTone = (status: POStatus) => {
  if (status === 'received') return 'green';
  if (status === 'partially_received') return 'amber';
  if (status === 'cancelled') return 'red';
  if (status === 'sent') return 'blue';
  return 'slate';
};
type FlatVarianceRow = {
  key: string;
  purchase_order_id: number;
  vendor_name: string;
  status: POStatus;
  inventory_item_name: string;
  ordered_qty: string;
  grn_received_qty: string;
  grn_rejected_qty: string;
  pending_qty: string;
};
/** Received tab content for Purchasing page. */
export const PurchasingReceivedPanel = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [rows, setRows] = useState<POVarianceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    setLoadError(false);
    try {
      setRows(await getPoVarianceReport(restaurantId, branchId));
    } catch {
      setLoadError(true);
      toast.error('Failed to load variance report');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);
  useEffect(() => {
    void load();
  }, [load]);
  const flatRows = useMemo<FlatVarianceRow[]>(
    () =>
      rows.flatMap((po) =>
        po.lines.map((line) => ({
          key: `${po.purchase_order_id}-${line.po_line_id}`,
          purchase_order_id: po.purchase_order_id,
          vendor_name: po.vendor_name,
          status: po.status,
          inventory_item_name: line.inventory_item_name,
          ordered_qty: line.ordered_qty,
          grn_received_qty: line.grn_received_qty,
          grn_rejected_qty: line.grn_rejected_qty,
          pending_qty: line.pending_qty,
        })),
      ),
    [rows],
  );
  const handleExport = async () => {
    if (!restaurantId || !branchId) return;
    setExporting(true);
    try {
      const response = await exportPoVarianceCsv(restaurantId, branchId);
      const blob = new Blob([response.data], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'po_grn_variance.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Export failed');
    } finally {
      setExporting(false);
    }
  };
  return (
    <div className="space-y-2">
      <div className={invToolbar}>
        <p className="text-xs text-slate-500">Ordered vs received quantities per PO line</p>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto h-8"
          onClick={() => void handleExport()}
          disabled={exporting || loading || loadError || flatRows.length === 0}
        >
          <Download className="mr-1.5 h-3.5 w-3.5" />
          {exporting ? 'Exporting…' : 'Export CSV'}
        </Button>
      </div>
      {loading || loadError ? (
        <InventoryErrorState
          loading={loading}
          message="Failed to load variance report."
          onRetry={() => void load()}
        />
      ) : flatRows.length === 0 ? (
        <p className={`${invEmpty} rounded-lg border border-slate-200 bg-white`}>
          No purchase orders to report on.
        </p>
      ) : (
        <div className={invTableWrap}>
          <table className={`${invTable} min-w-[640px]`}>
            <thead className={invThead}>
              <tr>
                <th className={invTh}>PO</th>
                <th className={invTh}>Vendor</th>
                <th className={invTh}>Status</th>
                <th className={invTh}>Item</th>
                <th className={invThNum}>Ordered</th>
                <th className={invThNum}>Received</th>
                <th className={invThNum}>Rejected</th>
                <th className={invThNum}>Pending</th>
              </tr>
            </thead>
            <tbody>
              {flatRows.map((row) => (
                <tr key={row.key} className="hover:bg-slate-50/80">
                  <td className={`${invTd} font-medium whitespace-nowrap`}>#{row.purchase_order_id}</td>
                  <td className={`${invTd} text-slate-600`}>{row.vendor_name}</td>
                  <td className={invTd}>
                    <StatusPill tone={poTone(row.status)} label={row.status.replace(/_/g, ' ')} />
                  </td>
                  <td className={invTd}>{row.inventory_item_name}</td>
                  <td className={invTdNum}>{row.ordered_qty}</td>
                  <td className={invTdNum}>{row.grn_received_qty}</td>
                  <td className={invTdNum}>{row.grn_rejected_qty}</td>
                  <td className={invTdNum}>{row.pending_qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
export default PurchasingReceivedPanel;
