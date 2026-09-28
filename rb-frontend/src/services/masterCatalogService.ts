import api from '@/lib/axios';
import type { FoodType } from '@/types/menu';

export interface MasterFoodItem {
  id: number;
  name: string;
  category: number | null;
  category_name?: string;
  food_type: FoodType;
  image: string | null;
  image_url: string;
  photos?: string[];
  description: string;
  tags: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MasterItemSearchParams {
  q?: string;
  category_id?: number | string;
  food_type?: FoodType;
}

export interface AdminMasterItemListParams {
  q?: string;
  category?: number | string;
  food_type?: FoodType;
  is_active?: boolean;
}

export const masterCatalogApi = {
  search: (params: MasterItemSearchParams) =>
    api.get<MasterFoodItem[]>('/api/menu/master-items/', { params }),

  listAdmin: (params?: AdminMasterItemListParams) =>
    api.get<MasterFoodItem[]>('/api/menu/admin/master-items/', { params }),

  createAdmin: (formData: FormData) =>
    api.post<MasterFoodItem>('/api/menu/admin/master-items/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  updateAdmin: (id: number, formData: FormData) =>
    api.put<MasterFoodItem>(`/api/menu/admin/master-items/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  deleteAdmin: (id: number) => api.delete(`/api/menu/admin/master-items/${id}/`),
};
