import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import OwnerMenuItemDialog, {
  emptyItemForm,
  type ItemFormState,
} from '@/components/menu/OwnerMenuItemDialog';
import type { MenuCategory, MenuItem } from '@/types/menu';

vi.mock('@/components/panel/UploadDropzone', () => ({
  default: () => <div data-testid="upload-dropzone" />,
}));

const category: MenuCategory = {
  id: 1,
  branch: 10,
  name: 'Pizza',
  slug: 'pizza',
  description: '',
  image: '',
  sort_order: 0,
  is_active: true,
  is_disabled_by_admin: false,
  food_category: null,
};

const editingItem: MenuItem = {
  id: 42,
  branch: 10,
  category: 1,
  name: 'Margherita',
  slug: 'margherita',
  description: '',
  image: '',
  food_type: 'veg',
  item_type: 'standard',
  base_price: '0',
  discount_percent: '0',
  discounted_price: '0',
  is_available: true,
  is_featured: false,
  is_active: true,
  sort_order: 0,
  prep_time_minutes: null,
  calories: null,
  tags: [],
  variants: [
    {
      id: 1,
      item: 42,
      name: 'Regular',
      price: '199.00',
      is_default: true,
      is_active: true,
      sort_order: 0,
    },
    {
      id: 2,
      item: 42,
      name: 'Large',
      price: '249.00',
      is_default: false,
      is_active: true,
      sort_order: 1,
    },
  ],
  addon_groups: [],
  combo_components: [],
};

const displayVariants = editingItem.variants.map((variant) => ({
  key: String(variant.id),
  name: variant.name,
  price: variant.price,
  is_default: variant.is_default,
}));

function createDialogProps(
  overrides: Partial<React.ComponentProps<typeof OwnerMenuItemDialog>> = {},
) {
  const itemForm = emptyItemForm(1);
  const setItemForm = vi.fn() as React.Dispatch<React.SetStateAction<ItemFormState>>;

  return {
    open: true,
    onOpenChange: vi.fn(),
    editingItem: null,
    itemForm,
    setItemForm,
    imageFile: null,
    setImageFile: vi.fn(),
    selectableCategories: [category],
    saving: false,
    onSave: vi.fn(),
    displayVariants: [] as typeof displayVariants,
    variantForm: { name: '', price: '', is_default: false },
    setVariantForm: vi.fn(),
    onAddVariant: vi.fn(),
    onUpdateVariant: vi.fn(),
    onRemoveVariant: vi.fn(),
    displayAddonGroups: [],
    extraForm: { name: '', price: '' },
    setExtraForm: vi.fn(),
    onAddExtra: vi.fn(),
    groupForm: { name: '', is_required: false },
    setGroupForm: vi.fn(),
    onAddAddonGroup: vi.fn(),
    onRemoveAddonGroup: vi.fn(),
    optionForms: {},
    setOptionForms: vi.fn(),
    onAddAddonOption: vi.fn(),
    onUpdateAddonOption: vi.fn(),
    onRemoveAddonOption: vi.fn(),
    itemType: 'standard' as const,
    setItemType: vi.fn(),
    comboRows: [],
    setComboRows: vi.fn(),
    standardMenuItems: [],
    categoryNameById: { 1: 'Pizza' },
    ...overrides,
  };
}

describe('OwnerMenuItemDialog tab state', () => {
  it('shows all three tabs for a brand-new standard item', () => {
    render(<OwnerMenuItemDialog {...createDialogProps()} />);

    expect(screen.getByRole('button', { name: /Item details/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Size options/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Extras/i })).toBeInTheDocument();
    expect(screen.getByText('Basic information')).toBeInTheDocument();
  });

  it('resets to Item details with all tabs after closing an edited item and opening create', () => {
    const props = createDialogProps({
      editingItem,
      displayVariants,
    });
    const { rerender } = render(<OwnerMenuItemDialog {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Size options/i }));
    expect(screen.getByText('Size / portion variants')).toBeInTheDocument();

    rerender(<OwnerMenuItemDialog {...props} open={false} />);
    rerender(
      <OwnerMenuItemDialog
        {...createDialogProps({
          open: true,
          editingItem: null,
          displayVariants: [],
        })}
      />,
    );

    expect(screen.getByRole('button', { name: /Item details/i })).toHaveClass('bg-orange-500');
    expect(screen.getByText('Basic information')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Size options/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Extras/i })).toBeInTheDocument();
    expect(screen.queryByText('Size / portion variants')).not.toBeInTheDocument();
  });
});
