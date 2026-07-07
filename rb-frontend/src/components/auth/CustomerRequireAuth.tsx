import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { useAuthModal } from "@/context/AuthModalContext";
import { Button } from "@/components/ui/button";
import { hasCustomerSession } from "@/lib/auth";

type CustomerRequireAuthProps = {
  children: React.ReactNode;
};

const CustomerRequireAuth = ({ children }: CustomerRequireAuthProps) => {
  const { isLoading } = useAuth();
  const { openLogin } = useAuthModal();
  const promptedRef = useRef(false);
  const customerAuthenticated = hasCustomerSession();

  useEffect(() => {
    if (isLoading || customerAuthenticated || promptedRef.current) return;
    promptedRef.current = true;
    openLogin();
  }, [customerAuthenticated, isLoading, openLogin]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!customerAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md space-y-4 text-center">
          <h2 className="text-xl font-heading font-bold">Sign in to continue</h2>
          <p className="text-sm text-muted-foreground">
            Log in or create an account to set your city and cuisine preferences.
          </p>
          <Button type="button" className="gradient-primary text-primary-foreground" onClick={() => openLogin()}>
            Sign in
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default CustomerRequireAuth;
