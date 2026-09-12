import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import api from '@/lib/axios';
import { saasBillingApi, type Invoice, type InvoiceLine } from '@/services/saasBillingApi';

const money = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type InvoiceTotals = {
  lines: InvoiceLine[];
  subtotal: number;
  discount: number;
  gst: number;
  total: number;
};

/** Restaurant-wide invoice → the slice that belongs to one branch (GST/discount pro-rated). */
function branchTotals(invoice: Invoice, branchId: number | null): InvoiceTotals {
  const allSubtotal = Number(invoice.subtotal) || 0;
  const allDiscount = Number(invoice.discount_total) || 0;
  const allGst = Number(invoice.gst_amount) || 0;
  const allTotal = Number(invoice.grand_total) || 0;

  if (branchId == null) {
    return {
      lines: invoice.line_items,
      subtotal: allSubtotal,
      discount: allDiscount,
      gst: allGst,
      total: allTotal,
    };
  }

  const lines = invoice.line_items.filter((li) => li.branch === branchId);
  const subtotal = lines.reduce((s, li) => s + (Number(li.line_total) || 0), 0);
  const discount = lines.reduce((s, li) => s + (Number(li.discount_applied) || 0), 0);
  const netBase = allSubtotal - allDiscount;
  const share = netBase > 0 ? (subtotal - discount) / netBase : 0;
  const gst = allGst * share;
  const total = subtotal - discount + gst;
  return { lines, subtotal, discount, gst, total };
}

function statusTone(status: string): 'green' | 'amber' | 'slate' | 'red' {
  if (status === 'paid') return 'green';
  if (status === 'past_due' || status === 'open') return 'amber';
  if (status === 'void') return 'slate';
  return 'slate';
}

function statusLabel(status: string) {
  if (status === 'paid') return 'Paid';
  if (status === 'past_due') return 'Failed';
  if (status === 'open') return 'Due';
  return status;
}

const OwnerBillingHistory = () => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;
  const activeBranch = owner?.activeBranch ?? null;
  const [openId, setOpenId] = useState<number | null>(null);
  const [showAllBranches, setShowAllBranches] = useState(false);
  const qc = useQueryClient();

  const { data = [], isLoading } = useQuery({
    queryKey: ['saas-invoices', restaurantId],
    queryFn: () => saasBillingApi.listInvoices(restaurantId!),
    enabled: !!restaurantId,
  });

  const scopeBranchId = showAllBranches ? null : activeBranch?.id ?? null;

  // Only show invoices that have at least one line for the selected branch.
  const visibleInvoices = useMemo(() => {
    if (scopeBranchId == null) return data;
    return data.filter((inv) => inv.line_items.some((li) => li.branch === scopeBranchId));
  }, [data, scopeBranchId]);

  const downloadPdf = async (invoice: Invoice) => {
    if (!restaurantId) return;
    const url = saasBillingApi.invoicePrintUrl(restaurantId, invoice.id);
    const res = await api.get(url, { responseType: 'text', transformResponse: [(d) => d] });
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(String(res.data));
      w.document.close();
    }
  };

  const payMutation = useMutation({
    mutationFn: async (invoice: Invoice) => {
      if (!restaurantId) throw new Error('Missing restaurant');
      const existing = (invoice.razorpay_addon_payment_link || '').trim();
      if (existing) return existing;
      const updated = await saasBillingApi.ensureInvoicePaymentLink(restaurantId, invoice.id);
      const url = (updated.razorpay_addon_payment_link || '').trim();
      if (!url) throw new Error('Could not create a payment link.');
      return url;
    },
    onSuccess: (url) => {
      qc.invalidateQueries({ queryKey: ['saas-invoices', restaurantId] });
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not open payment'),
  });

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Billing</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Billing history</h1>
            <p className="mt-1 text-sm text-slate-500">
              {showAllBranches || !activeBranch
                ? 'Past bills, newest first. Tap one to see the branch-by-branch breakdown.'
                : `Charges for ${activeBranch.name}, newest first. Switch branch from the top bar.`}
            </p>
          </div>
          {activeBranch ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl"
              onClick={() => setShowAllBranches((v) => !v)}
            >
              {showAllBranches ? `Only ${activeBranch.name}` : 'Show all branches'}
            </Button>
          ) : null}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : visibleInvoices.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500">
            {data.length === 0
              ? 'No bills yet. They appear after your first paid cycle.'
              : activeBranch
                ? `No charges for ${activeBranch.name} yet.`
                : 'No bills for this branch yet.'}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleInvoices.map((invoice) => {
              const open = openId === invoice.id;
              const totals = branchTotals(invoice, scopeBranchId);
              const dateLabel = new Date(invoice.period_end || invoice.generated_at).toLocaleDateString(
                'en-IN',
                { day: 'numeric', month: 'short', year: 'numeric' },
              );
              return (
                <div key={invoice.id} className="rounded-2xl border border-slate-100 bg-white shadow-sm">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
                    onClick={() => setOpenId(open ? null : invoice.id)}
                  >
                    <div className="flex items-center gap-2">
                      {open ? (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      )}
                      <div>
                        <p className="font-semibold text-slate-900">{dateLabel}</p>
                        <p className="text-xs text-slate-500">
                          {invoice.billing_cycle === 'annual' ? 'Yearly' : 'Monthly'} cycle
                          {scopeBranchId != null && activeBranch ? ` · ${activeBranch.name}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusPill
                        label={statusLabel(invoice.status)}
                        tone={statusTone(invoice.status)}
                      />
                      <p className="text-lg font-bold tabular-nums text-slate-900">
                        {money(totals.total)}
                      </p>
                    </div>
                  </button>
                  {open ? (
                    <div className="border-t border-slate-100 px-5 py-4">
                      <ul className="space-y-2 text-sm">
                        {totals.lines.map((li) => (
                          <li key={li.id} className="flex justify-between gap-3">
                            <span className="text-slate-700">
                              {scopeBranchId == null && li.branch_name ? `${li.branch_name} · ` : ''}
                              {li.description}
                            </span>
                            <span className="shrink-0 font-medium tabular-nums">
                              {money(li.line_total)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-4 space-y-1 border-t border-slate-50 pt-3 text-sm text-slate-600">
                        <div className="flex justify-between">
                          <span>Subtotal</span>
                          <span className="tabular-nums">{money(totals.subtotal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Discount</span>
                          <span className="tabular-nums">−{money(totals.discount)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>GST</span>
                          <span className="tabular-nums">{money(totals.gst)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-slate-900">
                          <span>Total</span>
                          <span className="tabular-nums">{money(totals.total)}</span>
                        </div>
                        {scopeBranchId != null ? (
                          <p className="pt-1 text-xs text-slate-400">
                            This branch&apos;s share of the {money(invoice.grand_total)} restaurant
                            bill (GST pro-rated). Download PDF for the full invoice.
                          </p>
                        ) : null}
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {invoice.status === 'open' || invoice.status === 'past_due' ? (
                          <Button
                            size="sm"
                            className="rounded-xl bg-orange-500 hover:bg-orange-600"
                            disabled={payMutation.isPending}
                            onClick={() => payMutation.mutate(invoice)}
                          >
                            {payMutation.isPending ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : null}
                            Pay invoice
                          </Button>
                        ) : null}
                        <Button
                          variant="outline"
                          size="sm"
                          className="rounded-xl"
                          onClick={() => void downloadPdf(invoice)}
                        >
                          <Download className="mr-2 h-4 w-4" />
                          Download PDF
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerBillingHistory;
