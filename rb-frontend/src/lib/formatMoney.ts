export function formatMoneyAmount(value: string | number | null | undefined): string {
  const amount = typeof value === "number" ? value : parseFloat(String(value ?? ""));
  if (!Number.isFinite(amount)) return "0.00";
  return amount.toFixed(2);
}

export function formatInrPrice(value: string | number | null | undefined): string {
  return `INR ${formatMoneyAmount(value)}`;
}
