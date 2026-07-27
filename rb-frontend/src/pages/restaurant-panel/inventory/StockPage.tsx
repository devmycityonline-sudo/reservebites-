import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

import InventoryBranchGate from '@/components/inventory/InventoryBranchGate';
import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { StockHistoryPanel } from './TransactionHistoryPage';
import { StockItemsPanel } from './InventoryItemsPage';
import { StockOverviewPanel } from './InventoryDashboard';

const STOCK_TABS = ['overview', 'items', 'history'] as const;
type StockTab = (typeof STOCK_TABS)[number];

const StockPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') || 'overview';
  const activeTab: StockTab = STOCK_TABS.includes(tabParam as StockTab)
    ? (tabParam as StockTab)
    : 'overview';

  const tabValue = useMemo(() => activeTab, [activeTab]);

  const setTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'overview') {
      params.delete('tab');
    } else {
      params.set('tab', next);
    }
    if (next !== 'items') {
      params.delete('low_stock');
    }
    setSearchParams(params, { replace: true });
  };

  return (
    <InventoryBranchGate moduleLabel="stock">
      <OwnerPanelLayout>
        <div className="space-y-3">
          <Tabs value={tabValue} onValueChange={setTab} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-lg font-semibold text-slate-900">Stock</h1>
              <TabsList className="h-9 rounded-lg bg-slate-100 p-0.5">
                <TabsTrigger value="overview" className="rounded-md px-3 py-1.5 text-sm">
                  Overview
                </TabsTrigger>
                <TabsTrigger value="items" className="rounded-md px-3 py-1.5 text-sm">
                  Items
                </TabsTrigger>
                <TabsTrigger value="history" className="rounded-md px-3 py-1.5 text-sm">
                  History
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="overview" className="mt-0">
              <StockOverviewPanel />
            </TabsContent>
            <TabsContent value="items" className="mt-0">
              <StockItemsPanel />
            </TabsContent>
            <TabsContent value="history" className="mt-0">
              <StockHistoryPanel />
            </TabsContent>
          </Tabs>
        </div>
      </OwnerPanelLayout>
    </InventoryBranchGate>
  );
};

export default StockPage;
