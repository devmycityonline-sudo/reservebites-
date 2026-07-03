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
    .map(
      (item) =>
        `<tr>
          <td>${item.quantity}×</td>
          <td>${item.menu_item_name}${item.variant_name ? ` — ${item.variant_name}` : ''}</td>
          <td align="right">₹${Number(item.item_total).toLocaleString('en-IN')}</td>
        </tr>`,
    )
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
  <h1>Customer Receipt</h1>
  <p><strong>${order.order_number}</strong></p>
  ${branchName ? `<p>${branchName}</p>` : ''}
  ${order.table_number ? `<p>Table: ${order.table_number}</p>` : ''}
  <p>${new Date().toLocaleString()}</p>
  <div class="divider"></div>
  <table>${rows}</table>
  <div class="divider"></div>
  <table>
    <tr><td>Subtotal</td><td align="right">₹${Number(bill.subtotal).toLocaleString('en-IN')}</td></tr>
    ${Number(bill.service_charge_amount) > 0 ? `<tr><td>Service charge</td><td align="right">₹${Number(bill.service_charge_amount).toLocaleString('en-IN')}</td></tr>` : ''}
    <tr><td>GST</td><td align="right">₹${Number(bill.gst_amount).toLocaleString('en-IN')}</td></tr>
    ${deliveryFee > 0 || order.service_type === 'delivery' ? `<tr><td>Delivery Fee</td><td align="right">₹${deliveryFee.toLocaleString('en-IN')}</td></tr>` : ''}
    ${Number(bill.discount_amount) > 0 ? `<tr><td>Discount${bill.discount_type === 'percent' && bill.discount_value ? ` (${bill.discount_value}%)` : ''}${bill.discount_reason ? ` — ${bill.discount_reason}` : ''}</td><td align="right">-₹${Number(bill.discount_amount).toLocaleString('en-IN')}</td></tr>` : ''}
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
