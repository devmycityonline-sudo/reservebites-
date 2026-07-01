import type { TakeawayOrder } from '@/types/order';

type KotPrintOptions = {
  cancelled?: boolean;
};

function kotHtml(order: TakeawayOrder, branchName?: string | null, options?: KotPrintOptions) {
  const cancelled = options?.cancelled ?? false;
  const rows = order.items
    .map((item) => {
      const addonLines = (item.selected_addons ?? [])
        .map((addon) => `<div style="padding-left:12px;font-size:11px;color:#555">+ ${addon.name}</div>`)
        .join('');
      const noteLine = item.special_instructions?.trim()
        ? `<div style="padding-left:12px;font-size:11px;font-style:italic;color:#444">↳ ${item.special_instructions.trim()}</div>`
        : '';
      return `<tr>
          <td style="padding:4px 0;vertical-align:top">${item.quantity}×</td>
          <td style="padding:4px 8px">
            ${item.menu_item_name}${item.variant_name ? ` — ${item.variant_name}` : ''}
            ${addonLines}
            ${noteLine}
          </td>
        </tr>`;
    })
    .join('');

  const tokenLine = order.token_number ? `<div>Token: ${order.token_number}</div>` : '';
  const vehicleLine = order.customer_vehicle_number
    ? `<div>Vehicle: ${order.customer_vehicle_number}</div>`
    : '';

  return `<!DOCTYPE html>
<html>
<head>
  <title>${cancelled ? 'CANCEL KOT' : 'KOT'} ${order.order_number}</title>
  <style>
    body { font-family: monospace; font-size: 12px; margin: 16px; }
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
    .meta { margin-bottom: 12px; color: #444; }
    hr { border: none; border-top: 1px dashed #999; margin: 12px 0; }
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
    ${order.table_number ? `<div>Table: ${order.table_number}</div>` : ''}
    ${tokenLine}
    ${vehicleLine}
    <div>${new Date(order.created_at).toLocaleString()}</div>
  </div>
  <hr />
  <table>${rows}</table>
  ${order.special_instructions ? `<hr /><p><strong>Note:</strong> ${order.special_instructions}</p>` : ''}
</body>
</html>`;
}

export function printKot(order: TakeawayOrder, branchName?: string | null, options?: KotPrintOptions) {
  const popup = window.open('', '_blank', 'width=420,height=640');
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
