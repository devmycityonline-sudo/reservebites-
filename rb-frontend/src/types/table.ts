export type TableStatus = 'available' | 'reserved' | 'occupied' | 'cleaning' | 'inactive';

/** POS floor label from tables API (includes billing when order is ready). */
export type TableDisplayStatus = TableStatus | 'billing';

export type TableShape = 'square' | 'round' | 'rectangle';

export type MergeGroup = {
  id: string;
  label: string;
  primary_table_id: number;
  table_ids: number[];
  combined_capacity: number;
};

export type BranchStaffMember = {
  id: number;
  waiter_id: number;
  name: string;
  role: string;
};

/** Live unpaid dine-in order attached by the tables API from the database. */
export type TableActiveOrder = {
  id: number;
  order_number: string;
  status: string;
  payment_status: string;
  total_amount: string;
  created_at: string;
  number_of_guests: number | null;
  table_number: string;
  service_type: string;
  is_held: boolean;
};

export type Table = {
  id: number;
  branch: number;
  floor: number | null;
  floor_name: string | null;
  table_number: string;
  capacity: number;
  min_capacity: number;
  zone: string;
  shape: TableShape;
  position_x: number | null;
  position_y: number | null;
  status: TableStatus;
  /** Server-computed floor label from real table + order rows. */
  display_status?: TableDisplayStatus;
  guest_count: number;
  waiter_id: number | null;
  waiter_name: string | null;
  notes: string;
  qr_token: string;
  qr_url: string | null;
  qr_code_url: string | null;
  merge_group_id: string | null;
  is_merge_primary: boolean;
  merged_table_ids: number[];
  merged_table_numbers: string[];
  merged_group_capacity: number | null;
  merged_group_min_capacity: number | null;
  merge_group: MergeGroup | null;
  active_order?: TableActiveOrder | null;
  is_active: boolean;
  version: number;
  created_at: string;
  updated_at: string;
};

export type TableMergeResult = {
  merge_id: string;
  primary_table_id: number;
  table_ids: number[];
  combined_capacity: number;
  label: string;
};

export type TableSplitRow = {
  id: number;
  table_number: string;
  status: TableStatus;
  version: number;
};

export type TableSplitResult = {
  split_tables: TableSplitRow[];
};

export type TableWrite = {
  table_number: string;
  capacity: number;
  min_capacity?: number;
  zone?: string;
  shape?: TableShape;
  floor?: number | null;
  position_x?: number | null;
  position_y?: number | null;
};

export type TableStatusUpdate = {
  status: TableStatus;
  version: number;
};

export type TableBulkCreate = {
  count: number;
  starting_number: number | string;
  capacity: number;
  min_capacity?: number;
  zone?: string;
  floor?: number | null;
  shape?: TableShape;
};

export type TableMergeRequest = {
  table_ids: number[];
  primary_table_id: number;
};

export type TableQrInfo = {
  qr_token: string;
  qr_url: string;
  api_url: string;
};

export type PublicTable = {
  id: number;
  table_number: string;
  capacity: number;
  min_capacity: number;
  status: TableStatus;
  shape: TableShape;
  floor_name: string | null;
  branch_name: string;
  restaurant_name: string;
  branch_id: number;
  restaurant_slug: string;
};

export type ListTablesParams = {
  floor_id?: number | 'none';
  available_for?: number;
  /** When true, only tables assigned to the authenticated staff member (server-resolved). */
  assigned_to_me?: boolean;
};
