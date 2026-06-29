import { PARTNER_STEPS } from '@/constants/restaurantPartnerImages';

export const formatAdminDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const isStaleDraft = (iso: string) =>
  Date.now() - new Date(iso).getTime() > 24 * 60 * 60 * 1000;

export const formatDraftDataLabel = (key: string) =>
  key
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, (s) => s.toUpperCase())
    .trim();

export const formatDraftDataValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return '—';
    if (value.every((item) => typeof item === 'string' || typeof item === 'number')) {
      return value.join(', ');
    }
    return `${value.length} item(s)`;
  }
  return '—';
};

export type DraftDataEntry = {
  label: string;
  value: string;
  group: 'meta' | 'form' | 'other';
};

export const buildDraftDataEntries = (data: Record<string, unknown> | undefined): DraftDataEntry[] => {
  if (!data) return [];
  const entries: DraftDataEntry[] = [];

  for (const [key, value] of Object.entries(data)) {
    if (key === 'form' && value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [formKey, formValue] of Object.entries(value as Record<string, unknown>)) {
        if (typeof formValue === 'object' && formValue !== null) continue;
        entries.push({
          label: formatDraftDataLabel(formKey),
          value: formatDraftDataValue(formValue),
          group: 'form',
        });
      }
      continue;
    }
    if (key === 'savedImages') {
      entries.push({ label: 'Saved images', value: 'Attached in draft', group: 'other' });
      continue;
    }
    entries.push({
      label: formatDraftDataLabel(key),
      value: formatDraftDataValue(value),
      group: key === 'step' || key === 'completed' || key === 'serviceTypes' ? 'meta' : 'other',
    });
  }

  return entries;
};

export const getStepLabel = (step: number) =>
  PARTNER_STEPS.find((s) => s.id === step)?.title ?? `Step ${step}`;

export const getStepSubtitle = (step: number) =>
  PARTNER_STEPS.find((s) => s.id === step)?.subtitle ?? '';
