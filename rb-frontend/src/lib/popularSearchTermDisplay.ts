/** Display-only fixes for popular search chips (mirrors backend menu_item_name_display). */
const POPULAR_SEARCH_TERM_DISPLAY_FIXES: Record<string, string> = {
  margrita: 'Margherita Pizza',
  marghrita: 'Margherita Pizza',
  margarita: 'Margherita Pizza',
};

export function canonicalPopularSearchTerm(term: string): string {
  const trimmed = term.trim();
  if (!trimmed) return trimmed;
  return POPULAR_SEARCH_TERM_DISPLAY_FIXES[trimmed.toLowerCase()] ?? trimmed;
}
