import { cn } from '@/lib/utils';
import type { StaffPermissions } from '@/lib/staffAuth';

export const PRIMARY = '#E8441A';
export const PRIMARY_DARK = '#C0392B';

export type StaffRole = 'waiter' | 'manager' | 'kitchen' | 'pos_manager';

export const ROLE_PRESETS: Record<StaffRole, StaffPermissions> = {
  waiter: {
    orders: true,
    menu: false,
    tables: true,
    reservations: false,
    takeaway: false,
    pos: false,
    kds: false,
    inventory: false,
  },
  manager: {
    orders: true,
    menu: true,
    tables: true,
    reservations: true,
    takeaway: true,
    pos: true,
    kds: true,
    inventory: true,
  },
  kitchen: {
    orders: false,
    menu: true,
    tables: false,
    reservations: false,
    takeaway: true,
    pos: false,
    kds: true,
    inventory: true,
  },
  // Needs menu/tables/orders so the POS UI can load categories, floor plan, and live orders.
  pos_manager: {
    orders: true,
    menu: true,
    tables: true,
    reservations: false,
    takeaway: false,
    pos: true,
    kds: false,
    inventory: false,
  },
};

export const ROLES: {
  id: StaffRole;
  label: string;
  icon: string;
  description: string;
}[] = [
  { id: 'waiter', label: 'Waiter', icon: '🍽️', description: 'Floor service, tables & orders' },
  { id: 'manager', label: 'Manager', icon: '👔', description: 'Full access across all modules' },
  { id: 'kitchen', label: 'Kitchen Staff', icon: '👨‍🍳', description: 'KDS, menu & takeaway prep' },
  {
    id: 'pos_manager',
    label: 'POS Manager',
    icon: '💳',
    description: 'POS register — menu, tables & orders',
  },
];

export const permissionFields: {
  key: keyof StaffPermissions;
  label: string;
  icon: string;
  description: string;
}[] = [
  { key: 'kds', label: 'Live Orders', icon: '📺', description: 'Kitchen display system' },
  { key: 'menu', label: 'Menu', icon: '📋', description: 'Edit menu items' },
  { key: 'tables', label: 'Tables', icon: '🪑', description: 'Table layout & status' },
  { key: 'reservations', label: 'Reservations', icon: '📅', description: 'Booking management' },
  { key: 'takeaway', label: 'Takeaway', icon: '🥡', description: 'Takeaway & drive-through' },
  { key: 'pos', label: 'POS', icon: '💳', description: 'Point of sale access' },
  { key: 'orders', label: 'Orders', icon: '🧾', description: 'Order history & tracking' },
  { key: 'inventory', label: 'Inventory', icon: '📦', description: 'Stock levels & wastage' },
];

export const PERMISSION_LABELS: Record<keyof StaffPermissions, string> = Object.fromEntries(
  permissionFields.map(({ key, label }) => [key, label]),
) as Record<keyof StaffPermissions, string>;

export const fieldInputClass =
  'h-11 w-full rounded-lg border border-[#E8E8E8] bg-[#FAFAFA] px-3.5 text-sm text-[#1a1a1a] outline-none transition-all duration-200 ease-in-out focus:border-[#E8441A] focus:shadow-[0_0_0_3px_rgba(232,68,26,0.1)]';

export const fieldInputErrorClass =
  'border-red-400 focus:border-red-500 focus:shadow-[0_0_0_3px_rgba(239,68,68,0.15)]';

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mt-1.5 text-[12px] font-medium text-red-600" role="alert">
      {message}
    </p>
  );
}

export function detectRoleFromPermissions(perms: StaffPermissions): StaffRole | null {
  for (const role of ROLES) {
    const preset = ROLE_PRESETS[role.id];
    const matches = (Object.keys(preset) as (keyof StaffPermissions)[]).every(
      (key) => perms[key] === preset[key],
    );
    if (matches) return role.id;
  }
  return null;
}

export function countEnabledPermissions(perms: StaffPermissions): number {
  return permissionFields.filter(({ key }) => perms[key]).length;
}

/** Matches backend `validate_staff_password_strength` in rb/staff_password_validation.py */
export const STAFF_PASSWORD_RULES = [
  {
    id: 'length',
    label: 'At least 8 characters',
    test: (value: string) => value.length >= 8,
  },
  {
    id: 'upper',
    label: 'At least one uppercase letter',
    test: (value: string) => /[A-Z]/.test(value),
  },
  {
    id: 'lower',
    label: 'At least one lowercase letter',
    test: (value: string) => /[a-z]/.test(value),
  },
  {
    id: 'digit',
    label: 'At least one number',
    test: (value: string) => /\d/.test(value),
  },
  {
    id: 'special',
    label: 'At least one special character',
    test: (value: string) => /[^A-Za-z0-9]/.test(value),
  },
] as const;

export function getStaffPasswordRuleErrors(password: string): string[] {
  return STAFF_PASSWORD_RULES.filter((rule) => !rule.test(password)).map((rule) => rule.label);
}

export function isStaffPasswordStrong(password: string): boolean {
  return getStaffPasswordRuleErrors(password).length === 0;
}

export function getPasswordStrength(password: string): number {
  if (!password) return 0;
  return STAFF_PASSWORD_RULES.filter((rule) => rule.test(password)).length;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2
      className="mb-5 border-l-2 pl-3 text-[13px] font-bold uppercase tracking-wide"
      style={{ borderColor: PRIMARY, color: PRIMARY }}
    >
      {children}
    </h2>
  );
}

/** Ordered labels for modules enabled by a fixed Access Level role. */
export function enabledPermissionLabels(role: StaffRole): string[] {
  const preset = ROLE_PRESETS[role];
  return permissionFields.filter(({ key }) => preset[key]).map(({ label }) => label);
}

export function PermissionsDivider() {
  return (
    <div className="relative my-8">
      <div className="absolute inset-0 flex items-center">
        <div className="w-full border-t border-[#F5F5F5]" />
      </div>
      <div className="relative flex justify-center">
        <span className="bg-white px-3 text-xs text-[#999]">Module Permissions</span>
      </div>
    </div>
  );
}

/**
 * Read-only Module Permissions grid (original card layout, no toggles).
 * ON/OFF styling is driven by role-derived `permissions` from ROLE_PRESETS.
 */
export function ModulePermissionsGrid({
  permissions,
}: {
  permissions: StaffPermissions | null;
}) {
  return (
    <div
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      data-testid="module-permissions-grid"
      aria-label="Module permissions for selected role"
      aria-live="polite"
    >
      {permissionFields.map(({ key, label, icon, description }) => {
        const enabled = Boolean(permissions?.[key]);
        return (
          <div
            key={key}
            data-testid={`module-perm-card-${key}`}
            data-enabled={enabled ? 'true' : 'false'}
            aria-disabled={!enabled}
            className={cn(
              'rounded-[10px] border p-3.5 text-left',
              enabled
                ? 'border-[rgba(232,68,26,0.2)] bg-[#FFF8F6]'
                : 'border-[#EEEEEE] bg-white opacity-55',
            )}
          >
            <div className="flex items-center gap-2">
              <span className="text-base" aria-hidden>
                {icon}
              </span>
              <span
                className={cn(
                  'text-sm font-bold',
                  enabled ? 'text-[#1a1a1a]' : 'text-[#888]',
                )}
              >
                {label}
              </span>
            </div>
            <p className={cn('mt-0.5 text-[11px]', enabled ? 'text-[#999]' : 'text-[#bbb]')}>
              {description}
            </p>
          </div>
        );
      })}
    </div>
  );
}
