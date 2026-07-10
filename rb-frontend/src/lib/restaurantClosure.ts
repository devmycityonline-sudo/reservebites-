import { format } from 'date-fns';

export function formatReopenLabel(until: string | null | undefined): string | null {
  if (!until) return null;
  const date = new Date(until);
  if (Number.isNaN(date.getTime())) return null;
  return format(date, 'EEE, d MMM · h:mm a');
}

export function getTemporaryClosureMessage(
  isTemporarilyClosed: boolean,
  until?: string | null,
): string | null {
  if (!isTemporarilyClosed) return null;
  const reopen = formatReopenLabel(until);
  return reopen
    ? `Temporarily closed · Reopens ${reopen}`
    : 'Temporarily closed · Check back soon';
}

export function getTemporaryClosureShortLabel(
  isTemporarilyClosed: boolean,
  until?: string | null,
): string {
  if (!isTemporarilyClosed) return 'Closed';
  const reopen = formatReopenLabel(until);
  return reopen ? `Temporarily closed · ${reopen}` : 'Temporarily closed';
}
