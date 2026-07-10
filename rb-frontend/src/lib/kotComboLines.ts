export type KotComponentSubLine = {
  name: string;
  quantity: number;
  variant_name?: string;
};

/** Shared combo sub-line HTML for initial and amend KOT prints. */
export function formatComboSubLines(
  subLines: KotComponentSubLine[] | undefined,
  prefix = '',
): string {
  if (!subLines?.length) return '';
  return subLines
    .map((component) => {
      const qty = component.quantity > 1 ? `${component.quantity}× ` : '';
      const variant = component.variant_name?.trim() ? ` (${component.variant_name.trim()})` : '';
      const lead = prefix ? `${prefix} ` : '';
      return `<div style="padding-left:12px;font-size:11px;color:#555">${lead}${qty}${component.name}${variant}</div>`;
    })
    .join('');
}
