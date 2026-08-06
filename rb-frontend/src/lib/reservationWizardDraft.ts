/** Persist reservation wizard state across Google OAuth full-page redirects. */

export const RESERVATION_WIZARD_STORAGE_KEY = "rb_reservation_wizard_draft";

export type ReservationWizardDraft = {
  path: string;
  slug: string;
  branchId: number | null;
  step: number;
  date: string;
  partySize: number;
  selectedTime: string;
  selectedTableId: number | null;
  activeFloorId: number | null | "all";
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  specialRequests: string;
  /** When true, auto-run confirm after restore + auth. */
  autoConfirm: boolean;
  savedAt: number;
};

const MAX_AGE_MS = 60 * 60 * 1000; // 1 hour

export function saveReservationWizardDraft(draft: Omit<ReservationWizardDraft, "savedAt">): void {
  const payload: ReservationWizardDraft = { ...draft, savedAt: Date.now() };
  try {
    sessionStorage.setItem(RESERVATION_WIZARD_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // quota / private mode — non-fatal
  }
}

export function peekReservationWizardDraft(): ReservationWizardDraft | null {
  try {
    const raw = sessionStorage.getItem(RESERVATION_WIZARD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ReservationWizardDraft;
    if (!parsed?.path || !parsed?.slug) return null;
    if (Date.now() - (parsed.savedAt || 0) > MAX_AGE_MS) {
      sessionStorage.removeItem(RESERVATION_WIZARD_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Read and clear draft. Optionally require matching path. */
export function consumeReservationWizardDraft(expectedPath?: string): ReservationWizardDraft | null {
  const draft = peekReservationWizardDraft();
  if (!draft) return null;
  if (expectedPath && draft.path !== expectedPath) return null;
  sessionStorage.removeItem(RESERVATION_WIZARD_STORAGE_KEY);
  return draft;
}

export function clearReservationWizardDraft(): void {
  sessionStorage.removeItem(RESERVATION_WIZARD_STORAGE_KEY);
}
