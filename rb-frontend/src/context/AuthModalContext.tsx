import { createContext, useCallback, useContext, useRef, useState } from "react";
import { AuthModalManager } from "@/components/auth/AuthModalManager";

export type AuthModalView = "closed" | "login" | "signup";

interface AuthModalContextValue {
  openLogin: (onSuccess?: () => void, onDismiss?: () => void) => void;
  openSignup: (onSuccess?: () => void, onDismiss?: () => void) => void;
  close: () => void;
}

const AuthModalContext = createContext<AuthModalContextValue | null>(null);

export const AuthModalProvider = ({ children }: { children: React.ReactNode }) => {
  const [activeView, setActiveView] = useState<AuthModalView>("closed");
  const [sessionKey, setSessionKey] = useState(0);
  const onSuccessRef = useRef<(() => void) | null>(null);
  const onDismissRef = useRef<(() => void) | null>(null);

  const close = useCallback(() => {
    const dismiss = onDismissRef.current;
    onSuccessRef.current = null;
    onDismissRef.current = null;
    setActiveView("closed");
    dismiss?.();
  }, []);

  const openLogin = useCallback((onSuccess?: () => void, onDismiss?: () => void) => {
    onSuccessRef.current = onSuccess ?? null;
    onDismissRef.current = onDismiss ?? null;
    setSessionKey((key) => key + 1);
    setActiveView("login");
  }, []);

  const openSignup = useCallback((onSuccess?: () => void, onDismiss?: () => void) => {
    onSuccessRef.current = onSuccess ?? null;
    onDismissRef.current = onDismiss ?? null;
    setSessionKey((key) => key + 1);
    setActiveView("signup");
  }, []);

  const handleAuthSuccess = useCallback(() => {
    // Capture before closing so close()/dismiss cannot wipe the resume callback.
    const callback = onSuccessRef.current;
    onSuccessRef.current = null;
    onDismissRef.current = null;
    setActiveView("closed");
    callback?.();
  }, []);

  const setActiveViewSafe = useCallback(
    (view: AuthModalView) => {
      if (view === "closed") {
        close();
      } else {
        setActiveView(view);
      }
    },
    [close],
  );

  return (
    <AuthModalContext.Provider value={{ openLogin, openSignup, close }}>
      {children}
      <AuthModalManager
        activeView={activeView}
        setActiveView={setActiveViewSafe}
        onAuthSuccess={handleAuthSuccess}
        sessionKey={sessionKey}
      />
    </AuthModalContext.Provider>
  );
};

export const useAuthModal = () => {
  const ctx = useContext(AuthModalContext);
  if (!ctx) throw new Error("useAuthModal must be used within AuthModalProvider");
  return ctx;
};
