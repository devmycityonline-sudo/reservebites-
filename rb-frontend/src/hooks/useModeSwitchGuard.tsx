/**
 * Mode-switch cart guard for customer hubs (/delivery, /takeaway, /drive-through, /dine-in).
 *
 * When linking or navigating to a *different* hub with items in the cart, always use
 * `ModeNavLink` or `requestNavigateToMode` — never a raw <Link to="/takeaway"> or
 * navigate("/delivery"). Bypassing this helper skips the clear-cart confirm dialog.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate, type LinkProps } from 'react-router-dom';

import { useCartContext } from '@/components/cart/CartContext';
import ModeSwitchConfirmDialog from '@/components/cart/ModeSwitchConfirmDialog';
import { normalizeOrderMode, orderModeFromPath } from '@/lib/orderMode';

type ModeSwitchGuardContextValue = {
  /** Navigate to a path; if it's a different order-mode hub and the cart has items, confirm first. */
  requestNavigateToMode: (to: string) => void;
};

const ModeSwitchGuardContext = createContext<ModeSwitchGuardContextValue | null>(null);

export function ModeSwitchGuardProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { items, mode, clearCart } = useCartContext();
  const [pendingTo, setPendingTo] = useState<string | null>(null);

  const requestNavigateToMode = useCallback(
    (to: string) => {
      const targetMode = orderModeFromPath(to);
      if (!targetMode) {
        navigate(to);
        return;
      }

      const currentPathMode = orderModeFromPath(pathname);
      if (currentPathMode === targetMode) {
        navigate(to);
        return;
      }

      if (items.length === 0) {
        navigate(to);
        return;
      }

      const cartMode = normalizeOrderMode(mode);
      if (cartMode === targetMode) {
        navigate(to);
        return;
      }

      setPendingTo(to);
    },
    [items.length, mode, navigate, pathname],
  );

  const confirmSwitchMode = useCallback(async () => {
    if (!pendingTo) return;
    const destination = pendingTo;
    setPendingTo(null);
    await clearCart();
    navigate(destination);
  }, [clearCart, navigate, pendingTo]);

  const cancelSwitchMode = useCallback(() => {
    setPendingTo(null);
  }, []);

  const value = useMemo(
    () => ({ requestNavigateToMode }),
    [requestNavigateToMode],
  );

  return (
    <ModeSwitchGuardContext.Provider value={value}>
      {children}
      <ModeSwitchConfirmDialog
        open={Boolean(pendingTo)}
        onConfirm={() => {
          void confirmSwitchMode();
        }}
        onCancel={cancelSwitchMode}
      />
    </ModeSwitchGuardContext.Provider>
  );
}

export function useModeSwitchGuard(): ModeSwitchGuardContextValue {
  const ctx = useContext(ModeSwitchGuardContext);
  if (!ctx) {
    throw new Error('useModeSwitchGuard must be used within ModeSwitchGuardProvider');
  }
  return ctx;
}

/**
 * Drop-in Link for order-mode hubs. Intercepts navigation so the cart guard can confirm.
 * Non-hub paths navigate normally through the same helper.
 */
export function ModeNavLink({ to, onClick, ...props }: LinkProps) {
  const { requestNavigateToMode } = useModeSwitchGuard();
  const target = typeof to === 'string' ? to : String(to);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    event.preventDefault();
    requestNavigateToMode(target);
  };

  return <Link to={to} onClick={handleClick} {...props} />;
}
