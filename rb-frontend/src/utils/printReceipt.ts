import type { TakeawayOrder } from '@/types/order';

export type PrintReceiptOptions = {
  title?: string;
  subtitle?: string;
  tokenNumber?: number | null;
  tableNumber?: string;
  paymentMethod?: string;
  showPrices?: boolean;
};

export function printOrderReceipt(order: TakeawayOrder, options: PrintReceiptOptions = {}) {
  const {
    title = order.order_number,
    subtitle = '',
    tokenNumber = null,
    tableNumber = '',
    paymentMethod = order.payment_method,
    showPrices = true,
  } = options;

  const lines = order.items
    .map(
      (item) =>
        `<tr>
          <td>${item.quantity}x</td>
          <td>${item.menu_item_name}${item.variant_name ? ` (${item.variant_name})` : ''}</td>
          ${showPrices ? `<td align="right">${item.item_total}</td>` : ''}
        </tr>`,
    )
    .join('');

  const html = `
    <html>
      <head>
        <title>${title}</title>
        <style>
          body { font-family: 'Courier New', monospace; padding: 12px; max-width: 320px; margin: 0 auto; color: #111; }
          h1 { font-size: 16px; margin: 0 0 4px; }
          h2 { font-size: 28px; margin: 8px 0; color: #E8612C; }
          p { margin: 4px 0; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
          td { padding: 3px 0; vertical-align: top; }
          .divider { border-top: 1px dashed #ccc; margin: 10px 0; }
          .total { font-size: 14px; font-weight: bold; margin-top: 8px; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <h1>${title}</h1>
        ${subtitle ? `<p>${subtitle}</p>` : ''}
        ${tokenNumber ? `<h2>Token #${tokenNumber}</h2>` : ''}
        ${tableNumber ? `<p><strong>Table:</strong> ${tableNumber}</p>` : ''}
        <p>${order.customer_name || 'Guest'}${order.customer_phone ? ` • ${order.customer_phone}` : ''}</p>
        <p>Placed: ${new Date(order.created_at).toLocaleString()}</p>
        ${order.special_instructions ? `<p><strong>Note:</strong> ${order.special_instructions}</p>` : ''}
        <div class="divider"></div>
        <table>${lines}</table>
        ${showPrices ? `<p class="total">Total: ${order.total_amount}</p>` : ''}
        ${paymentMethod ? `<p>Payment: ${paymentMethod.toUpperCase()}</p>` : ''}
        <p style="margin-top:16px;text-align:center;font-size:10px;">ReserveBites</p>
      </body>
    </html>`;

  const win = window.open('', '_blank', 'width=400,height=640');
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
  return true;
}

export function printKioskCustomerTicket(params: {
  orderNumber: string;
  tokenNumber?: number | null;
  tableNumber?: string;
  items: Array<{ name: string; qty: number; price: number; details?: string }>;
  total: number;
  paymentMethod?: string;
  restaurantName?: string;
}) {
  const lines = params.items
    .map(
      (item) =>
        `<tr><td>${item.qty}x</td><td>${item.name}${item.details ? `<br><small>${item.details}</small>` : ''}</td><td align="right">₹${item.qty * item.price}</td></tr>`,
    )
    .join('');

  const html = `
    <html><head><title>Kiosk Ticket</title>
    <style>
      body { font-family: monospace; padding: 12px; max-width: 300px; }
      h1 { font-size: 14px; margin: 0; }
      h2 { font-size: 32px; color: #E8612C; margin: 8px 0; }
      table { width: 100%; font-size: 12px; }
      td { padding: 2px 0; }
    </style></head><body>
      <p>${params.restaurantName || 'ReserveBites'}</p>
      <h1>Order ${params.orderNumber}</h1>
      ${params.tokenNumber ? `<h2>#${params.tokenNumber}</h2>` : ''}
      ${params.tableNumber ? `<p>Table ${params.tableNumber}</p>` : ''}
      <table>${lines}</table>
      <p><strong>Total: ₹${params.total}</strong></p>
      ${params.paymentMethod ? `<p>Pay: ${params.paymentMethod}</p>` : ''}
    </body></html>`;

  const win = window.open('', '_blank', 'width=360,height=600');
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
  return true;
}
