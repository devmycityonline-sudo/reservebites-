import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Download, Loader2 } from 'lucide-react';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import api from '@/lib/axios';
import { saasBillingApi, type Invoice } from '@/services/saasBillingApi';

const money = (v: string | number) =>
  `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
  const [openId, setOpenId] = useState<number | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ['saas-invoices', restaurantId],
    queryFn: () => saasBillingApi.listInvoices(restaurantId!),
    enabled: !!restaurantId,
  });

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

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Billing</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Billing history</h1>
          <p className="mt-1 text-sm text-slate-500">
            Past bills, newest first. Tap one to see the branch-by-branch breakdown.
          </p>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : data.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500">
            No bills yet. They appear after your first paid cycle.
          </div>
        ) : (
          <div className="space-y-3">
            {data.map((invoice) => {
              const open = openId === invoice.id;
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
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusPill
                        label={statusLabel(invoice.status)}
                        tone={statusTone(invoice.status)}
                      />
                      <p className="text-lg font-bold tabular-nums text-slate-900">
                        {money(invoice.grand_total)}
                      </p>
                    </div>
                  </button>
                  {open ? (
                    <div className="border-t border-slate-100 px-5 py-4">
                      <ul className="space-y-2 text-sm">
                        {invoice.line_items.map((li) => (
                          <li key={li.id} className="flex justify-between gap-3">
                            <span className="text-slate-700">
                              {li.branch_name ? `${li.branch_name} · ` : ''}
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
                          <span className="tabular-nums">{money(invoice.subtotal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Discount</span>
                          <span className="tabular-nums">−{money(invoice.discount_total)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>GST</span>
                          <span className="tabular-nums">{money(invoice.gst_amount)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-slate-900">
                          <span>Total</span>
                          <span className="tabular-nums">{money(invoice.grand_total)}</span>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4 rounded-xl"
                        onClick={() => void downloadPdf(invoice)}
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Download PDF
                      </Button>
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
