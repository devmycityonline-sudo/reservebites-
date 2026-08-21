import api from "@/lib/axios";
import { isGuestCheckoutResumePath } from "@/lib/guestCheckoutPaths";
import type { LoginResponse } from "@/types/auth";

/** Supports NEXT_PUBLIC_ (Next-style) and VITE_ (Vite default) env names. */
export const GOOGLE_CLIENT_ID =
  import.meta.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  "";

export const GOOGLE_CALLBACK_PATH = "/auth/google/callback";

const PKCE_VERIFIER_KEY = "rb_google_pkce_verifier";
export const GOOGLE_RETURN_PATH_KEY = "rb_google_return_path";

/** Prefer env override so each environment matches Google Cloud Console exactly. */
export const getGoogleCallbackUrl = () =>
  import.meta.env.VITE_GOOGLE_REDIRECT_URI ||
  `${window.location.origin}${GOOGLE_CALLBACK_PATH}`;

export type GoogleCallbackParseResult = {
  code: string | null;
  codeVerifier: string | null;
  error: string | null;
};

function base64UrlEncode(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < view.length; i += 1) {
    binary += String.fromCharCode(view[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function generateCodeVerifier(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(digest);
}

/** Only allow same-origin relative paths (no open redirects). */
export function sanitizeGoogleReturnPath(path: string | null | undefined): string | null {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//")) return null;
  if (trimmed.startsWith(GOOGLE_CALLBACK_PATH)) return null;
  return trimmed;
}

export function storeGoogleReturnPath(path?: string): void {
  const candidate =
    path ??
    `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const safe = sanitizeGoogleReturnPath(candidate);
  if (safe) {
    sessionStorage.setItem(GOOGLE_RETURN_PATH_KEY, safe);
  } else {
    sessionStorage.removeItem(GOOGLE_RETURN_PATH_KEY);
  }
}

/** Read and clear the stored post-Google return path. */
export function consumeGoogleReturnPath(): string | null {
  const raw = sessionStorage.getItem(GOOGLE_RETURN_PATH_KEY);
  sessionStorage.removeItem(GOOGLE_RETURN_PATH_KEY);
  return sanitizeGoogleReturnPath(raw);
}

/**
 * Reads Google OAuth authorization-code result from the callback URL
 * and the PKCE verifier from sessionStorage.
 */
export function parseGoogleCallbackParams(): GoogleCallbackParseResult {
  const search = new URLSearchParams(window.location.search);

  const oauthError = search.get("error_description") || search.get("error");
  if (oauthError) {
    sessionStorage.removeItem(PKCE_VERIFIER_KEY);
    return { code: null, codeVerifier: null, error: oauthError };
  }

  const code = search.get("code");
  const codeVerifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
  sessionStorage.removeItem(PKCE_VERIFIER_KEY);

  if (!code) {
    return {
      code: null,
      codeVerifier: null,
      error: "No Google authorization code found in callback URL.",
    };
  }

  if (!codeVerifier) {
    return {
      code: null,
      codeVerifier: null,
      error: "Missing PKCE verifier. Please start Google sign-in again.",
    };
  }

  return { code, codeVerifier, error: null };
}

export async function authenticateWithGoogle(
  code: string,
  codeVerifier: string,
): Promise<LoginResponse> {
  const { data } = await api.post<LoginResponse>("/api/auth/customer/google/", {
    code,
    code_verifier: codeVerifier,
    redirect_uri: getGoogleCallbackUrl(),
  });
  return data;
}

/**
 * Resolve where to send the user after Google auth.
 * Precedence: guest checkout resume path > onboarding (new user) > stored return path > backend redirect_to > `/`.
 */
export function resolveGooglePostLoginDestination(options: {
  isNewUser?: boolean;
  backendRedirectTo?: string | null;
  storedReturnPath?: string | null;
}): string {
  const stored = sanitizeGoogleReturnPath(options.storedReturnPath);
  if (stored && isGuestCheckoutResumePath(stored)) return stored;
  if (options.isNewUser === true) return "/onboarding";
  if (stored) return stored;
  const backend = sanitizeGoogleReturnPath(options.backendRedirectTo);
  if (backend) return backend;
  return "/";
}

/** Redirect-based Google sign-in (authorization code + PKCE). */
export async function redirectToGoogleSignIn(returnPath?: string) {
  if (!GOOGLE_CLIENT_ID) {
    throw new Error("Google client ID is not configured");
  }

  storeGoogleReturnPath(returnPath);

  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  sessionStorage.setItem(PKCE_VERIFIER_KEY, codeVerifier);

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: getGoogleCallbackUrl(),
    response_type: "code",
    scope: "openid email profile",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    include_granted_scopes: "true",
    prompt: "select_account",
  });

  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}
