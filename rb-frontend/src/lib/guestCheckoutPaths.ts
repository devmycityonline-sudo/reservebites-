/** Same-origin relative paths only — used to resume guest checkout after auth. */
export function sanitizeCheckoutResumePath(path: string | null | undefined): string | null {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return trimmed;
}

/** Paths where a guest was mid-order and should return after signup/login. */
export function isGuestCheckoutResumePath(path: string | null | undefined): boolean {
  const safe = sanitizeCheckoutResumePath(path);
  if (!safe) return false;
  if (safe === "/checkout" || safe === "/cart") return true;
  if (/^\/restaurant\/[^/]+\/(takeaway|drive-through)(?:\?.*)?$/.test(safe)) return true;
  if (safe.startsWith("/checkout?")) return true;
  return false;
}
