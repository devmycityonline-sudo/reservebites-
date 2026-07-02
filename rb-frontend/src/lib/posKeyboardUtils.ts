import type { RefObject } from 'react';

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export function isSearchInputTarget(
  target: EventTarget | null,
  searchInputRef: RefObject<HTMLInputElement | null>,
): boolean {
  return Boolean(searchInputRef.current && target === searchInputRef.current);
}
