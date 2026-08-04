import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type PanelPageSearchConfig = {
  /** Shown in the navbar search input */
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
};

type PanelPageSearchContextValue = {
  pageSearch: PanelPageSearchConfig | null;
  registerPageSearch: (config: PanelPageSearchConfig) => void;
  unregisterPageSearch: () => void;
};

const PanelPageSearchContext = createContext<PanelPageSearchContextValue | null>(null);

export function PanelPageSearchProvider({ children }: { children: ReactNode }) {
  const [pageSearch, setPageSearch] = useState<PanelPageSearchConfig | null>(null);
  const latestRef = useRef<PanelPageSearchConfig | null>(null);

  const registerPageSearch = useCallback((config: PanelPageSearchConfig) => {
    latestRef.current = config;
    setPageSearch((prev) => {
      if (
        prev &&
        prev.placeholder === config.placeholder &&
        prev.value === config.value &&
        prev.onChange === config.onChange
      ) {
        return prev;
      }
      return config;
    });
  }, []);

  const unregisterPageSearch = useCallback(() => {
    latestRef.current = null;
    setPageSearch(null);
  }, []);

  const value = useMemo(
    () => ({ pageSearch, registerPageSearch, unregisterPageSearch }),
    [pageSearch, registerPageSearch, unregisterPageSearch],
  );

  return (
    <PanelPageSearchContext.Provider value={value}>{children}</PanelPageSearchContext.Provider>
  );
}

export function usePanelPageSearchContext() {
  return useContext(PanelPageSearchContext);
}

/**
 * Register the current page's in-content search with the navbar.
 * Call from any panel page that has a searchable list/table/board.
 */
export function useRegisterPanelPageSearch(
  config: { placeholder: string; value: string; onChange: (value: string) => void } | null,
) {
  const ctx = usePanelPageSearchContext();
  // Depend on stable callbacks only — the full ctx object changes whenever
  // pageSearch updates, which would re-fire register → infinite setState loop.
  const registerPageSearch = ctx?.registerPageSearch;
  const unregisterPageSearch = ctx?.unregisterPageSearch;

  const onChangeRef = useRef(config?.onChange);
  onChangeRef.current = config?.onChange;

  const stableOnChange = useCallback((value: string) => {
    onChangeRef.current?.(value);
  }, []);

  const placeholder = config?.placeholder ?? null;
  const value = config?.value ?? null;
  const enabled = config != null;

  useEffect(() => {
    if (!registerPageSearch || placeholder == null || value == null) return;
    registerPageSearch({
      placeholder,
      value,
      onChange: stableOnChange,
    });
  }, [registerPageSearch, placeholder, value, stableOnChange]);

  useEffect(() => {
    if (!unregisterPageSearch || !enabled) return;
    return () => unregisterPageSearch();
  }, [unregisterPageSearch, enabled]);
}
