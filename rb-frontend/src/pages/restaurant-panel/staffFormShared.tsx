import { cn } from '@/lib/utils';
import type { StaffPermissions } from '@/lib/staffAuth';

export const PRIMARY = '#E8441A';
export const PRIMARY_DARK = '#C0392B';

export type StaffRole = 'waiter' | 'manager' | 'kitchen';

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

export function IosToggle({
  checked,
  onChange,
  id,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  id: string;
}) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full transition-all duration-200 ease-in-out',
        checked ? 'bg-[#E8441A]' : 'bg-[#D1D5DB]',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ease-in-out',
          checked ? 'left-[22px]' : 'left-0.5',
        )}
      />
    </button>
  );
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

export function PermissionToggleGrid({
  permissions,
  onToggle,
}: {
  permissions: StaffPermissions;
  onToggle: (key: keyof StaffPermissions, checked: boolean) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {permissionFields.map(({ key, label, icon, description }) => {
        const enabled = permissions[key];
        return (
          <div
            key={key}
            role="button"
            tabIndex={0}
            onClick={() => onToggle(key, !enabled)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggle(key, !enabled);
              }
            }}
            className={cn(
              'flex cursor-pointer items-center justify-between rounded-[10px] border p-3.5 text-left transition-all duration-200 ease-in-out',
              enabled
                ? 'border-[rgba(232,68,26,0.2)] bg-[#FFF8F6]'
                : 'border-[#EEEEEE] bg-white hover:border-[#E0E0E0]',
            )}
          >
            <div className="min-w-0 pr-3">
              <div className="flex items-center gap-2">
                <span className="text-base" aria-hidden>
                  {icon}
                </span>
                <span className="text-sm font-bold text-[#1a1a1a]">{label}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#999]">{description}</p>
            </div>
            <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <IosToggle
                id={`perm-${key}`}
                checked={enabled}
                onChange={(checked) => onToggle(key, checked)}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
