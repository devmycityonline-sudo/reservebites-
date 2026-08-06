/** localStorage drafts for the owner Add Branch wizard (create only, not edit).
 * Form payload includes BranchWrite fields (name, address lines, locality, city, …).
 */

import type { BranchWrite } from '@/types/restaurant';
import type { FlexibleOperatingHours } from '@/types/restaurantRegister';

const DRAFT_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

/** Bumped when wizard step count/order changes (Address+Map merge = 4 steps). */
export const OWNER_BRANCH_DRAFT_STEPS_VERSION = 2;

export type OwnerBranchDraftForm = BranchWrite & {
  operating_hours: FlexibleOperatingHours;
};

export type OwnerBranchDraft = {
  form: OwnerBranchDraftForm;
  stepIndex: number;
  /** Absent / older than OWNER_BRANCH_DRAFT_STEPS_VERSION → legacy 5-step indices. */
  stepsVersion?: number;
  areaLabel?: string;
  areaSubtext?: string;
  savedAt: string;
};

export function ownerBranchDraftKey(restaurantId: number): string {
  return `rb_owner_branch_draft_${restaurantId}`;
}

/**
 * Remap draft stepIndex from the old 5-step wizard
 * (basics, address, map, hours, review) to the 4-step wizard
 * (basics, address_map, hours, review).
 *
 * Old 1 (Address) and 2 (Map) both map to new 1 (Address & Map).
 */
export function remapLegacyOwnerBranchDraftStepIndex(oldIndex: number): number {
  if (!Number.isFinite(oldIndex) || oldIndex <= 0) return 0;
  if (oldIndex === 1 || oldIndex === 2) return 1;
  if (oldIndex === 3) return 2;
  return 3; // old review (4+) → new review
}

export function saveOwnerBranchDraft(
  restaurantId: number,
  data: Omit<OwnerBranchDraft, 'savedAt' | 'stepsVersion'> & { stepsVersion?: number },
): void {
  if (!restaurantId || typeof window === 'undefined') return;
  try {
    const payload: OwnerBranchDraft = {
      ...data,
      stepsVersion: data.stepsVersion ?? OWNER_BRANCH_DRAFT_STEPS_VERSION,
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

    const isLegacy =
      parsed.stepsVersion == null || parsed.stepsVersion < OWNER_BRANCH_DRAFT_STEPS_VERSION;
    const stepIndex = isLegacy
      ? remapLegacyOwnerBranchDraftStepIndex(Number(parsed.stepIndex) || 0)
      : Math.min(Math.max(0, Number(parsed.stepIndex) || 0), 3);

    return {
      ...parsed,
      stepIndex,
      stepsVersion: OWNER_BRANCH_DRAFT_STEPS_VERSION,
    };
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
