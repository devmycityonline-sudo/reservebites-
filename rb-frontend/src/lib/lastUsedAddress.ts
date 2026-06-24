const STORAGE_KEY = 'rb_last_delivery_address_id';

export function getLastUsedAddressId(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const id = Number(raw);
    return Number.isFinite(id) ? id : null;
  } catch {
    return null;
  }
}

export function setLastUsedAddressId(addressId: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(addressId));
  } catch {
    // ignore quota errors
  }
}
