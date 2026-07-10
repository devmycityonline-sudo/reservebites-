import type { TakeawayOrder, TakeawayOrderItem } from '@/types/order';
import { formatComboSubLines } from '@/lib/kotComboLines';

type KotPrintOptions = {
  cancelled?: boolean;
};

const formatRupee = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function lineUnitRate(item: TakeawayOrderItem): number {
  const qty = Math.max(item.quantity, 1);
  return Number(item.item_total) / qty;
}

function renderKotItemRow(item: TakeawayOrderItem, options?: { strikethrough?: boolean }) {
  const comboLines =
    item.is_combo && item.component_sub_lines?.length
      ? formatComboSubLines(item.component_sub_lines)
      : '';
  const addonLines = (item.selected_addons ?? [])
    .map((addon) => {
      const price =
        addon.price && Number(addon.price) > 0
          ? ` ${formatRupee(Number(addon.price))}`
          : '';
      return `<div style="padding-left:12px;font-size:11px;color:#555">+ ${addon.name}${price}</div>`;
    })
    .join('');
  const noteLine = item.special_instructions?.trim()
    ? `<div style="padding-left:12px;font-size:11px;font-style:italic;color:#444">↳ ${item.special_instructions.trim()}</div>`
    : '';
  const rowStyle = options?.strikethrough ? 'text-decoration:line-through;color:#888' : '';

  return `<tr style="${rowStyle}">
      <td style="padding:4px 0;vertical-align:top;white-space:nowrap">${item.quantity}×</td>
      <td style="padding:4px 8px;vertical-align:top">
        ${item.menu_item_name}${item.variant_name ? ` — ${item.variant_name}` : ''}
        ${comboLines}
        ${addonLines}
        ${noteLine}
      </td>
      <td style="padding:4px 4px;vertical-align:top;text-align:right;white-space:nowrap">${formatRupee(lineUnitRate(item))}</td>
      <td style="padding:4px 0;vertical-align:top;text-align:right;font-weight:bold;white-space:nowrap">${formatRupee(Number(item.item_total))}</td>
    </tr>`;
}

function kotHtml(order: TakeawayOrder, branchName?: string | null, options?: KotPrintOptions) {
  const cancelled = options?.cancelled ?? false;
  const activeItems = order.items.filter((item) => item.item_status !== 'cancelled');
  const rows = (cancelled ? order.items : activeItems)
    .map((item) => renderKotItemRow(item, { strikethrough: cancelled }))
    .join('');

  const subtotal = (cancelled ? order.items : activeItems).reduce(
    (sum, item) => sum + Number(item.item_total),
    0,
  );

  const tokenLine = order.token_number ? `<div>Token: ${order.token_number}</div>` : '';
  const vehicleLine = order.customer_vehicle_number
    ? `<div>Vehicle: ${order.customer_vehicle_number}</div>`
    : '';
  const guestsLine =
    order.number_of_guests && order.service_type === 'dine_in'
      ? `<div>Guests: ${order.number_of_guests}</div>`
      : '';
  const serviceLabel =
    order.service_type === 'dine_in'
      ? 'Dine-in'
      : order.service_type === 'takeaway'
        ? 'Takeaway'
        : order.service_type === 'drive_through'
          ? 'Drive-through'
          : order.service_type === 'delivery'
            ? 'Delivery'
            : order.service_type;

  return `<!DOCTYPE html>
<html>
<head>
  <title>${cancelled ? 'CANCEL KOT' : 'KOT'} ${order.order_number}</title>
  <style>
    body { font-family: 'Courier New', monospace; font-size: 12px; margin: 16px; max-width: 320px; }
    h1 { font-size: 16px; margin: 0 0 8px; }
    .cancel-banner {
      font-size: 20px;
      font-weight: bold;
      text-align: center;
      color: #b91c1c;
      border: 2px solid #b91c1c;
      padding: 8px;
      margin-bottom: 12px;
    }
    table { width: 100%; border-collapse: collapse; }
    th { border-bottom: 1px dashed #999; padding: 4px 0; font-size: 10px; text-transform: uppercase; color: #666; }
    .meta { margin-bottom: 12px; color: #444; line-height: 1.4; }
    hr { border: none; border-top: 1px dashed #999; margin: 12px 0; }
    .total-row td { padding-top: 8px; border-top: 1px dashed #999; font-weight: bold; font-size: 13px; }
  </style>
</head>
<body>
  ${
    cancelled
      ? '<div class="cancel-banner">** ORDER CANCELLED **</div>'
      : '<h1>Kitchen Order Ticket</h1>'
  }
  <div class="meta">
    <div><strong>${order.order_number}</strong></div>
    ${branchName ? `<div>${branchName}</div>` : ''}
    <div>${serviceLabel}</div>
    ${order.table_number ? `<div>Table: ${order.table_number}</div>` : ''}
    ${guestsLine}
    ${tokenLine}
    ${vehicleLine}
    <div>${new Date(order.created_at).toLocaleString()}</div>
  </div>
  <hr />
  <table>
    <thead>
      <tr>
        <th align="left">Qty</th>
        <th align="left">Item</th>
        <th align="right">Rate</th>
        <th align="right">Amt</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
    <tfoot>
      <tr class="total-row">
        <td colspan="3" align="right">Subtotal</td>
        <td align="right">${formatRupee(subtotal)}</td>
      </tr>
    </tfoot>
  </table>
  ${order.special_instructions ? `<hr /><p><strong>Order note:</strong> ${order.special_instructions}</p>` : ''}
</body>
</html>`;
}

export function printKot(order: TakeawayOrder, branchName?: string | null, options?: KotPrintOptions) {
  const popup = window.open('', '_blank', 'width=420,height=720');
  if (!popup) {
    return false;
  }
  popup.document.write(kotHtml(order, branchName, options));
  popup.document.close();
  popup.focus();
  popup.print();
  popup.close();
  return true;
}
