import type { TakeawayOrder } from '@/types/order';
import type { BillPayment, PosBill } from '@/types/pos';

type PaymentLine = {
  method: string;
  amount: string;
};

export function printPosBillReceipt(
  order: TakeawayOrder,
  bill: PosBill,
  payments: BillPayment[],
  branchName?: string | null,
) {
  const rows = order.items
    .map((item) => {
      const hsn = item.hsn_sac_code ? ` <span style="color:#666">HSN ${item.hsn_sac_code}</span>` : '';
      const taxBits = [
        item.cgst_amount && Number(item.cgst_amount) > 0 ? `CGST ₹${Number(item.cgst_amount).toFixed(2)}` : '',
        item.sgst_amount && Number(item.sgst_amount) > 0 ? `SGST ₹${Number(item.sgst_amount).toFixed(2)}` : '',
        item.igst_amount && Number(item.igst_amount) > 0 ? `IGST ₹${Number(item.igst_amount).toFixed(2)}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `<tr>
          <td>${item.quantity}×</td>
          <td>${item.menu_item_name}${item.variant_name ? ` — ${item.variant_name}` : ''}${hsn}
            ${taxBits ? `<div style="font-size:10px;color:#555">Taxable ₹${Number(item.taxable_value ?? item.item_total).toFixed(2)} · ${taxBits}</div>` : ''}
          </td>
          <td align="right">₹${Number(item.item_total).toLocaleString('en-IN')}</td>
        </tr>`;
    })
    .join('');

  const deliveryFee = Number(bill.delivery_fee ?? 0);
  const paymentLines: PaymentLine[] = payments.map((p) => ({
    method: p.method.toUpperCase(),
    amount: p.amount,
  }));

  const paymentRows = paymentLines
    .map(
      (line) =>
        `<tr><td>${line.method}</td><td align="right">₹${Number(line.amount).toLocaleString('en-IN')}</td></tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <title>Receipt ${order.order_number}</title>
  <style>
    body { font-family: 'Courier New', monospace; font-size: 12px; padding: 16px; max-width: 340px; margin: 0 auto; }
    h1 { font-size: 16px; margin: 0 0 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    td { padding: 3px 0; vertical-align: top; }
    .divider { border-top: 1px dashed #999; margin: 10px 0; }
    .total { font-weight: bold; font-size: 14px; }
    .paid-banner { background: #dcfce7; color: #166534; text-align: center; padding: 8px; font-weight: bold; margin: 10px 0; }
  </style>
</head>
<body>
  <h1>Tax Invoice / Customer Receipt</h1>
  <p><strong>${order.invoice_number || order.order_number}</strong></p>
  ${branchName ? `<p>${branchName}</p>` : ''}
  ${order.table_number ? `<p>Table: ${order.table_number}</p>` : ''}
  <p>${new Date().toLocaleString()}</p>
  <div class="divider"></div>
  <table>${rows}</table>
  <div class="divider"></div>
  <table>
    <tr><td>Subtotal</td><td align="right">₹${Number(bill.subtotal).toLocaleString('en-IN')}</td></tr>
    ${Number(bill.service_charge_amount) > 0 ? `<tr><td>Service charge</td><td align="right">₹${Number(bill.service_charge_amount).toLocaleString('en-IN')}</td></tr>` : ''}
    ${deliveryFee > 0 || order.service_type === 'delivery' ? `<tr><td>Delivery Fee</td><td align="right">₹${deliveryFee.toLocaleString('en-IN')}</td></tr>` : ''}
    ${Number(order.platform_fee ?? 0) > 0 ? `<tr><td>Platform fee</td><td align="right">₹${Number(order.platform_fee).toLocaleString('en-IN')}</td></tr>` : ''}
    ${Number(bill.discount_amount) > 0 ? `<tr><td>Discount${bill.discount_type === 'percent' && bill.discount_value ? ` (${bill.discount_value}%)` : ''}${bill.discount_reason ? ` — ${bill.discount_reason}` : ''}</td><td align="right">-₹${Number(bill.discount_amount).toLocaleString('en-IN')}</td></tr>` : ''}
  </table>
  <div class="divider"></div>
  <p><strong>Restaurant tax (GSTIN ${order.restaurant_gstin_snapshot || '—'})</strong></p>
  <table>
    ${Number(order.restaurant_igst_amount ?? 0) > 0
      ? `<tr><td>IGST</td><td align="right">₹${Number(order.restaurant_igst_amount).toLocaleString('en-IN')}</td></tr>`
      : `<tr><td>CGST</td><td align="right">₹${Number(order.restaurant_cgst_amount ?? 0).toLocaleString('en-IN')}</td></tr>
    <tr><td>SGST</td><td align="right">₹${Number(order.restaurant_sgst_amount ?? 0).toLocaleString('en-IN')}</td></tr>`}
    ${Number(order.restaurant_cess_amount ?? 0) > 0 ? `<tr><td>Cess</td><td align="right">₹${Number(order.restaurant_cess_amount).toLocaleString('en-IN')}</td></tr>` : ''}
    <tr><td>Restaurant tax total</td><td align="right">₹${Number(order.restaurant_tax_amount ?? 0).toLocaleString('en-IN')}</td></tr>
  </table>
  ${Number(order.platform_tax_amount ?? 0) > 0 || Number(order.platform_fee ?? 0) > 0 ? `
  <div class="divider"></div>
  <p><strong>Platform tax — ReserveBites (GSTIN ${order.platform_gstin_snapshot || '—'})</strong></p>
  <table>
    ${Number(order.platform_igst_amount ?? 0) > 0
      ? `<tr><td>IGST</td><td align="right">₹${Number(order.platform_igst_amount).toLocaleString('en-IN')}</td></tr>`
      : `<tr><td>CGST</td><td align="right">₹${Number(order.platform_cgst_amount ?? 0).toLocaleString('en-IN')}</td></tr>
    <tr><td>SGST</td><td align="right">₹${Number(order.platform_sgst_amount ?? 0).toLocaleString('en-IN')}</td></tr>`}
    ${Number(order.platform_cess_amount ?? 0) > 0 ? `<tr><td>Cess</td><td align="right">₹${Number(order.platform_cess_amount).toLocaleString('en-IN')}</td></tr>` : ''}
    <tr><td>Platform tax total</td><td align="right">₹${Number(order.platform_tax_amount ?? 0).toLocaleString('en-IN')}</td></tr>
  </table>` : ''}
  <div class="divider"></div>
  <table>
    <tr class="total"><td>Grand Total</td><td align="right">₹${Number(bill.total).toLocaleString('en-IN')}</td></tr>
  </table>
  <div class="paid-banner">PAID ✓</div>
  <p><strong>Payment breakdown</strong></p>
  <table>${paymentRows}</table>
  <table>
    <tr class="total"><td>Total Paid</td><td align="right">₹${Number(bill.amount_paid ?? bill.total).toLocaleString('en-IN')}</td></tr>
  </table>
  <p style="margin-top:16px;text-align:center;font-size:10px;">Thank you — ReserveBites</p>
</body>
</html>`;

  const popup = window.open('', '_blank', 'width=420,height=720');
  if (!popup) return false;
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  popup.print();
  popup.close();
  return true;
}
