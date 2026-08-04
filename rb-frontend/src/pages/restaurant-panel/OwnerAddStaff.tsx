import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronDown, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StaffPosPinSection from '@/components/staff/StaffPosPinSection';
import { useBranchContext } from '@/hooks/useBranchContext';
import { getRestaurantInitials } from '@/lib/staffAuth';
import { getBranches } from '@/services/restaurantService';
import staffApi, { ApiRequestError, type StaffMember } from '@/services/staffApi';
import { cn } from '@/lib/utils';

import {
  PRIMARY,
  PRIMARY_DARK,
  FieldError,
  ModulePermissionsGrid,
  PermissionsDivider,
  ROLES,
  ROLE_PRESETS,
  STAFF_PASSWORD_RULES,
  SectionTitle,
  fieldInputClass,
  fieldInputErrorClass,
  getPasswordStrength,
  getStaffPasswordRuleErrors,
  isStaffPasswordStrong,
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
  const [selectedRole, setSelectedRole] = useState<StaffRole>('manager');
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdStaff, setCreatedStaff] = useState<StaffMember | null>(null);
  const [hasPosPin, setHasPosPin] = useState(false);

  const permissions = ROLE_PRESETS[selectedRole];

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

  const passwordStrength = getPasswordStrength(password);
  const passwordRuleErrors = getStaffPasswordRuleErrors(password);

  const branchLabel = useMemo(() => {
    if (!branchId) return 'Select branch';
    return activeBranches.find((b) => String(b.id) === branchId)?.name ?? 'Branch';
  }, [branchId, activeBranches]);

  const displayName = name.trim() || 'Staff Name';
  const initials = getRestaurantInitials(name.trim() || 'SN');

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const applyRole = (role: StaffRole) => {
    setSelectedRole(role);
    clearFieldError('role');
  };

  const goToStaffList = () => {
    navigate('/restaurant-panel/staff');
  };

  const handleSubmit = async () => {
    if (!restaurantId) return;
    const nextLocal: Record<string, string> = {};
    if (!name.trim()) nextLocal.name = 'Full name is required';
    if (!username.trim()) nextLocal.username = 'Username is required';
    if (!isStaffPasswordStrong(password)) {
      nextLocal.password = passwordRuleErrors[0] ?? 'Password does not meet requirements';
    }
    if (!branchId) nextLocal.branch_id = 'Select a branch for this staff member';
    if (!selectedRole) nextLocal.role = 'Select an Access Level role';
    if (Object.keys(nextLocal).length) {
      setFieldErrors(nextLocal);
      toast.error('Please fix the highlighted fields');
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const created = await staffApi.create(restaurantId, {
        name: name.trim(),
        username: username.trim(),
        password,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        branch_id: Number(branchId),
        role: selectedRole,
      });
      setCreatedStaff(created);
      setHasPosPin(Boolean(created.has_pos_pin));
      toast.success('Staff member created');
    } catch (err) {
      if (err instanceof ApiRequestError && Object.keys(err.fields).length > 0) {
        setFieldErrors(err.fields);
        toast.error('Please fix the highlighted fields');
      } else {
        toast.error(err instanceof Error ? err.message : 'Failed to create staff');
      }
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

  if (createdStaff) {
    const createdBranchId =
      createdStaff.branch != null
        ? createdStaff.branch
        : branchId
          ? Number(branchId)
          : null;
    const posEnabled = Boolean(createdStaff.permissions?.pos ?? permissions.pos);

    return (
      <OwnerPanelLayout>
        <div className="mx-auto max-w-[640px] font-body">
          <div className="mb-7 border-b border-[#f0f0f0] pb-5">
            <p className="text-xs text-[#999]">Staff Management / Add New Member</p>
            <h1 className="mt-1 text-2xl font-bold text-[#1a1a1a]">Staff account created</h1>
          </div>

          <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                {createdStaff.name} (@{createdStaff.username}) is ready
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                Assign a POS PIN now if they will use POS, or skip and set it later from Edit Staff.
              </p>
            </div>
          </div>

          <StaffPosPinSection
            restaurantId={restaurantId}
            staffId={createdStaff.id}
            branchId={createdBranchId}
            posEnabled={posEnabled}
            hasPosPin={hasPosPin}
            onHasPosPinChange={setHasPosPin}
            allowRevoke
          />

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={goToStaffList}
              className="h-[38px] rounded-lg px-5 text-sm font-semibold text-white transition-all duration-200 ease-in-out hover:opacity-95"
              style={{ background: PRIMARY }}
            >
              {hasPosPin ? 'Done' : posEnabled ? 'Skip for now' : 'Continue to staff list'}
            </button>
          </div>
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="mx-auto max-w-[1100px] font-body">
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

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[65%_35%]">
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
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError('name');
                  }}
                  aria-invalid={Boolean(fieldErrors.name)}
                  className={cn(fieldInputClass, fieldErrors.name && fieldInputErrorClass)}
                  placeholder="e.g. Rahul Sharma"
                />
                <FieldError message={fieldErrors.name} />
              </div>
              <div>
                <label htmlFor="staff-username" className="mb-1.5 block text-[13px] text-[#555]">
                  Username
                </label>
                <input
                  id="staff-username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    clearFieldError('username');
                  }}
                  aria-invalid={Boolean(fieldErrors.username)}
                  className={cn(fieldInputClass, fieldErrors.username && fieldInputErrorClass)}
                  placeholder="e.g. rahul.s"
                />
                <FieldError message={fieldErrors.username} />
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
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError('password');
                  }}
                  aria-invalid={Boolean(fieldErrors.password)}
                  className={cn(fieldInputClass, 'pr-10', fieldErrors.password && fieldInputErrorClass)}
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
                        className={cn('text-[11px]', ok ? 'text-emerald-600' : 'text-red-600')}
                      >
                        {ok ? '✓' : '✗'} {rule.label}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <FieldError message={fieldErrors.password} />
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
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  aria-invalid={Boolean(fieldErrors.email)}
                  className={cn(fieldInputClass, fieldErrors.email && fieldInputErrorClass)}
                  placeholder="staff@restaurant.com"
                />
                <FieldError message={fieldErrors.email} />
              </div>
              <div>
                <label htmlFor="staff-phone" className="mb-1.5 block text-[13px] text-[#555]">
                  Phone <span className="text-[#bbb]">(optional)</span>
                </label>
                <input
                  id="staff-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    clearFieldError('phone');
                  }}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  className={cn(fieldInputClass, fieldErrors.phone && fieldInputErrorClass)}
                  placeholder="10-digit mobile"
                />
                <FieldError message={fieldErrors.phone} />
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
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    clearFieldError('branch_id');
                  }}
                  aria-invalid={Boolean(fieldErrors.branch_id)}
                  className={cn(
                    fieldInputClass,
                    'appearance-none pr-10',
                    fieldErrors.branch_id && fieldInputErrorClass,
                  )}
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
              <FieldError message={fieldErrors.branch_id} />
            </div>

            <PermissionsDivider />
            <ModulePermissionsGrid permissions={permissions} />
          </div>

          <div className="space-y-5">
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
              <p className="mt-4 text-xs text-[#666]">
                Access Level:{' '}
                <span className="font-semibold text-[#1a1a1a]">
                  {ROLES.find((r) => r.id === selectedRole)?.label}
                </span>
              </p>
            </div>

            <StaffPosPinSection mode="preview" posEnabled={Boolean(permissions.pos)} />

            <div className="rounded-xl border border-[#F0F0F0] bg-white p-6">
              <SectionTitle>Access Level</SectionTitle>
              <p className="mb-3 text-xs text-[#888]">
                Choose one role. Module access is fixed for that role and cannot be customized.
              </p>
              <div className="space-y-2.5">
                {ROLES.map((role) => {
                  const isSelected = selectedRole === role.id;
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
              <FieldError message={fieldErrors.role || fieldErrors.permissions} />
            </div>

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
                <li>• Access is set only by Access Level — there are no per-module toggles.</li>
                <li>• Assign the branch where this staff member will sign in and work.</li>
                <li>• After create, you can optionally assign a POS PIN if POS access is enabled.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAddStaff;
