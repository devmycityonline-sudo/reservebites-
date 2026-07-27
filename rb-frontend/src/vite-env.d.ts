/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_GOOGLE_CLIENT_ID: string;
  readonly VITE_GOOGLE_REDIRECT_URI: string;
  readonly VITE_GOOGLE_MAPS_API_KEY: string;
  readonly VITE_OLA_MAPS_API_KEY: string;
  readonly NEXT_PUBLIC_GOOGLE_CLIENT_ID: string;
  readonly VITE_LOCATIONIQ_TOKEN: string;
  readonly VITE_SITE_ACCESS_PASSWORD: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
