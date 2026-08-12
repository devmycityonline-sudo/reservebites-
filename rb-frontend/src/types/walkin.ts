export type WalkInStatus = 'waiting' | 'called' | 'seated' | 'cancelled' | 'no_show';

export interface WalkInAssignedTable {
  id?: number;
  table_number: string;
  floor_name: string | null;
  capacity?: number;
  qr_token?: string | null;
}

export interface WalkInAvailableTable {
  id: number;
  table_number: string;
  capacity: number;
  min_capacity: number;
  floor_name: string | null;
}

export interface WalkInEntry {
  id: number;
  guest_name: string;
  guest_phone: string;
  party_size: number;
  queue_position: number;
  position_in_line: number | null;
  status: WalkInStatus;
  token: string;
  notes: string;
  assigned_table: WalkInAssignedTable | null;
  estimated_wait: number | null;
  wait_minutes: number | null;
  joined_at: string;
  called_at: string | null;
  seated_at?: string | null;
  available_tables: WalkInAvailableTable[];
}

export interface WalkInJoinPayload {
  guest_name: string;
  guest_phone: string;
  party_size: number;
  notes?: string;
  guest_latitude: number;
  guest_longitude: number;
  guest_accuracy_m?: number;
}

export interface WalkInJoinResponse {
  guest_name: string;
  guest_phone: string;
  party_size: number;
  token: string;
  queue_position: number;
  status: WalkInStatus;
  estimated_wait: number | null;
  joined_at: string;
}

export interface WalkInStatusResponse {
  token: string;
  guest_name: string;
  guest_phone: string;
  party_size: number;
  queue_position: number;
  position_in_line: number | null;
  status: WalkInStatus;
  estimated_wait: number | null;
  assigned_table: {
    table_number: string;
    floor_name: string | null;
    qr_token?: string | null;
  } | null;
  joined_at: string;
  called_at: string | null;
  branch: number;
  branch_walkin_token: string;
  restaurant_name: string;
  restaurant_slug: string;
  branch_name: string;
  latitude?: number | null;
  longitude?: number | null;
  restaurant_radius_m?: number | null;
  delivery_radius_km?: number | null;
  geofence_ready?: boolean;
}

export interface PublicWalkInBranch {
  id: number;
  name: string;
  restaurant_name: string;
  restaurant_slug: string;
  walkin_url: string;
  walkin_qr_token: string;
  latitude?: number | null;
  longitude?: number | null;
  restaurant_radius_m?: number | null;
  delivery_radius_km?: number | null;
  geofence_ready?: boolean;
}

export type WalkInQueueTab = 'waiting' | 'called' | 'history';
