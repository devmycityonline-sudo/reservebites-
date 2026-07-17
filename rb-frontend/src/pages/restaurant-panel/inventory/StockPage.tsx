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
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Stock</h1>
            <p className="text-sm text-slate-500">Overview, items, and movement history</p>
          </div>
          <Tabs value={tabValue} onValueChange={setTab} className="space-y-4">
            <TabsList className="h-auto flex-wrap rounded-xl bg-slate-100 p-1">
              <TabsTrigger value="overview" className="rounded-lg px-4 py-2">
                Overview
              </TabsTrigger>
              <TabsTrigger value="items" className="rounded-lg px-4 py-2">
                Items
              </TabsTrigger>
              <TabsTrigger value="history" className="rounded-lg px-4 py-2">
                History
              </TabsTrigger>
            </TabsList>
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
