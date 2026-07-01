import type { AmendKotItems } from '@/lib/posAmend';

type PrintAmendKotParams = {
  orderNumber: string;
  tableNumber?: string;
  amendNumber: number;
  items: AmendKotItems;
  note?: string;
  branchName?: string | null;
};

export function printAmendKot({
  orderNumber,
  tableNumber,
  amendNumber,
  items,
  note,
  branchName,
}: PrintAmendKotParams) {
  const formatLine = (line: AmendKotItems['added'][number], prefix: string) => {
    const name = `${line.menu_item_name}${line.variant_name ? ` (${line.variant_name})` : ''}`;
    const addons = (line.selected_addons ?? [])
      .map((a) => `<div style="padding-left:12px;font-size:11px;color:#555">${prefix} ${a.name}</div>`)
      .join('');
    const noteLine = line.special_instructions?.trim()
      ? `<div style="padding-left:12px;font-size:11px;font-style:italic;color:#444">↳ ${line.special_instructions.trim()}</div>`
      : '';
    return `<tr>
      <td style="padding:4px 0;vertical-align:top">${prefix} ${line.quantity}×</td>
      <td style="padding:4px 8px">${name}${addons}${noteLine}</td>
    </tr>`;
  };

  const addedRows = items.added.map((line) => formatLine(line, '+')).join('');
  const removedRows = items.removed.map((line) => formatLine(line, '-')).join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <title>AMEND KOT ${orderNumber}</title>
  <style>
    body { font-family: monospace; font-size: 12px; margin: 16px; }
    .banner { font-size: 18px; font-weight: bold; text-align: center; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; }
    hr { border: none; border-top: 1px dashed #999; margin: 12px 0; }
    .section { font-weight: bold; margin: 8px 0 4px; }
  </style>
</head>
<body>
  <div class="banner">** AMEND KOT **</div>
  <div>${tableNumber ? `Table ${tableNumber} | ` : ''}${orderNumber} | Amend #${amendNumber}</div>
  ${branchName ? `<div>${branchName}</div>` : ''}
  <hr />
  ${items.added.length ? '<div class="section">ADD:</div><table>' + addedRows + '</table>' : ''}
  ${items.removed.length ? '<div class="section">REMOVE:</div><table>' + removedRows + '</table>' : ''}
  ${note ? `<hr /><p><strong>Note:</strong> ${note}</p>` : ''}
</body>
</html>`;

  const popup = window.open('', '_blank', 'width=420,height=640');
  if (!popup) return false;
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  popup.print();
  popup.close();
  return true;
}
