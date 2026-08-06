import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { useAuth } from "@/context/AuthContext";
import { getApiErrorMessage } from "@/lib/apiErrors";
import {
  authenticateWithGoogle,
  consumeGoogleReturnPath,
  parseGoogleCallbackParams,
  resolveGooglePostLoginDestination,
} from "@/lib/googleAuth";

const GoogleCallback = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [status, setStatus] = useState("Completing Google sign in...");
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const completeSignIn = async () => {
      const storedReturnPath = consumeGoogleReturnPath();
      const { code, codeVerifier, error } = parseGoogleCallbackParams();

      if (!code || !codeVerifier) {
        toast.error(error || "Google sign-in failed");
        navigate(storedReturnPath || "/", { replace: true });
        return;
      }

      try {
        setStatus("Verifying your account...");
        const data = await authenticateWithGoogle(code, codeVerifier);
        login(data.access, data.refresh, data.user);
        toast.success("Signed in with Google");
        const destination = resolveGooglePostLoginDestination({
          isNewUser: data.is_new_user === true,
          backendRedirectTo: data.user.redirect_to,
          storedReturnPath,
        });
        navigate(destination, { replace: true });
      } catch (err) {
        toast.error(getApiErrorMessage(err, "Google sign-in failed"));
        navigate(storedReturnPath || "/", { replace: true });
      }
    };

    void completeSignIn();
  }, [login, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">{status}</p>
      </div>
    </div>
  );
};

export default GoogleCallback;
