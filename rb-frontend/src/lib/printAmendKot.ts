import type { AmendKotItems } from '@/lib/posAmend';
import { formatComboSubLines } from '@/lib/kotComboLines';

type PrintAmendKotParams = {
  orderNumber: string;
  tableNumber?: string;
  amendNumber: number;
  items: AmendKotItems;
  note?: string;
  branchName?: string | null;
};

const formatRupee = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function lineRate(line: AmendKotItems['added'][number]): number {
  if (line.item_total && line.quantity > 0) {
    return Number(line.item_total) / line.quantity;
  }
  const unit = Number(line.unit_price ?? 0);
  const addons = Number(line.addons_total ?? 0);
  const qty = Math.max(line.quantity, 1);
  return unit + addons / qty;
}

function lineAmount(line: AmendKotItems['added'][number]): number {
  if (line.item_total) return Number(line.item_total);
  return lineRate(line) * line.quantity;
}

function formatLine(line: AmendKotItems['added'][number], prefix: string) {
  const name = `${line.menu_item_name}${line.variant_name ? ` (${line.variant_name})` : ''}`;
  const comboLines =
    line.is_combo && line.component_sub_lines?.length
      ? formatComboSubLines(line.component_sub_lines, prefix)
      : '';
  const addons = (line.selected_addons ?? [])
    .map((addon) => {
      const price =
        addon.price && Number(addon.price) > 0
          ? ` ${formatRupee(Number(addon.price))}`
          : '';
      return `<div style="padding-left:12px;font-size:11px;color:#555">${prefix} ${addon.name}${price}</div>`;
    })
    .join('');
  const noteLine = line.special_instructions?.trim()
    ? `<div style="padding-left:12px;font-size:11px;font-style:italic;color:#444">↳ ${line.special_instructions.trim()}</div>`
    : '';
  return `<tr>
      <td style="padding:4px 0;vertical-align:top;white-space:nowrap">${prefix} ${line.quantity}×</td>
      <td style="padding:4px 8px;vertical-align:top">${name}${comboLines}${addons}${noteLine}</td>
      <td style="padding:4px 4px;vertical-align:top;text-align:right;white-space:nowrap">${formatRupee(lineRate(line))}</td>
      <td style="padding:4px 0;vertical-align:top;text-align:right;font-weight:bold;white-space:nowrap">${formatRupee(lineAmount(line))}</td>
    </tr>`;
}

function sectionTotal(lines: AmendKotItems['added']): number {
  return lines.reduce((sum, line) => sum + lineAmount(line), 0);
}

export function printAmendKot({
  orderNumber,
  tableNumber,
  amendNumber,
  items,
  note,
  branchName,
}: PrintAmendKotParams) {
  const addedRows = items.added.map((line) => formatLine(line, '+')).join('');
  const removedRows = items.removed.map((line) => formatLine(line, '-')).join('');
  const addedTotal = sectionTotal(items.added);
  const removedTotal = sectionTotal(items.removed);
  const netDelta = addedTotal - removedTotal;

  const html = `<!DOCTYPE html>
<html>
<head>
  <title>AMEND KOT ${orderNumber}</title>
  <style>
    body { font-family: 'Courier New', monospace; font-size: 12px; margin: 16px; max-width: 320px; }
    .banner { font-size: 18px; font-weight: bold; text-align: center; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; }
    th { border-bottom: 1px dashed #999; padding: 4px 0; font-size: 10px; text-transform: uppercase; color: #666; }
    hr { border: none; border-top: 1px dashed #999; margin: 12px 0; }
    .section { font-weight: bold; margin: 8px 0 4px; }
    .section-total { text-align: right; font-size: 11px; color: #444; margin-bottom: 8px; }
    .net-total { margin-top: 8px; padding-top: 8px; border-top: 1px dashed #999; font-weight: bold; text-align: right; font-size: 13px; }
  </style>
</head>
<body>
  <div class="banner">** AMEND KOT **</div>
  <div>${tableNumber ? `Table ${tableNumber} | ` : ''}${orderNumber} | Amend #${amendNumber}</div>
  ${branchName ? `<div>${branchName}</div>` : ''}
  <div>${new Date().toLocaleString()}</div>
  <hr />
  ${
    items.added.length
      ? `<div class="section">ADD:</div>
  <table>
    <thead><tr><th align="left">Qty</th><th align="left">Item</th><th align="right">Rate</th><th align="right">Amt</th></tr></thead>
    <tbody>${addedRows}</tbody>
  </table>
  <div class="section-total">Added: +${formatRupee(addedTotal)}</div>`
      : ''
  }
  ${
    items.removed.length
      ? `<div class="section">REMOVE:</div>
  <table>
    <thead><tr><th align="left">Qty</th><th align="left">Item</th><th align="right">Rate</th><th align="right">Amt</th></tr></thead>
    <tbody>${removedRows}</tbody>
  </table>
  <div class="section-total">Removed: −${formatRupee(removedTotal)}</div>`
      : ''
  }
  <div class="net-total">Net change: ${netDelta >= 0 ? '+' : ''}${formatRupee(netDelta)}</div>
  ${note ? `<hr /><p><strong>Note:</strong> ${note}</p>` : ''}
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
