/** Format amounts with the Indian Rupee sign (ASCII-safe source). */
export function formatINR(amount: string | number, decimals = 0): string {
  const value = parseFloat(String(amount));
  if (!Number.isFinite(value)) return "\u20B90";
  return `\u20B9${value.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/** e.g. "2 × Paneer Tikka" */
export function formatItemQuantity(quantity: number, name: string): string {
  return `${quantity} \u00D7 ${name}`;
}
