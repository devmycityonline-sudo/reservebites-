import type { AxiosResponse } from 'axios';

import api from '@/lib/axios';
import type {
  AddOnGroup,
  AddOnGroupWrite,
  AddOnOption,
  AddOnOptionWrite,
  CategoryReorderEntry,
  MenuCategory,
  MenuCategoryWrite,
  MenuItem,
  MenuItemImportResult,
  MenuItemVariant,
  MenuItemVariantWrite,
  MenuItemWrite,
} from '@/types/menu';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  count?: number;
};

function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data;
}

function unwrapList<T>(response: AxiosResponse<ApiEnvelope<T[]>>): T[] {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || 'Request failed'));
  }
  return response.data.data ?? [];
}

export function getActiveBranchId(): number | null {
  const stored = localStorage.getItem('rb_owner_active_branch_id');
  if (!stored) return null;
  const parsed = Number(stored);
  return Number.isFinite(parsed) ? parsed : null;
}

// Re-export from restaurantService for convenience
export { getActiveRestaurantId } from '@/services/restaurantService';

export const getMenuCategories = (branchId: number) =>
  api
    .get<ApiEnvelope<MenuCategory[]>>(`/api/menu/branches/${branchId}/categories/`)
    .then(unwrapList);

export const toggleMenuGlobalCategory = (
  branchId: number,
  foodCategoryId: number,
  enabled: boolean,
) =>
  api
    .post<ApiEnvelope<MenuCategory>>(`/api/menu/branches/${branchId}/categories/toggle/`, {
      food_category_id: foodCategoryId,
      enabled,
    })
    .then(unwrap);

export const createMenuCategory = (branchId: number, body: MenuCategoryWrite) =>
  api
    .post<ApiEnvelope<MenuCategory>>(`/api/menu/branches/${branchId}/categories/`, body)
    .then(unwrap);

export const updateMenuCategory = (branchId: number, categoryId: number, body: Partial<MenuCategoryWrite>) =>
  api
    .patch<ApiEnvelope<MenuCategory>>(`/api/menu/branches/${branchId}/categories/${categoryId}/`, body)
    .then(unwrap);

export const deleteMenuCategory = (branchId: number, categoryId: number) =>
  api
    .delete<ApiEnvelope<{ message: string }>>(`/api/menu/branches/${branchId}/categories/${categoryId}/`)
    .then(unwrap);

export const reorderMenuCategories = (branchId: number, payload: CategoryReorderEntry[]) =>
  api
    .post<ApiEnvelope<{ updated_ids: number[]; message: string }>>(
      `/api/menu/branches/${branchId}/categories/reorder/`,
      payload,
    )
    .then(unwrap);

export const importMenuFromBranch = (
  branchId: number,
  sourceBranchId: number,
  overwrite = false,
) =>
  api
    .post<
      ApiEnvelope<{
        source_branch_id: number;
        target_branch_id: number;
        created_items: number;
        updated_items: number;
        overwrite: boolean;
      }>
    >(`/api/menu/branches/${branchId}/import-menu/`, {
      source_branch_id: sourceBranchId,
      overwrite,
    })
    .then(unwrap);

export const uploadMenuItemImage = (branchId: number, file: File) => {
  const formData = new FormData();
  formData.append('image', file);
  return api
    .post<ApiEnvelope<{ url: string }>>(`/api/menu/branches/${branchId}/items/upload-image/`, formData)
    .then(unwrap);
};

export const importMenuItemsCsv = (branchId: number, file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  return api
    .post<ApiEnvelope<MenuItemImportResult>>(`/api/menu/branches/${branchId}/items/import/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    .then(unwrap);
};

export const getMenuItems = (
  branchId: number,
  params?: { category?: number; food_type?: string; is_available?: boolean; is_featured?: boolean },
) =>
  api
    .get<ApiEnvelope<MenuItem[]>>(`/api/menu/branches/${branchId}/items/`, {
      params: {
        ...(params?.category != null ? { category: params.category } : {}),
        ...(params?.food_type ? { food_type: params.food_type } : {}),
        ...(params?.is_available != null ? { is_available: String(params.is_available) } : {}),
        ...(params?.is_featured != null ? { is_featured: String(params.is_featured) } : {}),
      },
    })
    .then(unwrapList);

export const createMenuItem = (branchId: number, body: MenuItemWrite) =>
  api
    .post<ApiEnvelope<MenuItem>>(`/api/menu/branches/${branchId}/items/`, body)
    .then(unwrap);

export const updateMenuItem = (branchId: number, itemId: number, body: Partial<MenuItemWrite>) =>
  api
    .patch<ApiEnvelope<MenuItem>>(`/api/menu/branches/${branchId}/items/${itemId}/`, body)
    .then(unwrap);

export const deleteMenuItem = (branchId: number, itemId: number) =>
  api
    .delete<ApiEnvelope<{ message: string }>>(`/api/menu/branches/${branchId}/items/${itemId}/`)
    .then(unwrap);

export const toggleMenuItemAvailability = (branchId: number, itemId: number) =>
  api
    .post<ApiEnvelope<MenuItem>>(`/api/menu/branches/${branchId}/items/${itemId}/toggle_availability/`)
    .then(unwrap);

export const getMenuItemVariants = (itemId: number) =>
  api.get<ApiEnvelope<MenuItemVariant[]>>(`/api/menu/items/${itemId}/variants/`).then(unwrapList);

export const createMenuItemVariant = (itemId: number, body: MenuItemVariantWrite) =>
  api
    .post<ApiEnvelope<MenuItemVariant>>(`/api/menu/items/${itemId}/variants/`, body)
    .then(unwrap);

export const updateMenuItemVariant = (itemId: number, variantId: number, body: Partial<MenuItemVariantWrite>) =>
  api
    .patch<ApiEnvelope<MenuItemVariant>>(`/api/menu/items/${itemId}/variants/${variantId}/`, body)
    .then(unwrap);

export const deleteMenuItemVariant = (itemId: number, variantId: number) =>
  api
    .delete<ApiEnvelope<{ message: string }>>(`/api/menu/items/${itemId}/variants/${variantId}/`)
    .then(unwrap);

export const getAddOnGroups = (itemId: number) =>
  api.get<ApiEnvelope<AddOnGroup[]>>(`/api/menu/items/${itemId}/addon-groups/`).then(unwrapList);

export const createAddOnGroup = (itemId: number, body: AddOnGroupWrite) =>
  api
    .post<ApiEnvelope<AddOnGroup>>(`/api/menu/items/${itemId}/addon-groups/`, body)
    .then(unwrap);

export const updateAddOnGroup = (itemId: number, groupId: number, body: Partial<AddOnGroupWrite>) =>
  api
    .patch<ApiEnvelope<AddOnGroup>>(`/api/menu/items/${itemId}/addon-groups/${groupId}/`, body)
    .then(unwrap);

export const deleteAddOnGroup = (itemId: number, groupId: number) =>
  api
    .delete<ApiEnvelope<{ message: string }>>(`/api/menu/items/${itemId}/addon-groups/${groupId}/`)
    .then(unwrap);

export const getAddOnOptions = (groupId: number) =>
  api.get<ApiEnvelope<AddOnOption[]>>(`/api/menu/addon-groups/${groupId}/options/`).then(unwrapList);

export const createAddOnOption = (groupId: number, body: AddOnOptionWrite) =>
  api
    .post<ApiEnvelope<AddOnOption>>(`/api/menu/addon-groups/${groupId}/options/`, body)
    .then(unwrap);

export const updateAddOnOption = (groupId: number, optionId: number, body: Partial<AddOnOptionWrite>) =>
  api
    .patch<ApiEnvelope<AddOnOption>>(`/api/menu/addon-groups/${groupId}/options/${optionId}/`, body)
    .then(unwrap);

export const deleteAddOnOption = (groupId: number, optionId: number) =>
  api
    .delete<ApiEnvelope<{ message: string }>>(`/api/menu/addon-groups/${groupId}/options/${optionId}/`)
    .then(unwrap);

export const listAllBranchMenuCategories = (params?: {
  flagged?: boolean;
  branch_id?: number;
  restaurant_id?: number;
  search?: string;
}) =>
  api
    .get<ApiEnvelope<MenuCategory[]>>('/api/menu/categories/all/', { params })
    .then(unwrapList);

export const disableBranchMenuCategory = (
  branchId: number,
  categoryId: number,
  reason?: string,
) =>
  api
    .post<ApiEnvelope<null>>(`/api/menu/branches/${branchId}/categories/${categoryId}/disable/`, {
      reason: reason || '',
    })
    .then(unwrap);

export const enableBranchMenuCategory = (branchId: number, categoryId: number) =>
  api
    .post<ApiEnvelope<null>>(`/api/menu/branches/${branchId}/categories/${categoryId}/enable/`)
    .then(unwrap);

export const unlinkBranchMenuCategory = (branchId: number, categoryId: number) =>
  api
    .delete<ApiEnvelope<null>>(`/api/menu/branches/${branchId}/categories/${categoryId}/unlink/`)
    .then(unwrap);
