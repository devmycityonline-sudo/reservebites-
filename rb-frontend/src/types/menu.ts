export type FoodType = 'veg' | 'non_veg' | 'egg' | 'jain' | 'vegan';

export type MenuItemType = 'standard' | 'combo';

export type MenuComboComponent = {
  id: number;
  component_item: number;
  component_name: string;
  quantity: number;
  variant: number | null;
  variant_name: string;
  unit_price: string;
  line_total: string;
  sort_order: number;
};

export type MenuComboComponentWrite = {
  component_item: number;
  quantity: number;
  variant?: number | null;
  sort_order?: number;
};

export type MenuItemVariant = {
  id: number;
  item: number;
  name: string;
  price: string;
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
};

export type AddOnOption = {
  id: number;
  group: number;
  name: string;
  price: string;
  is_active: boolean;
  sort_order: number;
};

export type AddOnGroup = {
  id: number;
  item: number;
  name: string;
  is_required: boolean;
  min_select: number;
  max_select: number;
  is_active: boolean;
  sort_order: number;
  options: AddOnOption[];
};

export type MenuItem = {
  id: number;
  category: number;
  branch: number;
  name: string;
  slug: string;
  description: string;
  image: string;
  food_type: FoodType;
  item_type: MenuItemType;
  base_price: string;
  discount_percent: string;
  discounted_price: string;
  is_available: boolean;
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
  prep_time_minutes: number | null;
  calories: number | null;
  tags: string[];
  created_at: string;
  updated_at: string;
  variants: MenuItemVariant[];
  addon_groups: AddOnGroup[];
  combo_components: MenuComboComponent[];
};

export type MenuCategory = {
  id: number;
  branch: number;
  branch_name?: string;
  restaurant_name?: string;
  food_category_id?: number | null;
  is_platform?: boolean;
  is_disabled_by_admin?: boolean;
  disabled_reason?: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  items?: MenuItem[];
  item_count?: number;
  active_item_count?: number;
};

export type MenuCategoryWrite = {
  name: string;
  description?: string;
  image?: string;
  sort_order?: number;
  is_active?: boolean;
};

export type MenuItemWrite = {
  category: number;
  name: string;
  description?: string;
  image?: string;
  food_type?: FoodType;
  item_type?: MenuItemType;
  base_price?: string | number;
  discount_percent?: string | number;
  is_available?: boolean;
  is_featured?: boolean;
  is_active?: boolean;
  sort_order?: number;
  prep_time_minutes?: number | null;
  calories?: number | null;
  tags?: string[];
  components?: MenuComboComponentWrite[];
};

export type MenuItemVariantWrite = {
  name: string;
  price: string | number;
  is_default?: boolean;
  is_active?: boolean;
  sort_order?: number;
};

export type AddOnGroupWrite = {
  name: string;
  is_required?: boolean;
  min_select?: number;
  max_select?: number;
  is_active?: boolean;
  sort_order?: number;
};

export type AddOnOptionWrite = {
  name: string;
  price?: string | number;
  is_active?: boolean;
  sort_order?: number;
};

export type CategoryReorderEntry = { id: number; sort_order: number };

export type MenuItemImportError = {
  row: number;
  category: string;
  item_name: string;
  field: string | null;
  message: string;
};

export type MenuItemImportResult = {
  imported: number;
  failed: number;
  categories_created: number;
  errors: MenuItemImportError[];
};
