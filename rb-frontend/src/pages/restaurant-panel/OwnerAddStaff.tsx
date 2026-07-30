import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import { useBranchContext } from '@/hooks/useBranchContext';
import { getRestaurantInitials, type StaffPermissions } from '@/lib/staffAuth';
import { getBranches } from '@/services/restaurantService';
import staffApi from '@/services/staffApi';
import { cn } from '@/lib/utils';

import {
  PRIMARY,
  PRIMARY_DARK,
  PermissionToggleGrid,
  PermissionsDivider,
  ROLES,
  ROLE_PRESETS,
  STAFF_PASSWORD_RULES,
  SectionTitle,
  countEnabledPermissions,
  detectRoleFromPermissions,
  fieldInputClass,
  getPasswordStrength,
  getStaffPasswordRuleErrors,
  isStaffPasswordStrong,
  permissionFields,
  type StaffRole,
} from './staffFormShared';

const OwnerAddStaff = () => {
  const navigate = useNavigate();
  const { restaurantId, branchId: contextBranchId } = useBranchContext();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState<string>('');
  const [permissions, setPermissions] = useState<StaffPermissions>({ ...ROLE_PRESETS.manager });
  const [saving, setSaving] = useState(false);

  const activePreset = useMemo(() => detectRoleFromPermissions(permissions), [permissions]);

  const { data: branches = [] } = useQuery({
    queryKey: ['owner-branches', restaurantId],
    queryFn: () => getBranches(restaurantId!),
    enabled: Boolean(restaurantId),
  });

  const activeBranches = useMemo(() => branches.filter((b) => b.is_active), [branches]);

  useEffect(() => {
    if (branchId || activeBranches.length === 0) return;
    const preferred =
      contextBranchId && activeBranches.some((b) => b.id === contextBranchId)
        ? contextBranchId
        : activeBranches[0].id;
    setBranchId(String(preferred));
  }, [activeBranches, branchId, contextBranchId]);

  const enabledCount = useMemo(() => countEnabledPermissions(permissions), [permissions]);

  const passwordStrength = getPasswordStrength(password);
  const passwordRuleErrors = getStaffPasswordRuleErrors(password);

  const branchLabel = useMemo(() => {
    if (!branchId) return 'Select branch';
    return activeBranches.find((b) => String(b.id) === branchId)?.name ?? 'Branch';
  }, [branchId, activeBranches]);

  const displayName = name.trim() || 'Staff Name';
  const initials = getRestaurantInitials(name.trim() || 'SN');

  const applyRole = (role: StaffRole) => {
    setPermissions({ ...ROLE_PRESETS[role] });
  };

  const togglePermission = (key: keyof StaffPermissions, checked: boolean) => {
    setPermissions((prev) => ({ ...prev, [key]: checked }));
  };

  const handleSubmit = async () => {
    if (!restaurantId) return;
    if (!name.trim() || !username.trim()) {
      toast.error('Name and username are required');
      return;
    }
    if (!isStaffPasswordStrong(password)) {
      toast.error(passwordRuleErrors[0] ?? 'Password does not meet requirements');
      return;
    }
    if (!branchId) {
      toast.error('Select a branch for this staff member');
      return;
    }
    setSaving(true);
    try {
      await staffApi.create(restaurantId, {
        name: name.trim(),
        username: username.trim(),
        password,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        branch_id: Number(branchId),
        permissions,
      });
      toast.success('Staff member created');
      navigate('/restaurant-panel/staff');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create staff');
    } finally {
      setSaving(false);
    }
  };

  if (!restaurantId) {
    return (
      <OwnerPanelLayout>
        <p className="text-sm text-muted-foreground">Select a restaurant first.</p>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="mx-auto max-w-[1100px] font-body">
        {/* Page header */}
        <div
          className="mb-7 flex flex-col gap-4 border-b border-[#f0f0f0] pb-5 sm:flex-row sm:items-center sm:justify-between"
          style={{ marginBottom: 28 }}
        >
          <div>
            <p className="text-xs text-[#999]">Staff Management / Add New Member</p>
            <h1 className="mt-1 text-2xl font-bold text-[#1a1a1a]">Add Staff Member</h1>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/restaurant-panel/staff')}
              className="h-[38px] rounded-lg border border-[#D1D5DB] px-4 text-sm font-medium text-[#666] transition-all duration-200 ease-in-out hover:border-[#bbb] hover:bg-[#FAFAFA]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit()}
              className="h-[38px] rounded-lg px-5 text-sm font-semibold text-white transition-all duration-200 ease-in-out hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
              style={{ background: PRIMARY }}
            >
              {saving ? 'Creating...' : 'Create Staff Account'}
            </button>
          </div>
        </div>

        {/* Two-column layout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[65%_35%]">
          {/* Left — form card */}
          <div className="rounded-xl border border-[#F0F0F0] bg-white p-7">
            <SectionTitle>Account Information</SectionTitle>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="staff-name" className="mb-1.5 block text-[13px] text-[#555]">
                  Full name
                </label>
                <input
                  id="staff-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={fieldInputClass}
                  placeholder="e.g. Rahul Sharma"
                />
              </div>
              <div>
                <label htmlFor="staff-username" className="mb-1.5 block text-[13px] text-[#555]">
                  Username
                </label>
                <input
                  id="staff-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={fieldInputClass}
                  placeholder="e.g. rahul.s"
                />
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="staff-password" className="mb-1.5 block text-[13px] text-[#555]">
                Password
              </label>
              <div className="relative">
                <input
                  id="staff-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={cn(fieldInputClass, 'pr-10')}
                  placeholder="8+ chars, upper, lower, number, special"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#999] transition-colors duration-200 ease-in-out hover:text-[#666]"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2 flex gap-1.5">
                {STAFF_PASSWORD_RULES.map((rule, segment) => (
                  <div
                    key={rule.id}
                    className="h-1 flex-1 rounded-full transition-all duration-200 ease-in-out"
                    style={{
                      background:
                        passwordStrength > segment
                          ? `linear-gradient(90deg, ${PRIMARY}, ${PRIMARY_DARK})`
                          : '#E8E8E8',
                    }}
                  />
                ))}
              </div>
              {password.length > 0 ? (
                <ul className="mt-2 space-y-1" aria-live="polite">
                  {STAFF_PASSWORD_RULES.map((rule) => {
                    const ok = rule.test(password);
                    return (
                      <li
                        key={rule.id}
                        className={cn(
                          'text-[11px]',
                          ok ? 'text-emerald-600' : 'text-red-600',
                        )}
                      >
                        {ok ? '✓' : '✗'} {rule.label}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="staff-email" className="mb-1.5 block text-[13px] text-[#555]">
                  Email <span className="text-[#bbb]">(optional)</span>
                </label>
                <input
                  id="staff-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={fieldInputClass}
                  placeholder="staff@restaurant.com"
                />
              </div>
              <div>
                <label htmlFor="staff-phone" className="mb-1.5 block text-[13px] text-[#555]">
                  Phone <span className="text-[#bbb]">(optional)</span>
                </label>
                <input
                  id="staff-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={fieldInputClass}
                  placeholder="10-digit mobile"
                />
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="staff-branch" className="mb-1.5 block text-[13px] text-[#555]">
                Branch
              </label>
              <div className="relative">
                <select
                  id="staff-branch"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className={cn(fieldInputClass, 'appearance-none pr-10')}
                  required
                >
                  <option value="" disabled>
                    Select a branch
                  </option>
                  {activeBranches.map((branch) => (
                    <option key={branch.id} value={String(branch.id)}>
                      {branch.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  style={{ color: PRIMARY }}
                  aria-hidden
                />
              </div>
            </div>

            {/* Divider with label */}
            <PermissionsDivider />

            <PermissionToggleGrid permissions={permissions} onToggle={togglePermission} />
          </div>

          {/* Right — preview + role + tips */}
          <div className="space-y-5">
            {/* Staff preview card */}
            <div className="rounded-xl border border-[#F0F0F0] bg-white p-6 text-center">
              <div
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full text-xl font-bold text-white"
                style={{ background: `linear-gradient(135deg, ${PRIMARY}, ${PRIMARY_DARK})` }}
              >
                {initials}
              </div>
              <p className="mt-3 text-base font-semibold text-[#1a1a1a]">{displayName}</p>
              <p className="mt-0.5 text-sm text-[#999]">
                {username.trim() ? `@${username.trim()}` : '@username'}
              </p>
              <span
                className="mt-2 inline-block rounded-full px-3 py-1 text-xs font-medium"
                style={{
                  background: 'rgba(232,68,26,0.1)',
                  color: PRIMARY,
                  border: '1px solid rgba(232,68,26,0.2)',
                }}
              >
                {branchLabel}
              </span>

              <div className="mt-5 border-t border-[#F5F5F5] pt-4">
                <p className="text-xs text-[#666]">
                  <span className="font-semibold text-[#1a1a1a]">{enabledCount}</span> of{' '}
                  {permissionFields.length} modules enabled
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#F0F0F0]">
                  <div
                    className="h-full rounded-full transition-all duration-200 ease-in-out"
                    style={{
                      width: `${(enabledCount / permissionFields.length) * 100}%`,
                      background: `linear-gradient(90deg, ${PRIMARY}, ${PRIMARY_DARK})`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Role assignment card */}
            <div className="rounded-xl border border-[#F0F0F0] bg-white p-6">
              <SectionTitle>Access Level</SectionTitle>
              {activePreset === null ? (
                <p className="mb-3 text-xs font-medium text-[#888]">Custom — permissions no longer match a preset</p>
              ) : null}
              <div className="space-y-2.5">
                {ROLES.map((role) => {
                  const isSelected = activePreset === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => applyRole(role.id)}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-lg border p-3.5 text-left transition-all duration-200 ease-in-out',
                        isSelected
                          ? 'border-[rgba(232,68,26,0.45)] bg-[#FFF8F6]'
                          : 'border-[#EEEEEE] bg-white hover:border-[#E0E0E0]',
                      )}
                    >
                      <span className="text-xl" aria-hidden>
                        {role.icon}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-[#1a1a1a]">{role.label}</p>
                        <p className="mt-0.5 text-xs text-[#999]">{role.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tips card */}
            <div
              className="rounded-[10px] border p-4"
              style={{
                background: '#FFF4F0',
                borderColor: 'rgba(232,68,26,0.15)',
              }}
            >
              <p className="text-sm font-semibold" style={{ color: PRIMARY }}>
                💡 Tips
              </p>
              <ul className="mt-2 space-y-1.5 text-xs text-[#888]">
                <li>• Use a unique username — staff will use it to sign in at their branch URL.</li>
                <li>• Start with a role preset, then fine-tune individual module permissions.</li>
                <li>• Assign the branch where this staff member will sign in and work.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAddStaff;
