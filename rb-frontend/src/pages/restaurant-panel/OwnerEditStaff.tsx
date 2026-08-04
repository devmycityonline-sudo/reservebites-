import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import StaffPosPinSection from '@/components/staff/StaffPosPinSection';
import { useBranchContext } from '@/hooks/useBranchContext';
import { getRestaurantInitials } from '@/lib/staffAuth';
import { cn } from '@/lib/utils';
import { getBranches } from '@/services/restaurantService';
import staffApi, { ApiRequestError } from '@/services/staffApi';

import {
  PRIMARY,
  PRIMARY_DARK,
  FieldError,
  ModulePermissionsGrid,
  PermissionsDivider,
  ROLES,
  ROLE_PRESETS,
  SectionTitle,
  detectRoleFromPermissions,
  fieldInputClass,
  fieldInputErrorClass,
  type StaffRole,
} from './staffFormShared';

const OwnerEditStaff = () => {
  const navigate = useNavigate();
  const { staffId } = useParams<{ staffId: string }>();
  const { restaurantId } = useBranchContext();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<StaffRole | null>(null);
  const [needsRoleSelection, setNeedsRoleSelection] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [hydrated, setHydrated] = useState(false);
  const [hasPosPin, setHasPosPin] = useState(false);

  const permissions = selectedRole ? ROLE_PRESETS[selectedRole] : null;
  const numericStaffId = Number(staffId);

  const { data: branchList = [] } = useQuery({
    queryKey: ['owner-branches', restaurantId],
    queryFn: () => getBranches(restaurantId!),
    enabled: Boolean(restaurantId),
  });

  const branches = useMemo(() => branchList.filter((b) => b.is_active), [branchList]);

  const {
    data: staff,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['owner-staff-member', restaurantId, staffId],
    queryFn: () => staffApi.get(restaurantId!, numericStaffId),
    enabled: Boolean(restaurantId && staffId && Number.isFinite(numericStaffId)),
  });

  useEffect(() => {
    if (!staff || hydrated) return;
    setName(staff.name);
    setUsername(staff.username);
    setEmail(staff.email ?? '');
    setPhone(staff.phone ?? '');
    setBranchId(staff.branch != null ? String(staff.branch) : '');
    const matched =
      staff.role === 'waiter' ||
      staff.role === 'manager' ||
      staff.role === 'kitchen' ||
      staff.role === 'pos_manager'
        ? staff.role
        : detectRoleFromPermissions(staff.permissions);
    if (matched) {
      setSelectedRole(matched);
      setNeedsRoleSelection(false);
    } else {
      setSelectedRole(null);
      setNeedsRoleSelection(true);
    }
    setHasPosPin(Boolean(staff.has_pos_pin));
    setHydrated(true);
  }, [staff, hydrated]);

  const branchLabel = useMemo(() => {
    if (!branchId) return 'Select branch';
    return branches.find((b) => String(b.id) === branchId)?.name ?? 'Branch';
  }, [branchId, branches]);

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
    setNeedsRoleSelection(false);
    clearFieldError('role');
  };

  const handleSubmit = async () => {
    if (!restaurantId || !Number.isFinite(numericStaffId)) return;
    const nextLocal: Record<string, string> = {};
    if (!name.trim()) nextLocal.name = 'Full name is required';
    if (!branchId) nextLocal.branch_id = 'Select a branch for this staff member';
    if (!selectedRole) {
      nextLocal.role =
        'This staff member has a custom permission set — please select a matching Access Level role';
    }
    if (Object.keys(nextLocal).length) {
      setFieldErrors(nextLocal);
      toast.error('Please fix the highlighted fields');
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      await staffApi.update(restaurantId, numericStaffId, {
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        branch_id: Number(branchId),
        role: selectedRole!,
      });
      toast.success('Staff member updated');
      navigate('/restaurant-panel/staff');
    } catch (err) {
      if (err instanceof ApiRequestError && Object.keys(err.fields).length > 0) {
        setFieldErrors(err.fields);
        toast.error('Please fix the highlighted fields');
      } else {
        toast.error(err instanceof Error ? err.message : 'Failed to update staff');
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

  if (isLoading || !hydrated) {
    return (
      <OwnerPanelLayout>
        <div className="flex justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </OwnerPanelLayout>
    );
  }

  if (isError || !staff) {
    return (
      <OwnerPanelLayout>
        <p className="text-sm text-muted-foreground">Staff member not found.</p>
        <button
          type="button"
          onClick={() => navigate('/restaurant-panel/staff')}
          className="mt-4 text-sm font-medium"
          style={{ color: PRIMARY }}
        >
          Back to Staff Management
        </button>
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
            <p className="text-xs text-[#999]">Staff Management / Edit Member</p>
            <h1 className="mt-1 text-2xl font-bold text-[#1a1a1a]">Edit Staff Member</h1>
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
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[65%_35%]">
          <div className="rounded-xl border border-[#F0F0F0] bg-white p-7">
            <SectionTitle>Account Information</SectionTitle>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-staff-name" className="mb-1.5 block text-[13px] text-[#555]">
                  Full name
                </label>
                <input
                  id="edit-staff-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError('name');
                  }}
                  aria-invalid={Boolean(fieldErrors.name)}
                  className={cn(fieldInputClass, fieldErrors.name && fieldInputErrorClass)}
                />
                <FieldError message={fieldErrors.name} />
              </div>
              <div>
                <label htmlFor="edit-staff-username" className="mb-1.5 block text-[13px] text-[#555]">
                  Username
                </label>
                <input
                  id="edit-staff-username"
                  value={username}
                  readOnly
                  disabled
                  className={cn(fieldInputClass, 'cursor-not-allowed bg-[#F0F0F0] text-[#888]')}
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-staff-email" className="mb-1.5 block text-[13px] text-[#555]">
                  Email <span className="text-[#aaa]">(optional)</span>
                </label>
                <input
                  id="edit-staff-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  aria-invalid={Boolean(fieldErrors.email)}
                  className={cn(fieldInputClass, fieldErrors.email && fieldInputErrorClass)}
                  placeholder="staff@example.com"
                />
                <FieldError message={fieldErrors.email} />
              </div>
              <div>
                <label htmlFor="edit-staff-phone" className="mb-1.5 block text-[13px] text-[#555]">
                  Phone <span className="text-[#aaa]">(optional)</span>
                </label>
                <input
                  id="edit-staff-phone"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    clearFieldError('phone');
                  }}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  className={cn(fieldInputClass, fieldErrors.phone && fieldInputErrorClass)}
                  placeholder="+91..."
                />
                <FieldError message={fieldErrors.phone} />
              </div>
            </div>

            <p className="mt-3 text-xs text-[#999]">
              To change the password, use <strong>Reset password</strong> on the staff list page.
            </p>

            <div className="mt-4">
              <label htmlFor="edit-staff-branch" className="mb-1.5 block text-[13px] text-[#555]">
                Branch
              </label>
              <div className="relative">
                <select
                  id="edit-staff-branch"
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
                  {branches.map((branch) => (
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
              <p className="mt-0.5 text-sm text-[#999]">@{username}</p>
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
              <span
                className={cn(
                  'mt-2 ml-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase',
                  staff.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
                )}
              >
                {staff.is_active ? 'Active' : 'Inactive'}
              </span>
              {selectedRole ? (
                <p className="mt-4 text-xs text-[#666]">
                  Access Level:{' '}
                  <span className="font-semibold text-[#1a1a1a]">
                    {ROLES.find((r) => r.id === selectedRole)?.label}
                  </span>
                </p>
              ) : null}
            </div>

            {restaurantId ? (
              <StaffPosPinSection
                restaurantId={restaurantId}
                staffId={numericStaffId}
                branchId={branchId ? Number(branchId) : null}
                posEnabled={Boolean(permissions?.pos)}
                hasPosPin={hasPosPin}
                onHasPosPinChange={setHasPosPin}
              />
            ) : null}

            <div className="rounded-xl border border-[#F0F0F0] bg-white p-6">
              <SectionTitle>Access Level</SectionTitle>
              {needsRoleSelection ? (
                <div
                  className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3"
                  data-testid="staff-custom-role-prompt"
                  role="alert"
                >
                  <p className="text-sm font-semibold text-amber-900">
                    This staff member has a custom permission set — please select a matching role
                  </p>
                  <p className="mt-1 text-xs text-amber-800/90">
                    Legacy per-module access is no longer supported. Choose one of the four Access
                    Levels below before saving.
                  </p>
                </div>
              ) : (
                <p className="mb-3 text-xs text-[#888]">
                  Module access is fixed for the selected role and cannot be customized.
                </p>
              )}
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
                <li>• Username cannot be changed after creation.</li>
                <li>• Access is set only by Access Level — there are no per-module toggles.</li>
                <li>• Deactivate staff from the list page if they leave the team.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerEditStaff;
