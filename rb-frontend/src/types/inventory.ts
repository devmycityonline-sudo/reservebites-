export type InventoryUnit = 'kg' | 'litre' | 'piece' | 'gram' | 'ml' | 'packet';
export type TransactionType = 'IN' | 'OUT' | 'WASTE' | 'ADJUST';
export type PurchaseUrgency = 'low' | 'medium' | 'high';
export type PurchaseStatus = 'pending' | 'approved' | 'rejected';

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
  current_qty: string;
  reorder_qty: string;
  cost_per_unit: string;
  is_active: boolean;
  is_low_stock: boolean;
}

export interface StockTransaction {
  id: number;
  inventory_item: number;
  inventory_item_name: string;
  transaction_type: TransactionType;
  quantity: string;
  supplier_name: string;
  notes: string;
  reference_order: number | null;
  created_by_name: string;
  created_at: string;
}

export interface PurchaseRequest {
  id: number;
  inventory_item: number;
  inventory_item_name: string;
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
  current_qty: string;
  reorder_qty: string;
  is_resolved: boolean;
  created_at: string;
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
