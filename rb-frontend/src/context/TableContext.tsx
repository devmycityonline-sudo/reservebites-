import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { resolvePublicTable, TablesApiError } from "@/services/tablesService";
import type { PublicTable } from "@/types/table";

export const TABLE_SESSION_KEYS = {
  tableNumber: "rb_dine_in_table_number",
  guestCount: "rb_dine_in_guest_count",
  tableToken: "rb_dine_in_table_token",
} as const;

export interface TableContextValue {
  token: string;
  tableNumber: number | string;
  tableName: string;
  branchId: number;
  restaurantSlug: string;
  restaurantName: string;
  branchName: string;
  floorName: string | null;
  tableStatus: PublicTable["status"];
  capacity: number;
  guestCount: number;
  setGuestCount: (count: number) => void;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

const TableContext = createContext<TableContextValue | null>(null);

function buildTableName(table: PublicTable) {
  const base = `Table ${table.table_number}`;
  return table.floor_name ? `${base} · ${table.floor_name}` : base;
}

export function persistTableSession(tableNumber: string, guestCount = 1, tableToken?: string) {
  sessionStorage.setItem(TABLE_SESSION_KEYS.tableNumber, tableNumber);
  sessionStorage.setItem(TABLE_SESSION_KEYS.guestCount, String(guestCount));
  if (tableToken) {
    sessionStorage.setItem(TABLE_SESSION_KEYS.tableToken, tableToken);
  }
}

export function getTableSession() {
  const tableNumber = sessionStorage.getItem(TABLE_SESSION_KEYS.tableNumber);
  const tableToken = sessionStorage.getItem(TABLE_SESSION_KEYS.tableToken);
  const raw = sessionStorage.getItem(TABLE_SESSION_KEYS.guestCount);
  const guestCount = raw ? Number(raw) : 1;
  return {
    tableNumber,
    tableToken,
    guestCount: Number.isFinite(guestCount) && guestCount > 0 ? guestCount : 1,
  };
}

export function clearTableSession() {
  sessionStorage.removeItem(TABLE_SESSION_KEYS.tableNumber);
  sessionStorage.removeItem(TABLE_SESSION_KEYS.guestCount);
  sessionStorage.removeItem(TABLE_SESSION_KEYS.tableToken);
}

type TableProviderProps = {
  token: string;
  children: ReactNode;
};

export function TableProvider({ token, children }: TableProviderProps) {
  const [table, setTable] = useState<PublicTable | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guestCount, setGuestCount] = useState(() => getTableSession().guestCount);
  const [reloadKey, setReloadKey] = useState(0);

  const retry = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await resolvePublicTable(token);
        if (cancelled) return;
        setTable(data);
        persistTableSession(String(data.table_number), guestCount, token);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof TablesApiError && err.status === 404) {
          setError("not_found");
        } else {
          setError(err instanceof Error ? err.message : "Failed to load table");
        }
        setTable(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [token, reloadKey]);

  useEffect(() => {
    if (table) {
      persistTableSession(String(table.table_number), guestCount, token);
    }
  }, [table, guestCount, token]);

  const value = useMemo<TableContextValue | null>(() => {
    if (!table) {
      return {
        token,
        tableNumber: "",
        tableName: "",
        branchId: 0,
        restaurantSlug: "",
        restaurantName: "",
        branchName: "",
        floorName: null,
        tableStatus: "available",
        capacity: 0,
        guestCount,
        setGuestCount,
        loading,
        error,
        retry,
      };
    }

    return {
      token,
      tableNumber: table.table_number,
      tableName: buildTableName(table),
      branchId: table.branch_id,
      restaurantSlug: table.restaurant_slug,
      restaurantName: table.restaurant_name,
      branchName: table.branch_name,
      floorName: table.floor_name,
      tableStatus: table.status,
      capacity: table.capacity,
      guestCount,
      setGuestCount,
      loading,
      error,
      retry,
    };
  }, [table, token, guestCount, loading, error, retry]);

  return <TableContext.Provider value={value}>{children}</TableContext.Provider>;
}

export function useTableContext() {
  const ctx = useContext(TableContext);
  if (!ctx) {
    throw new Error("useTableContext must be used within TableProvider");
  }
  return ctx;
}
