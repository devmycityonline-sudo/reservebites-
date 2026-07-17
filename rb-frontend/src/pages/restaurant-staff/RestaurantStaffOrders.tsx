import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Loader2, Search } from 'lucide-react';

import { AppPageTransition, RestaurantPanelLayout } from '@/components/panel/AppPanelLayout';
import { StaffBranchBlockingView } from '@/components/staff/StaffBranchGate';
import StatusPill from '@/components/panel/StatusPill';
import { Input } from '@/components/ui/input';
import { useStaffBranchIds } from '@/hooks/useStaffBranchContext';
import { useStaffPanelProps } from '@/hooks/useStaffPanelProps';
import { useRegisterPanelPageSearch } from '@/context/PanelPageSearchContext';
import { staffOrdersApi } from '@/services/staffOrdersApi';

const RestaurantStaffOrders = () => {
  const panel = useStaffPanelProps('Order History');
  const { ctx, restaurantId, branchId, isReady } = useStaffBranchIds();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  useRegisterPanelPageSearch({
    placeholder: 'Search order #, customer…',
    value: search,
    onChange: setSearch,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['staff-orders', restaurantId, branchId, search, status],
    queryFn: () =>
      staffOrdersApi.list(restaurantId!, branchId!, {
        search: search.trim() || undefined,
        status: status || undefined,
        page: 1,
        page_size: 50,
      }),
    enabled: isReady && Boolean(restaurantId && branchId),
  });

  const orders = useMemo(() => data?.results ?? [], [data]);

  if (!isReady) {
    return (
      <RestaurantPanelLayout {...panel}>
        <AppPageTransition>
          <StaffBranchBlockingView context={ctx} />
        </AppPageTransition>
      </RestaurantPanelLayout>
    );
  }

  return (
    <RestaurantPanelLayout {...panel}>
      <AppPageTransition>
        <div className="space-y-6">
          <section className="rounded-3xl border border-orange-100/70 bg-white p-5 shadow-xl shadow-slate-200/45">
            <h1 className="text-2xl font-semibold text-slate-900">Order History</h1>
            <p className="mt-1 text-sm text-slate-500">
              All branch orders — takeaway, dine-in, drive-through, and delivery.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  className="rounded-xl pl-9"
                  placeholder="Search order #, customer..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="pending">Pending</option>
                <option value="accepted">Accepted</option>
                <option value="preparing">Preparing</option>
                <option value="ready">Ready</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </section>

          {isLoading ? (
            <div className="flex min-h-[40vh] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500">
              {status || search.trim() ? (
                <>
                  <p>
                    No orders match
                    {status ? (
                      <>
                        {' '}
                        status <span className="font-medium text-slate-700">{status}</span>
                      </>
                    ) : null}
                    {search.trim() ? (
                      <>
                        {status ? ' and' : ''} search{' '}
                        <span className="font-medium text-slate-700">“{search.trim()}”</span>
                      </>
                    ) : null}
                    .
                  </p>
                  <button
                    type="button"
                    className="mt-3 text-sm font-medium text-orange-600 hover:underline"
                    onClick={() => {
                      setStatus('');
                      setSearch('');
                    }}
                  >
                    Clear filters
                  </button>
                </>
              ) : (
                <p>No orders found for this branch.</p>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Placed</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id} className="border-b border-slate-50 last:border-0">
                      <td className="px-4 py-3 font-medium text-slate-900">#{order.order_number}</td>
                      <td className="px-4 py-3 capitalize text-slate-600">
                        {(order.service_type || '—').replace(/_/g, ' ')}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {order.customer_name || 'Guest'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={order.status} />
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">₹{order.total_amount}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {order.created_at ? format(new Date(order.created_at), 'dd MMM, HH:mm') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </AppPageTransition>
    </RestaurantPanelLayout>
  );
};

export default RestaurantStaffOrders;
