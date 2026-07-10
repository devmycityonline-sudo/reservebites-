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
