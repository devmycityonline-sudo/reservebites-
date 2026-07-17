import { useEffect, useRef } from "react";

import { useAuthModal } from "@/context/AuthModalContext";

/**
 * Opens the centered login/signup AuthModal (not a bottom sheet).
 * Drop-in for older bottom-sheet call sites.
 */
const ProceedToPayLoginSheet = ({
  open,
  onOpenChange,
  onAuthenticated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAuthenticated?: () => void;
  title?: string;
  description?: string;
}) => {
  const { openLogin } = useAuthModal();
  const openedForRef = useRef(false);

  useEffect(() => {
    if (!open) {
      openedForRef.current = false;
      return;
    }
    if (openedForRef.current) return;
    openedForRef.current = true;
    openLogin(
      () => {
        onOpenChange(false);
        onAuthenticated?.();
      },
      () => {
        onOpenChange(false);
      },
    );
  }, [open, openLogin, onAuthenticated, onOpenChange]);

  return null;
};

export default ProceedToPayLoginSheet;
