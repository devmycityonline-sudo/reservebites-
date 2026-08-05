/** localStorage drafts for the owner Add Branch wizard (create only, not edit).
 * Form payload includes BranchWrite fields (name, address lines, locality, city, …).
 */

import type { BranchWrite } from '@/types/restaurant';
import type { FlexibleOperatingHours } from '@/types/restaurantRegister';

const DRAFT_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

export type OwnerBranchDraftForm = BranchWrite & {
  operating_hours: FlexibleOperatingHours;
};

export type OwnerBranchDraft = {
  form: OwnerBranchDraftForm;
  stepIndex: number;
  areaLabel?: string;
  areaSubtext?: string;
  savedAt: string;
};

export function ownerBranchDraftKey(restaurantId: number): string {
  return `rb_owner_branch_draft_${restaurantId}`;
}

export function saveOwnerBranchDraft(
  restaurantId: number,
  data: Omit<OwnerBranchDraft, 'savedAt'>,
): void {
  if (!restaurantId || typeof window === 'undefined') return;
  try {
    const payload: OwnerBranchDraft = {
      ...data,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(ownerBranchDraftKey(restaurantId), JSON.stringify(payload));
  } catch {
    // Quota / private mode — ignore
  }
}

export function loadOwnerBranchDraft(restaurantId: number): OwnerBranchDraft | null {
  if (!restaurantId || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ownerBranchDraftKey(restaurantId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OwnerBranchDraft;
    if (!parsed?.form || typeof parsed.savedAt !== 'string') {
      clearOwnerBranchDraft(restaurantId);
      return null;
    }
    const age = Date.now() - new Date(parsed.savedAt).getTime();
    if (!Number.isFinite(age) || age < 0 || age > DRAFT_TTL_MS) {
      clearOwnerBranchDraft(restaurantId);
      return null;
    }
    return parsed;
  } catch {
    clearOwnerBranchDraft(restaurantId);
    return null;
  }
}

export function clearOwnerBranchDraft(restaurantId: number): void {
  if (!restaurantId || typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ownerBranchDraftKey(restaurantId));
  } catch {
    // ignore
  }
}

/** Exported for tests */
export const OWNER_BRANCH_DRAFT_TTL_MS = DRAFT_TTL_MS;
