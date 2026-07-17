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
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Purchasing</h1>
            <p className="text-sm text-slate-500">
              Requests, purchase orders, vendors, and received goods
            </p>
          </div>
          <Tabs value={tabValue} onValueChange={setTab} className="space-y-4">
            <TabsList className="h-auto flex-wrap rounded-xl bg-slate-100 p-1">
              <TabsTrigger value="requests" className="rounded-lg px-4 py-2">
                Requests
              </TabsTrigger>
              <TabsTrigger value="orders" className="rounded-lg px-4 py-2">
                Orders
              </TabsTrigger>
              <TabsTrigger value="vendors" className="rounded-lg px-4 py-2">
                Vendors
              </TabsTrigger>
              <TabsTrigger value="received" className="rounded-lg px-4 py-2">
                Received
              </TabsTrigger>
            </TabsList>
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
