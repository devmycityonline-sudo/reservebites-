import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Building2, IndianRupee, Loader2, Monitor, Store } from "lucide-react";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import {
  deviceProvisioningApi,
  type BranchDeviceAllocationRow,
} from "@/services/deviceProvisioningApi";

const formatRupee = (value: string | number) =>
  `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function formatBranchCostLines(branch: BranchDeviceAllocationRow): string[] {
  const lines: string[] = [];
  const outletFee = Number(branch.outlet_fee);
  if (outletFee > 0) {
    lines.push(`${formatRupee(outletFee)} outlet`);
  }
  const extraKiosk = Number(branch.extra_kiosk_cost);
  if (extraKiosk > 0) {
    lines.push(`${formatRupee(extraKiosk)} extra kiosk`);
  }
  const extraPos = Number(branch.extra_pos_cost);
  if (extraPos > 0) {
    lines.push(`${formatRupee(extraPos)} extra POS`);
  }
  const extraKds = Number(branch.extra_kds_cost);
  if (extraKds > 0) {
    lines.push(`${formatRupee(extraKds)} extra KDS`);
  }
  if (lines.length === 0) {
    lines.push(formatRupee(0));
  }
  return lines;
}

const AdminDeviceAllocations = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["admin-device-allocations"],
    queryFn: () => deviceProvisioningApi.listAdminAllocations(),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const pricingQuery = useQuery({
    queryKey: ["admin-device-pricing"],
    queryFn: () => deviceProvisioningApi.getAdminPricing(),
    staleTime: 0,
  });

  const kpis = useMemo(() => {
    const rows = data ?? [];
    return {
      restaurants: rows.length,
      branches: rows.reduce((sum, row) => sum + row.branch_count, 0),
      mrr: rows.reduce((sum, row) => sum + row.monthly_cost_total, 0),
    };
  }, [data]);

  if (isLoading) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  if (isError) {
    return (
      <AdminPanelLayout>
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-700">
          Unable to load device allocations.
        </div>
      </AdminPanelLayout>
    );
  }

  const rows = data ?? [];
  const pricingNotConfigured = pricingQuery.data && !pricingQuery.data.is_configured;

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Platform</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Outlet device allocations</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Restaurants, branches, provisioned kiosk/POS/KDS quantities, and estimated monthly SaaS
            cost per outlet.
          </p>
        </div>

        {pricingNotConfigured ? (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Pricing not configured</p>
              <p className="mt-0.5 text-amber-800">
                All costs showing ₹0 until you set per-outlet and add-on prices in Settings.
              </p>
            </div>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="mb-2 flex items-center justify-between text-slate-500">
              <span className="text-sm font-medium">Total restaurants</span>
              <Building2 className="h-5 w-5 text-orange-500" />
            </div>
            <p className="text-3xl font-bold text-slate-900">{kpis.restaurants}</p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="mb-2 flex items-center justify-between text-slate-500">
              <span className="text-sm font-medium">Total branches</span>
              <Store className="h-5 w-5 text-orange-500" />
            </div>
            <p className="text-3xl font-bold text-slate-900">{kpis.branches}</p>
          </div>
          <div className="rounded-2xl border border-orange-100 bg-orange-50/30 p-5 shadow-sm">
            <div className="mb-2 flex items-center justify-between text-slate-500">
              <span className="text-sm font-medium">Total MRR</span>
              <IndianRupee className="h-5 w-5 text-orange-600" />
            </div>
            <p className="text-3xl font-bold text-orange-600">{formatRupee(kpis.mrr)}</p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="border-b bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-4">Restaurant</th>
                <th className="px-5 py-4">Outlets (declared)</th>
                <th className="px-5 py-4">Branch</th>
                <th className="px-5 py-4">Kiosk</th>
                <th className="px-5 py-4">POS</th>
                <th className="px-5 py-4">KDS</th>
                <th className="px-5 py-4">Branch cost / mo</th>
                <th className="px-5 py-4">Restaurant total / mo</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-slate-500">
                    No active restaurants found.
                  </td>
                </tr>
              ) : (
                rows.flatMap((restaurant) =>
                  restaurant.branches.length === 0
                    ? [
                        <tr key={`r-${restaurant.restaurant_id}`} className="border-b border-slate-100">
                          <td className="px-5 py-5 font-medium text-slate-900">
                            {restaurant.restaurant_name}
                          </td>
                          <td className="px-5 py-5">{restaurant.number_of_outlets}</td>
                          <td colSpan={6} className="px-5 py-5 text-slate-500">
                            No branches
                          </td>
                        </tr>,
                      ]
                    : restaurant.branches.map((branch, index) => {
                        const costLines = formatBranchCostLines(branch);
                        const isLastBranch = index === restaurant.branches.length - 1;
                        return (
                          <tr
                            key={branch.branch_id}
                            className={`border-b border-slate-100 ${isLastBranch ? "border-b-2 border-slate-200" : ""}`}
                          >
                            {index === 0 ? (
                              <>
                                <td
                                  className="px-5 py-5 font-medium text-slate-900 align-top"
                                  rowSpan={restaurant.branches.length}
                                >
                                  {restaurant.restaurant_name}
                                </td>
                                <td
                                  className="px-5 py-5 align-top text-slate-600"
                                  rowSpan={restaurant.branches.length}
                                >
                                  {restaurant.number_of_outlets}
                                </td>
                              </>
                            ) : null}
                            <td className="px-5 py-5">
                              <span className="font-medium text-slate-800">{branch.branch_name}</span>
                              {branch.is_primary ? (
                                <span className="ml-2 text-xs font-medium text-orange-600">
                                  Primary
                                </span>
                              ) : null}
                            </td>
                            <td className="px-5 py-5 tabular-nums">{branch.kiosk_qty}</td>
                            <td className="px-5 py-5 tabular-nums">{branch.pos_qty}</td>
                            <td className="px-5 py-5 tabular-nums">{branch.kds_qty}</td>
                            <td className="px-5 py-5">
                              <div className="space-y-1">
                                {costLines.map((line) => (
                                  <p key={line} className="text-slate-700">
                                    {line}
                                  </p>
                                ))}
                                <p className="pt-1 font-semibold text-slate-900">
                                  {formatRupee(branch.monthly_cost)}
                                </p>
                              </div>
                            </td>
                            {index === 0 ? (
                              <td
                                className="bg-orange-50/60 px-5 py-5 align-top font-bold text-orange-700"
                                rowSpan={restaurant.branches.length}
                              >
                                {formatRupee(restaurant.monthly_cost_total)}
                              </td>
                            ) : null}
                          </tr>
                        );
                      }),
                )
              )}
            </tbody>
          </table>
        </div>

        <p className="flex items-center gap-2 text-xs text-slate-500">
          <Monitor className="h-4 w-4 text-orange-500" />
          Costs use per-outlet fee plus extra-device add-ons from Superadmin pricing. Billing is
          tracked only — no invoices yet.
        </p>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminDeviceAllocations;
