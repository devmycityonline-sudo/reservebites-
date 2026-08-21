export interface LocationData {
  lat: number;
  lng: number;
  area: string;
  city: string;
  /** False when auto-detected (GPS/IP); true when the user picked the location. */
  confirmed?: boolean;
}

export type LocationFailureReason = "permission_denied" | "unavailable" | "ip_lookup_failed" | null;
