export type InventoryUnit = 'kg' | 'litre' | 'piece' | 'gram' | 'ml' | 'packet';
export type TransactionType =
  | 'IN'
  | 'OUT'
  | 'WASTE'
  | 'ADJUST'
  | 'REVERSAL'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN';
export type PurchaseUrgency = 'low' | 'medium' | 'high';
export type PurchaseStatus = 'pending' | 'approved' | 'rejected';
export type AuditStatus = 'draft' | 'in_progress' | 'completed';
export type POStatus = 'draft' | 'sent' | 'partially_received' | 'received' | 'cancelled';

export interface StockAuditLine {
  id: number;
  inventory_item: number;
  inventory_item_name: string;
  inventory_item_unit: string;
  system_qty: string;
  counted_qty: string | null;
  variance: string | null;
  notes: string;
}

export interface StockAudit {
  id: number;
  restaurant: number;
  branch: number;
  branch_name: string;
  initiated_by: number;
  initiated_by_name: string;
  status: AuditStatus;
  started_at: string;
  completed_at: string | null;
  lines: StockAuditLine[];
  variance_line_count: number;
}

export type TransferStatus =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'in_transit'
  | 'received'
  | 'cancelled';

export interface InventoryCategory {
  id: number;
  name: string;
  is_active: boolean;
}

export interface InventoryItem {
  id: number;
  name: string;
  category: number | null;
  category_name: string | null;
  unit: InventoryUnit;
  branch_id: number | null;
  current_qty: string;
  reorder_qty: string;
  cost_per_unit: string;
  allow_negative: boolean;
  is_active: boolean;
  is_low_stock: boolean;
}

export interface StockTransaction {
  id: number;
  inventory_item: number;
  inventory_item_name: string;
  branch: number;
  branch_name: string;
  transaction_type: TransactionType;
  quantity: string;
  supplier_name: string;
  notes: string;
  reference_order: number | null;
  reference_transfer: number | null;
  reference_audit: number | null;
  reference_grn: number | null;
  created_by_name: string;
  created_at: string;
}

export interface PurchaseRequest {
  id: number;
  inventory_item: number;
  inventory_item_name: string;
  branch: number;
  branch_name: string;
  requested_qty: string;
  urgency: PurchaseUrgency;
  status: PurchaseStatus;
  raised_by_name: string;
  approved_by_name: string | null;
  notes: string;
  created_at: string;
}

export interface LowStockAlert {
  id: number;
  inventory_item: number;
  item_name: string;
  branch: number;
  branch_name: string;
  current_qty: string;
  reorder_qty: string;
  is_resolved: boolean;
  created_at: string;
}

export interface StockTransferLine {
  id: number;
  inventory_item: number;
  inventory_item_name: string;
  inventory_item_unit: string;
  quantity_requested: string;
  quantity_sent: string | null;
  quantity_received: string | null;
}

export interface StockTransfer {
  id: number;
  source_branch: number;
  source_branch_name: string;
  destination_branch: number;
  destination_branch_name: string;
  status: TransferStatus;
  notes: string;
  requested_by_name: string;
  approved_by_name: string | null;
  received_by_name: string | null;
  requested_at: string;
  approved_at: string | null;
  sent_at: string | null;
  received_at: string | null;
  lines: StockTransferLine[];
}

/** Used by ingredients page — links menu dishes to stock items */
export interface MenuItemIngredient {
  id: number;
  menu_item: number;
  menu_item_name: string;
  inventory_item: number;
  inventory_item_name: string;
  inventory_item_unit: string;
  quantity_used: string;
}

export const INVENTORY_UNITS: { value: InventoryUnit; label: string }[] = [
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'litre', label: 'Litre' },
  { value: 'piece', label: 'Piece' },
  { value: 'gram', label: 'Gram' },
  { value: 'ml', label: 'Millilitre (ml)' },
  { value: 'packet', label: 'Packet' },
];

export const TRANSFER_STATUS_LABELS: Record<TransferStatus, string> = {
  requested: 'Requested',
  approved: 'Approved',
  rejected: 'Rejected',
  in_transit: 'In transit',
  received: 'Received',
  cancelled: 'Cancelled',
};

export interface VendorItem {
  id: number;
  inventory_item: number;
  inventory_item_name: string;
  inventory_item_unit: string;
  rate: string;
  is_preferred: boolean;
}

export interface Vendor {
  id: number;
  restaurant: number;
  name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  is_active: boolean;
  created_at: string;
  items: VendorItem[];
}

export interface PurchaseOrderLine {
  id: number;
  inventory_item: number;
  inventory_item_name: string;
  inventory_item_unit: string;
  ordered_qty: string;
  rate: string;
  received_qty: string;
  pending_qty: string;
}

export interface PurchaseOrder {
  id: number;
  restaurant: number;
  branch: number;
  branch_name: string;
  vendor: number;
  vendor_name: string;
  status: POStatus;
  created_by: number;
  created_by_name: string;
  expected_delivery_date: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
  lines: PurchaseOrderLine[];
}

export interface GRNLine {
  id: number;
  po_line_id: number;
  inventory_item_name: string;
  received_qty: string;
  rejected_qty: string;
  rejection_reason: string;
}

export interface GRN {
  id: number;
  purchase_order: number;
  received_by: number;
  received_by_name: string;
  received_at: string;
  notes: string;
  lines: GRNLine[];
}

export interface POVarianceLine {
  po_line_id: number;
  inventory_item_id: number;
  inventory_item_name: string;
  ordered_qty: string;
  received_qty: string;
  grn_received_qty: string;
  grn_rejected_qty: string;
  pending_qty: string;
}

export interface POVarianceRow {
  purchase_order_id: number;
  vendor_name: string;
  branch_id: number;
  branch_name: string;
  status: POStatus;
  expected_delivery_date: string | null;
  created_at: string;
  lines: POVarianceLine[];
}
