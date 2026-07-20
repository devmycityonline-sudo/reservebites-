import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { PurchasingOrdersPanel } from './PurchaseOrdersPage';
import { PurchasingReceivedPanel } from './PoVarianceReportPage';
import { PurchasingRequestsPanel } from './PurchaseRequestsPage';
import { PurchasingVendorsPanel } from './VendorsPage';

const PURCHASING_TABS = ['requests', 'orders', 'vendors', 'received'] as const;
type PurchasingTab = (typeof PURCHASING_TABS)[number];

const PurchasingPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') || 'requests';
  const activeTab: PurchasingTab = PURCHASING_TABS.includes(tabParam as PurchasingTab)
    ? (tabParam as PurchasingTab)
    : 'requests';

  const tabValue = useMemo(() => activeTab, [activeTab]);

  const setTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'requests') {
      params.delete('tab');
    } else {
      params.set('tab', next);
    }
    if (next !== 'requests') {
      params.delete('status');
      params.delete('item');
    }
    setSearchParams(params, { replace: true });
  };

  return (
    <InventoryBranchGate moduleLabel="purchasing">
      <OwnerPanelLayout>
        <div className="space-y-3">
          <Tabs value={tabValue} onValueChange={setTab} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-lg font-semibold text-slate-900">Purchasing</h1>
              <TabsList className="h-9 flex-wrap rounded-lg bg-slate-100 p-0.5">
                <TabsTrigger value="requests" className="rounded-md px-3 py-1.5 text-sm">
                  Requests
                </TabsTrigger>
                <TabsTrigger value="orders" className="rounded-md px-3 py-1.5 text-sm">
                  Orders
                </TabsTrigger>
                <TabsTrigger value="vendors" className="rounded-md px-3 py-1.5 text-sm">
                  Vendors
                </TabsTrigger>
                <TabsTrigger value="received" className="rounded-md px-3 py-1.5 text-sm">
                  Received
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="requests" className="mt-0">
              <PurchasingRequestsPanel />
            </TabsContent>
            <TabsContent value="orders" className="mt-0">
              <PurchasingOrdersPanel />
            </TabsContent>
            <TabsContent value="vendors" className="mt-0">
              <PurchasingVendorsPanel />
            </TabsContent>
            <TabsContent value="received" className="mt-0">
              <PurchasingReceivedPanel />
            </TabsContent>
          </Tabs>
        </div>
      </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default PurchasingPage;
