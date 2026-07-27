import type { TakeawayOrder } from '@/types/order';

export type PrintReceiptOptions = {
  title?: string;
  subtitle?: string;
  tokenNumber?: number | null;
  tableNumber?: string;
  paymentMethod?: string;
  showPrices?: boolean;
};

function gstTotalsHtml(order: TakeawayOrder) {
    const restaurantBlock = `
    <tr><td colspan="2"><strong>Restaurant (GSTIN ${order.restaurant_gstin_snapshot || '—'})</strong></td></tr>
    ${
      Number(order.restaurant_igst_amount ?? 0) > 0
        ? `<tr><td>IGST</td><td align="right">₹${Number(order.restaurant_igst_amount).toFixed(2)}</td></tr>`
        : `<tr><td>CGST</td><td align="right">₹${Number(order.restaurant_cgst_amount ?? 0).toFixed(2)}</td></tr>
           <tr><td>SGST</td><td align="right">₹${Number(order.restaurant_sgst_amount ?? 0).toFixed(2)}</td></tr>`
    }
    ${Number(order.restaurant_cess_amount ?? 0) > 0 ? `<tr><td>Cess</td><td align="right">₹${Number(order.restaurant_cess_amount).toFixed(2)}</td></tr>` : ''}
    <tr><td>Restaurant tax</td><td align="right">₹${Number(order.restaurant_tax_amount ?? 0).toFixed(2)}</td></tr>`;

  const platformTax = Number(order.platform_tax_amount ?? 0);
  const platformBlock =
    platformTax > 0 || Number(order.platform_fee ?? 0) > 0
      ? `
    <tr><td colspan="2"><strong>Platform — ReserveBites (GSTIN ${order.platform_gstin_snapshot || '—'})</strong></td></tr>
    ${
      Number(order.platform_igst_amount ?? 0) > 0
        ? `<tr><td>IGST</td><td align="right">₹${Number(order.platform_igst_amount).toFixed(2)}</td></tr>`
        : `<tr><td>CGST</td><td align="right">₹${Number(order.platform_cgst_amount ?? 0).toFixed(2)}</td></tr>
           <tr><td>SGST</td><td align="right">₹${Number(order.platform_sgst_amount ?? 0).toFixed(2)}</td></tr>`
    }
    ${Number(order.platform_cess_amount ?? 0) > 0 ? `<tr><td>Cess</td><td align="right">₹${Number(order.platform_cess_amount).toFixed(2)}</td></tr>` : ''}
    <tr><td>Platform tax</td><td align="right">₹${platformTax.toFixed(2)}</td></tr>`
      : '';

  if (order.restaurant_tax_amount != null || order.platform_tax_amount != null) {
    return restaurantBlock + platformBlock;
  }
  // Legacy fallback for orders without dual-GSTIN snapshots
  if (order.is_inter_state_tax) {
    return `<tr><td>IGST</td><td align="right">₹${Number(order.igst_amount ?? order.tax_amount).toFixed(2)}</td></tr>`;
  }
  const cgst = Number(order.cgst_amount ?? 0);
  const sgst = Number(order.sgst_amount ?? 0);
  if (cgst > 0 || sgst > 0) {
    return `<tr><td>CGST</td><td align="right">₹${cgst.toFixed(2)}</td></tr>
      <tr><td>SGST</td><td align="right">₹${sgst.toFixed(2)}</td></tr>`;
  }
  return `<tr><td>Tax</td><td align="right">₹${Number(order.tax_amount).toFixed(2)}</td></tr>`;
}

export function printOrderReceipt(order: TakeawayOrder, options: PrintReceiptOptions = {}) {
  const {
    title = order.invoice_number || order.order_number,
    subtitle = '',
    tokenNumber = null,
    tableNumber = '',
    paymentMethod = order.payment_method,
    showPrices = true,
  } = options;

  const lines = order.items
    .map((item) => {
      const hsn = item.hsn_sac_code ? ` <small>HSN ${item.hsn_sac_code}</small>` : '';
      const taxBits = [
        item.cgst_amount && Number(item.cgst_amount) > 0 ? `CGST ₹${Number(item.cgst_amount).toFixed(2)}` : '',
        item.sgst_amount && Number(item.sgst_amount) > 0 ? `SGST ₹${Number(item.sgst_amount).toFixed(2)}` : '',
        item.igst_amount && Number(item.igst_amount) > 0 ? `IGST ₹${Number(item.igst_amount).toFixed(2)}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `<tr>
          <td>${item.quantity}x</td>
          <td>${item.menu_item_name}${item.variant_name ? ` (${item.variant_name})` : ''}${hsn}
            ${taxBits && showPrices ? `<div style="font-size:10px;color:#555">Taxable ₹${Number(item.taxable_value ?? item.item_total).toFixed(2)} · ${taxBits}</div>` : ''}
          </td>
          ${showPrices ? `<td align="right">${Number(item.item_total).toFixed(2)}</td>` : ''}
        </tr>`;
    })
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
        <h1>Tax Invoice</h1>
        <p><strong>${order.invoice_number || order.order_number}</strong></p>
        ${subtitle ? `<p>${subtitle}</p>` : ''}
        ${tokenNumber ? `<h2>Token #${tokenNumber}</h2>` : ''}
        ${tableNumber ? `<p><strong>Table:</strong> ${tableNumber}</p>` : ''}
        <p>${order.customer_name || 'Guest'}${order.customer_phone ? ` • ${order.customer_phone}` : ''}</p>
        <p>Placed: ${new Date(order.created_at).toLocaleString()}</p>
        ${order.special_instructions ? `<p><strong>Note:</strong> ${order.special_instructions}</p>` : ''}
        <div class="divider"></div>
        <table>${lines}</table>
        ${
          showPrices
            ? `<div class="divider"></div>
        <table>
          <tr><td>Subtotal</td><td align="right">₹${Number(order.subtotal).toFixed(2)}</td></tr>
          ${Number(order.delivery_fee ?? 0) > 0 ? `<tr><td>Delivery / Lane</td><td align="right">₹${Number(order.delivery_fee).toFixed(2)}</td></tr>` : ''}
          ${Number(order.platform_fee ?? 0) > 0 ? `<tr><td>Platform fee</td><td align="right">₹${Number(order.platform_fee).toFixed(2)}</td></tr>` : ''}
          ${Number(order.discount_amount ?? 0) > 0 ? `<tr><td>Discount</td><td align="right">-₹${Number(order.discount_amount).toFixed(2)}</td></tr>` : ''}
          ${gstTotalsHtml(order)}
          <tr class="total"><td>Total</td><td align="right">₹${Number(order.total_amount).toFixed(2)}</td></tr>
        </table>`
            : ''
        }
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
  invoiceNumber?: string;
  restaurantGstin?: string;
  tokenNumber?: number | null;
  tableNumber?: string;
  items: Array<{
    name: string;
    qty: number;
    price: number;
    details?: string;
    hsn?: string;
    taxable?: number;
    cgst?: number;
    sgst?: number;
    igst?: number;
  }>;
  subtotal?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  taxAmount?: number;
  isInterState?: boolean;
  total: number;
  paymentMethod?: string;
  restaurantName?: string;
}) {
  const lines = params.items
    .map((item) => {
      const hsn = item.hsn ? `<br><small>HSN ${item.hsn}</small>` : '';
      const taxBits = [
        item.cgst ? `CGST ₹${item.cgst.toFixed(2)}` : '',
        item.sgst ? `SGST ₹${item.sgst.toFixed(2)}` : '',
        item.igst ? `IGST ₹${item.igst.toFixed(2)}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `<tr><td>${item.qty}x</td><td>${item.name}${item.details ? `<br><small>${item.details}</small>` : ''}${hsn}${taxBits ? `<br><small>${taxBits}</small>` : ''}</td><td align="right">₹${item.qty * item.price}</td></tr>`;
    })
    .join('');

  const taxRows = params.isInterState
    ? `<tr><td>IGST</td><td align="right">₹${(params.igst ?? params.taxAmount ?? 0).toFixed(2)}</td></tr>`
    : params.cgst != null || params.sgst != null
      ? `<tr><td>CGST</td><td align="right">₹${(params.cgst ?? 0).toFixed(2)}</td></tr>
         <tr><td>SGST</td><td align="right">₹${(params.sgst ?? 0).toFixed(2)}</td></tr>`
      : params.taxAmount != null
        ? `<tr><td>Tax</td><td align="right">₹${params.taxAmount.toFixed(2)}</td></tr>`
        : '';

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
      <h1>Tax Invoice</h1>
      <p><strong>${params.invoiceNumber || params.orderNumber}</strong></p>
      ${params.restaurantGstin ? `<p>GSTIN: ${params.restaurantGstin}</p>` : ''}
      ${params.tokenNumber ? `<h2>#${params.tokenNumber}</h2>` : ''}
      ${params.tableNumber ? `<p>Table ${params.tableNumber}</p>` : ''}
      <table>${lines}</table>
      ${params.subtotal != null ? `<p>Subtotal: ₹${params.subtotal.toFixed(2)}</p>` : ''}
      ${taxRows ? `<table>${taxRows}</table>` : ''}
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
