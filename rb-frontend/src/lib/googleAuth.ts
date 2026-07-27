import api from "@/lib/axios";
import type { LoginResponse } from "@/types/auth";

/** Supports NEXT_PUBLIC_ (Next-style) and VITE_ (Vite default) env names. */
export const GOOGLE_CLIENT_ID =
  import.meta.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  "";

export const GOOGLE_CALLBACK_PATH = "/auth/google/callback";

/** Prefer env override so each environment matches Google Cloud Console exactly. */
export const getGoogleCallbackUrl = () =>
  import.meta.env.VITE_GOOGLE_REDIRECT_URI ||
  `${window.location.origin}${GOOGLE_CALLBACK_PATH}`;

export type GoogleCallbackParseResult = {
  token: string | null;
  error: string | null;
};

/**
 * Reads Google OAuth result from the callback URL.
 * Supports GIS `credential` query param and implicit-flow `#access_token` hash.
 */
export function parseGoogleCallbackParams(): GoogleCallbackParseResult {
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));

  const oauthError = search.get("error_description") || search.get("error") || hash.get("error");
  if (oauthError) {
    return { token: null, error: oauthError };
  }

  const credential = search.get("credential");
  if (credential) {
    return { token: credential, error: null };
  }

  const accessToken = hash.get("access_token");
  if (accessToken) {
    return { token: accessToken, error: null };
  }

  if (search.get("code")) {
    return {
      token: null,
      error: "Authorization code received. Add this redirect URI in Google Cloud Console and use token or credential response.",
    };
  }

  return { token: null, error: "No Google credential or access token found in callback URL." };
}

export async function authenticateWithGoogle(token: string): Promise<LoginResponse> {
  const { data } = await api.post<LoginResponse>("/api/auth/customer/google/", {
    id_token: token,
  });
  return data;
}

/** Redirect-based Google sign-in; callback page reads `#access_token` or `?credential`. */
export function redirectToGoogleSignIn() {
  if (!GOOGLE_CLIENT_ID) {
    throw new Error("Google client ID is not configured");
  }

  const REDIRECT_URI =
    import.meta.env.VITE_GOOGLE_REDIRECT_URI ||
    `${window.location.origin}/auth/google/callback`;

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "token",
    scope: "openid email profile",
    include_granted_scopes: "true",
    prompt: "select_account",
  });

  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}
