import type { PartnerRegisterForm } from '@/types/partnerRegisterForm';

const draftKey = (email: string) => `rb_partner_draft_${email.trim().toLowerCase()}`;
const ACTIVE_EMAIL_KEY = 'rb_partner_draft_active_email';
const VERIFIED_EMAIL_KEY = 'rb_partner_verified_email';

export type DraftDocumentStored = string | { data: string; name: string } | null;

export type PartnerDraftImages = {
  restaurantImages: string[];
  foodImages: string[];
  deliveryMenuImages: string[];
  diningMenuImages: string[];
  profileImage: string | null;
  fssaiDocument: DraftDocumentStored;
  aadharDocument: DraftDocumentStored;
  panDocument: DraftDocumentStored;
  gstDocument: DraftDocumentStored;
  cancelledCheque: DraftDocumentStored;
};

export type PartnerRegistrationDraft = {
  form: PartnerRegisterForm;
  step: number;
  completed: number[];
  serviceTypes: string[];
  savedImages?: PartnerDraftImages;
  updatedAt: string;
};

export const saveVerifiedPartnerEmail = (email: string) => {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;
  localStorage.setItem(VERIFIED_EMAIL_KEY, normalized);
};

export const resolvePartnerEmail = (): string | null => {
  const active = localStorage.getItem(ACTIVE_EMAIL_KEY);
  if (active) return active;
  try {
    const raw = localStorage.getItem('rb_partner_application');
    if (raw) {
      const parsed = JSON.parse(raw) as { email?: string };
      if (parsed?.email) return parsed.email.trim().toLowerCase();
    }
  } catch {
    // ignore
  }
  return localStorage.getItem(VERIFIED_EMAIL_KEY);
};

export const savePartnerDraft = (
  email: string,
  data: Omit<PartnerRegistrationDraft, 'updatedAt'>,
) => {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;
  const payload: PartnerRegistrationDraft = {
    ...data,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(draftKey(normalized), JSON.stringify(payload));
  localStorage.setItem(ACTIVE_EMAIL_KEY, normalized);
  saveVerifiedPartnerEmail(normalized);
};

export const getPartnerDraft = (email: string): PartnerRegistrationDraft | null => {
  try {
    const raw = localStorage.getItem(draftKey(email));
    if (!raw) return null;
    return JSON.parse(raw) as PartnerRegistrationDraft;
  } catch {
    return null;
  }
};

export const getActivePartnerDraft = (): PartnerRegistrationDraft | null => {
  const email = localStorage.getItem(ACTIVE_EMAIL_KEY);
  if (!email) return null;
  return getPartnerDraft(email);
};

export const clearPartnerDraft = (email: string) => {
  const normalized = email.trim().toLowerCase();
  localStorage.removeItem(draftKey(normalized));
  if (localStorage.getItem(ACTIVE_EMAIL_KEY) === normalized) {
    localStorage.removeItem(ACTIVE_EMAIL_KEY);
  }
};

export const clearVerifiedPartnerEmail = () => {
  localStorage.removeItem(VERIFIED_EMAIL_KEY);
  localStorage.removeItem(ACTIVE_EMAIL_KEY);
};
