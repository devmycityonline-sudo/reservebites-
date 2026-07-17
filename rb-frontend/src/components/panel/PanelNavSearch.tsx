import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';

import { usePanelPageSearchContext } from '@/context/PanelPageSearchContext';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type NavLike = {
  label: string;
  path: string;
  children?: Array<{ label: string; path: string }>;
};

export type SearchableNavPage = {
  label: string;
  path: string;
  parentLabel?: string;
  keywords?: string;
};

export function flattenNavPages(items: NavLike[]): SearchableNavPage[] {
  const pages: SearchableNavPage[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (!seen.has(item.path)) {
      seen.add(item.path);
      pages.push({
        label: item.label,
        path: item.path,
        keywords: `${item.label} ${item.path}`.toLowerCase(),
      });
    }
    for (const child of item.children ?? []) {
      if (seen.has(child.path)) continue;
      seen.add(child.path);
      pages.push({
        label: child.label,
        path: child.path,
        parentLabel: item.label,
        keywords: `${child.label} ${item.label} ${child.path}`.toLowerCase(),
      });
    }
  }

  return pages;
}

type PanelNavSearchProps = {
  pages: SearchableNavPage[];
  className?: string;
  placeholder?: string;
};

/**
 * Navbar search:
 * - On pages that register content search → filters that page (no page-jump dropdown).
 * - Elsewhere → jump to sidebar pages.
 */
const PanelNavSearch = ({
  pages,
  className,
  placeholder = 'Search pages…',
}: PanelNavSearchProps) => {
  const navigate = useNavigate();
  const pageSearchCtx = usePanelPageSearchContext();
  const pageSearch = pageSearchCtx?.pageSearch ?? null;
  const rootRef = useRef<HTMLDivElement>(null);
  const [localQuery, setLocalQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const query = pageSearch ? pageSearch.value : localQuery;
  const setQuery = pageSearch
    ? pageSearch.onChange
    : (value: string) => {
        setLocalQuery(value);
      };
  const inputPlaceholder = pageSearch?.placeholder ?? placeholder;
  const isContentSearch = Boolean(pageSearch);

  const pageResults = useMemo(() => {
    if (isContentSearch) return [];
    const q = query.trim().toLowerCase();
    if (!q) return pages.slice(0, 8);
    return pages
      .filter((page) => (page.keywords ?? `${page.label} ${page.path}`).includes(q))
      .slice(0, 10);
  }, [pages, query, isContentSearch]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const goTo = (path: string) => {
    navigate(path);
    setLocalQuery('');
    setOpen(false);
  };

  const clear = () => {
    setQuery('');
    setOpen(false);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (query) clear();
      else setOpen(false);
      return;
    }

    // Content search: typing only filters the page — no navigation list.
    if (isContentSearch) return;

    if (!open && (event.key === 'ArrowDown' || event.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (!open || pageResults.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(pageResults.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = pageResults[activeIndex];
      if (target) goTo(target.path);
    }
  };

  return (
    <div ref={rootRef} className={cn('relative min-w-0 max-w-md flex-1', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <Input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          if (!isContentSearch) setOpen(true);
        }}
        onFocus={() => {
          if (!isContentSearch) setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className="rounded-xl border-gray-200 bg-gray-50 pl-9 pr-9 transition-all duration-300 focus:bg-white focus:ring-2 focus:ring-orange-200"
        placeholder={inputPlaceholder}
        aria-label={isContentSearch ? 'Search this page' : 'Search sidebar pages'}
        aria-expanded={!isContentSearch && open}
        autoComplete="off"
      />
      {query ? (
        <button
          type="button"
          className="absolute right-2.5 top-1/2 z-10 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          onClick={clear}
          aria-label="Clear search"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}

      {!isContentSearch && open ? (
        <div
          id="panel-nav-search-results"
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-[80] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg shadow-slate-200/60"
        >
          {pageResults.length === 0 ? (
            <p className="px-3 py-3 text-sm text-slate-500">
              {query.trim() ? `No pages match “${query.trim()}”.` : 'No pages.'}
            </p>
          ) : (
            <ul className="max-h-72 overflow-y-auto py-1">
              {pageResults.map((page, index) => (
                <li key={`${page.path}-${page.label}`} role="option" aria-selected={index === activeIndex}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full flex-col items-start px-3 py-2 text-left transition-colors',
                      index === activeIndex ? 'bg-orange-50 text-orange-700' : 'hover:bg-slate-50',
                    )}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => goTo(page.path)}
                  >
                    <span className="text-sm font-medium text-slate-900">{page.label}</span>
                    <span className="text-[11px] text-slate-500">
                      {page.parentLabel ? `${page.parentLabel} · ` : ''}
                      {page.path}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default PanelNavSearch;
