export type Floor = {
  id: number;
  branch: number;
  name: string;
  display_order: number;
  is_active: boolean;
  table_count: number;
  created_at: string;
  updated_at: string;
};

export type FloorWrite = {
  name?: string;
  display_order?: number;
};

export type FloorReorderEntry = {
  id: number;
  display_order: number;
};
