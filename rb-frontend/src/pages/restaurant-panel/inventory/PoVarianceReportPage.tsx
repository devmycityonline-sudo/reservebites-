import { useCallback, useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { useBranchContext } from '@/hooks/useBranchContext';
import { exportPoVarianceCsv, getPoVarianceReport } from '@/services/inventoryApi';
import type { POStatus, POVarianceRow } from '@/types/inventory';

const poTone = (status: POStatus) => {
  if (status === 'received') return 'green';
  if (status === 'partially_received') return 'amber';
  if (status === 'cancelled') return 'red';
  if (status === 'sent') return 'blue';
  return 'gray';
};

const PoVarianceReportPage = () => {
  const { restaurantId, branchId } = useBranchContext();
  const [rows, setRows] = useState<POVarianceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId || !branchId) return;
    setLoading(true);
    try {
      setRows(await getPoVarianceReport(restaurantId, branchId));
    } catch {
      toast.error('Failed to load variance report');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchId]);

  useEffect(() => {
    void load();
  }, [load]);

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
    <InventoryBranchGate moduleLabel="PO variance report">
      <OwnerPanelLayout>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">PO vs GRN variance</h1>
              <p className="text-sm text-slate-500">Ordered, received, rejected, and pending quantities per PO</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link to="/restaurant-panel/inventory/purchase-orders">Back to POs</Link>
              </Button>
              <Button variant="outline" onClick={() => void handleExport()} disabled={exporting}>
                <Download className="mr-2 h-4 w-4" />
                {exporting ? 'Exporting…' : 'Export CSV'}
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : rows.length === 0 ? (
            <p className="text-sm text-slate-500">No purchase orders to report on.</p>
          ) : (
            <div className="space-y-4">
              {rows.map((po) => (
                <div key={po.purchase_order_id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                    <div>
                      <p className="font-medium text-slate-900">
                        PO #{po.purchase_order_id} · {po.vendor_name}
                      </p>
                      <p className="text-xs text-slate-500">{po.branch_name}</p>
                    </div>
                    <StatusPill tone={poTone(po.status)} label={po.status.replace(/_/g, ' ')} />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-2">Item</th>
                          <th className="px-4 py-2">Ordered</th>
                          <th className="px-4 py-2">Received</th>
                          <th className="px-4 py-2">Rejected</th>
                          <th className="px-4 py-2">Pending</th>
                        </tr>
                      </thead>
                      <tbody>
                        {po.lines.map((line) => (
                          <tr key={line.po_line_id} className="border-t border-slate-100">
                            <td className="px-4 py-2">{line.inventory_item_name}</td>
                            <td className="px-4 py-2">{line.ordered_qty}</td>
                            <td className="px-4 py-2">{line.grn_received_qty}</td>
                            <td className="px-4 py-2">{line.grn_rejected_qty}</td>
                            <td className="px-4 py-2">{line.pending_qty}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default PoVarianceReportPage;
