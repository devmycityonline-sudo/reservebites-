import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { addDays, format, parseISO } from 'date-fns';
import {
  Armchair,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Sparkles,
  Users,
  Utensils,
} from 'lucide-react';

import AppLayout from '@/components/layout/AppLayout';
import ProceedToPayLoginSheet from '@/components/flows/ProceedToPayLoginSheet';
import BookingDatePicker from '@/components/reservations/BookingDatePicker';
import { ModeNavLink } from '@/hooks/useModeSwitchGuard';
import { ORDER_MODE_HUB_PATHS } from '@/lib/orderMode';
import { useAuth } from '@/context/AuthContext';
import {
  consumeReservationWizardDraft,
  saveReservationWizardDraft,
} from '@/lib/reservationWizardDraft';
import {
  useAvailableTables,
  useBranchReservationSetup,
  useBranchTimeSlots,
  useCreateReservation,
} from '@/hooks/useReservations';
import { publicApi } from '@/services/customerApi';
import type { PublicBranch } from '@/types/customer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getRestaurantDetailPath } from '@/lib/restaurantBranch';
import { filterBookableReservationSlots, formatSlotCapacityLabel, slotsNeedTableAssignmentNote, DEFAULT_BUSINESS_TIMEZONE, cutoffMinutesFromMidnight } from '@/lib/reservationSlots';
import { cn } from '@/lib/utils';
import { buildRestaurantDetailPath } from '@/lib/qrBookingRedirect';
import { normalizePhoneDigits } from '@/lib/validatePhone';

const STEPS = ['Date & guests', 'Pick a time', 'Table (optional)', 'Confirm'];

function quickDateOptions(timeZone: string = DEFAULT_BUSINESS_TIMEZONE) {
  const { todayYmd } = cutoffMinutesFromMidnight(0, timeZone);
  const [year, month, day] = todayYmd.split('-').map(Number);
  const today = new Date(year, month - 1, day);
  return [0, 1, 2, 3, 4, 5, 6].map((offset) => {
    const d = addDays(today, offset);
    return {
      value: format(d, 'yyyy-MM-dd'),
      label: offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : format(d, 'EEE d MMM'),
    };
  });
}

function formatTimeLabel(time: string) {
  const [h, m] = time.slice(0, 5).split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

const RestaurantReserve = () => {
  const navigate = useNavigate();
  const { id: slug } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, user } = useAuth();

  const [loadingRestaurant, setLoadingRestaurant] = useState(true);
  const [branchMissing, setBranchMissing] = useState(false);
  const [restaurantName, setRestaurantName] = useState('');
  const [branches, setBranches] = useState<PublicBranch[]>([]);
  const [branchId, setBranchId] = useState<number | null>(null);

  const [step, setStep] = useState(0);
  const [date, setDate] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [selectedTime, setSelectedTime] = useState('');
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [activeFloorId, setActiveFloorId] = useState<number | null | 'all'>('all');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    guestName?: string;
    guestPhone?: string;
    guestEmail?: string;
  }>({});
  const [loginSheetOpen, setLoginSheetOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [success, setSuccess] = useState<{
    reservation_number: string;
    confirmation_code: string;
  } | null>(null);

  const selectedBranch = branches.find((b) => b.id === branchId);

  const restaurantDetailBackPath = useMemo(() => {
    if (!slug) return '/dine-in';
    if (!branchId) return '/dine-in';
    const mode = searchParams.get('mode') ?? 'dine-in';
    return buildRestaurantDetailPath(slug, branchId, mode);
  }, [slug, searchParams, branchId]);

  useEffect(() => {
    if (!slug) {
      setLoadingRestaurant(false);
      return;
    }
    setLoadingRestaurant(true);
    setBranchMissing(false);
    const branchParam = searchParams.get('branch');
    const hasExplicitBranch = branchParam != null && branchParam.trim() !== "";
    const branchFromUrl = hasExplicitBranch ? Number(branchParam) : NaN;

    publicApi
      .getPublicRestaurantDetail(slug)
      .then((res) => {
        setRestaurantName(res.data.name);
        const active = res.data.branches.filter((b) => b.is_active);
        setBranches(active);

        if (hasExplicitBranch) {
          const matched =
            Number.isFinite(branchFromUrl) && branchFromUrl > 0
              ? active.find((b) => b.id === branchFromUrl)
              : undefined;
          if (!matched) {
            setBranchMissing(true);
            setBranchId(null);
            return;
          }
          setBranchId(matched.id);
          return;
        }

        const selected =
          active.find((b) => b.is_primary) || active[0];
        if (selected) setBranchId(selected.id);
        else setBranchId(null);
      })
      .catch(() => {
        setBranches([]);
        setBranchId(null);
        setBranchMissing(false);
      })
      .finally(() => setLoadingRestaurant(false));
  }, [slug, searchParams]);

  useEffect(() => {
    if (user) {
      setGuestName(user.full_name || '');
      setGuestEmail(user.email || '');
      setGuestPhone(user.phone || '');
    }
  }, [user]);

  const skipBranchResetRef = useRef(false);
  const skipTableResetRef = useRef(false);
  const pendingRestoreRef = useRef<ReturnType<typeof consumeReservationWizardDraft>>(null);
  const [pendingAutoConfirm, setPendingAutoConfirm] = useState(false);
  const autoConfirmAttemptedRef = useRef(false);

  // Capture Google-return draft once per mount (path must match).
  useEffect(() => {
    if (!slug) return;
    const path = `${window.location.pathname}${window.location.search}`;
    const draft = consumeReservationWizardDraft(path);
    if (draft && draft.slug === slug) {
      pendingRestoreRef.current = draft;
    }
  }, [slug]);

  useEffect(() => {
    if (skipBranchResetRef.current) {
      skipBranchResetRef.current = false;
      return;
    }
    setStep(0);
    setSelectedTime('');
    setSelectedTableId(null);
  }, [branchId]);

  // Re-apply wizard fields after branch settles (when restoring after Google login).
  useEffect(() => {
    const draft = pendingRestoreRef.current;
    if (!draft || loadingRestaurant) return;
    if (draft.branchId != null && branchId !== draft.branchId) {
      if (branches.some((b) => b.id === draft.branchId)) {
        skipBranchResetRef.current = true;
        setBranchId(draft.branchId);
      }
      return;
    }
    if (!branchId) return;

    setStep(draft.step);
    setDate(draft.date);
    setPartySize(draft.partySize);
    skipTableResetRef.current = true;
    setSelectedTime(draft.selectedTime);
    setSelectedTableId(draft.selectedTableId);
    setActiveFloorId(draft.activeFloorId);
    if (draft.guestName) setGuestName(draft.guestName);
    if (draft.guestPhone) setGuestPhone(draft.guestPhone);
    if (draft.guestEmail) setGuestEmail(draft.guestEmail);
    setSpecialRequests(draft.specialRequests || '');
    if (draft.autoConfirm) setPendingAutoConfirm(true);
    pendingRestoreRef.current = null;
  }, [loadingRestaurant, branchId, branches]);

  const bId = branchId ?? 0;
  const {
    data: reservationSetup,
    isLoading: loadingReservationSetup,
    isError: reservationSetupError,
  } = useBranchReservationSetup(bId);
  const onlineReservationsConfigured =
    reservationSetup?.online_reservations_configured ?? false;

  const backToRestaurantPath = branchId
    ? getRestaurantDetailPath(slug ?? '', branchId, { mode: 'dine-in' })
    : '/dine-in';
  const {
    data: timeSlotsPayload,
    isLoading: loadingSlots,
    isError: timeSlotsError,
    error: timeSlotsErrorObj,
    refetch: refetchTimeSlots,
  } = useBranchTimeSlots(
    bId,
    date,
    partySize,
    onlineReservationsConfigured,
  );
  const timeSlots = timeSlotsPayload?.slots ?? [];
  const branchTimezone = timeSlotsPayload?.timezone || DEFAULT_BUSINESS_TIMEZONE;
  const bookableTimeSlots = useMemo(
    () => filterBookableReservationSlots(timeSlots, date, undefined, branchTimezone),
    [timeSlots, date, branchTimezone],
  );

  useEffect(() => {
    if (!selectedTime) return;
    const stillValid = bookableTimeSlots.some((slot) => slot.start_time === selectedTime);
    if (!stillValid) setSelectedTime('');
  }, [bookableTimeSlots, selectedTime]);

  const {
    data: tablesPayload,
    isLoading: loadingTables,
    isError: tablesError,
    error: tablesErrorObj,
    refetch: refetchTables,
  } = useAvailableTables(
    bId,
    date,
    partySize,
    selectedTime?.slice(0, 5),
    step >= 2 && !!selectedTime,
  );

  const floors = tablesPayload?.floors ?? [];
  const tables = tablesPayload?.tables ?? [];

  const derivedFloors = useMemo(() => {
    if (floors.length > 0) return floors;
    const names = new Map<number | 'none', string>();
    tables.forEach((table) => {
      const key = table.floor_id ?? 'none';
      if (!names.has(key)) {
        names.set(key, table.floor || 'General');
      }
    });
    return Array.from(names.entries()).map(([id, name]) => ({
      id: id === 'none' ? null : id,
      name,
    }));
  }, [floors, tables]);

  const visibleTables = useMemo(() => {
    if (activeFloorId === 'all') return tables;
    return tables.filter((table) =>
      activeFloorId === null ? table.floor_id == null : table.floor_id === activeFloorId,
    );
  }, [tables, activeFloorId]);

  const fitBuckets = useMemo(() => {
    const sorted = [...visibleTables].sort((a, b) => {
      const aCapacity = a.effective_capacity ?? a.capacity;
      const bCapacity = b.effective_capacity ?? b.capacity;
      const aOversize = aCapacity - partySize;
      const bOversize = bCapacity - partySize;
      if (aOversize !== bOversize) return aOversize - bOversize;
      if (aCapacity !== bCapacity) return aCapacity - bCapacity;
      const aFloor = a.floor ?? '';
      const bFloor = b.floor ?? '';
      if (aFloor !== bFloor) return aFloor.localeCompare(bFloor);
      return (a.display_label || a.table_number).localeCompare(b.display_label || b.table_number);
    });

    const bestFit = sorted.filter((table) => (table.effective_capacity ?? table.capacity) <= partySize + 2);
    const larger = sorted.filter((table) => (table.effective_capacity ?? table.capacity) > partySize + 2);

    return {
      bestFit,
      larger,
      showBestFit: bestFit.length > 0,
    };
  }, [visibleTables, partySize]);

  useEffect(() => {
    if (skipTableResetRef.current) {
      skipTableResetRef.current = false;
      return;
    }
    setSelectedTableId(null);
    setActiveFloorId('all');
  }, [branchId, date, partySize, selectedTime]);

  const createReservation = useCreateReservation();
  const selectedTable = tables.find((table) => table.id === selectedTableId);
  const dateOptions = useMemo(() => quickDateOptions(), []);

  const persistWizardForAuth = useCallback(() => {
    if (!slug) return;
    const path = `${window.location.pathname}${window.location.search}`;
    saveReservationWizardDraft({
      path,
      slug,
      branchId,
      step,
      date,
      partySize,
      selectedTime,
      selectedTableId,
      activeFloorId,
      guestName,
      guestPhone,
      guestEmail,
      specialRequests,
      autoConfirm: true,
    });
  }, [
    slug,
    branchId,
    step,
    date,
    partySize,
    selectedTime,
    selectedTableId,
    activeFloorId,
    guestName,
    guestPhone,
    guestEmail,
    specialRequests,
  ]);

  const submitReservation = useCallback(async () => {
    if (!date || !selectedTime || !branchId) return false;

    const errors: typeof fieldErrors = {};

    if (!guestName.trim() || guestName.trim().length < 2) {
      errors.guestName = 'Please enter your full name.';
    }

    const digits = guestPhone.replace(/\D/g, '');
    if (!digits) {
      errors.guestPhone = 'Phone number is required.';
    } else if (digits.length !== 10) {
      errors.guestPhone = 'Phone must be exactly 10 digits.';
    } else if (!/^[6-9]/.test(digits)) {
      errors.guestPhone = 'Enter a valid Indian mobile number starting with 6, 7, 8, or 9.';
    }

    if (guestEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
      errors.guestEmail = 'Enter a valid email address.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return false;
    }

    setFieldErrors({});

    const result = await createReservation.mutateAsync({
      branch: branchId,
      table: selectedTableId ?? undefined,
      guest_name: guestName,
      guest_phone: normalizePhoneDigits(guestPhone),
      guest_email: guestEmail,
      party_size: partySize,
      reservation_date: date,
      reservation_time: selectedTime,
      special_requests: specialRequests,
    });
    setSuccess({
      reservation_number: result.reservation_number,
      confirmation_code: result.confirmation_code,
    });
    return true;
  }, [
    date,
    selectedTime,
    branchId,
    guestName,
    guestPhone,
    guestEmail,
    selectedTableId,
    partySize,
    specialRequests,
    createReservation,
  ]);

  const handleConfirm = async () => {
    if (!isAuthenticated) {
      persistWizardForAuth();
      setLoginSheetOpen(true);
      return;
    }
    await submitReservation();
  };

  // After Google return: wizard restored + authenticated → auto-submit once.
  useEffect(() => {
    if (!pendingAutoConfirm || !isAuthenticated) return;
    if (autoConfirmAttemptedRef.current) return;
    if (!date || !selectedTime || !branchId) return;
    if (loadingRestaurant || (bId > 0 && loadingReservationSetup)) return;
    autoConfirmAttemptedRef.current = true;
    setPendingAutoConfirm(false);
    void submitReservation();
  }, [
    pendingAutoConfirm,
    isAuthenticated,
    date,
    selectedTime,
    branchId,
    bId,
    loadingRestaurant,
    loadingReservationSetup,
    submitReservation,
  ]);

  if (loadingRestaurant || (bId > 0 && loadingReservationSetup)) {
    return (
      <AppLayout>
        <div className="flex min-h-[60vh] items-center justify-center bg-[#f8f8f8]">
          <Loader2 className="h-8 w-8 animate-spin text-[#f05a28]" />
        </div>
      </AppLayout>
    );
  }

  if (!branchId) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <Utensils className="mx-auto mb-4 h-12 w-12 text-gray-300" />
          <p className="mb-1 text-lg font-semibold text-gray-900">
            {branchMissing ? "Branch not found" : "No branches available"}
          </p>
          <p className="text-gray-600">
            {branchMissing
              ? restaurantName
                ? `This branch is not available for ${restaurantName}.`
                : "This branch link is invalid or no longer available."
              : "This restaurant has no active branches for reservations."}
          </p>
          <Button asChild variant="outline" className="mt-4">
            <ModeNavLink to={ORDER_MODE_HUB_PATHS.dine_in}>Browse restaurants</ModeNavLink>
          </Button>
        </div>
      </AppLayout>
    );
  }

  if (!onlineReservationsConfigured) {
    return (
      <AppLayout>
        <div className="min-h-screen bg-[#faf6f1]">
          <div className="border-b bg-white">
            <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
              <Button variant="ghost" size="icon" asChild className="shrink-0">
                <ModeNavLink to={restaurantDetailBackPath}>
                  <ChevronLeft className="h-5 w-5" />
                </ModeNavLink>
              </Button>
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-[#f05a28]">
                  Advance booking
                </p>
                <h1 className="truncate text-lg font-bold text-gray-900">{restaurantName}</h1>
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-lg px-4 py-12">
            {branches.length > 1 ? (
              <div className="mb-6 rounded-2xl border bg-white p-4 shadow-sm">
                <label className="mb-2 block text-sm font-semibold text-gray-900">Select branch</label>
                <Select value={String(branchId)} onValueChange={(v) => setBranchId(Number(v))}>
                  <SelectTrigger className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((branch) => (
                      <SelectItem key={branch.id} value={String(branch.id)}>
                        {branch.name} — {branch.city}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
              <CalendarDays className="mx-auto mb-3 h-10 w-10 text-amber-700" />
              <p className="text-lg font-semibold text-amber-950">Online reservations unavailable</p>
              <p className="mt-2 text-sm text-amber-900">
                {reservationSetup?.message ||
                  "This restaurant hasn't set up opening hours or reservation times yet."}
              </p>
              {reservationSetupError ? (
                <p className="mt-2 text-xs text-amber-800">Could not verify reservation setup. Please try again.</p>
              ) : null}
              <Button variant="outline" className="mt-6" asChild>
                <ModeNavLink to={backToRestaurantPath}>Back to restaurant</ModeNavLink>
              </Button>
            </div>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (success) {
    return (
      <AppLayout>
        <div className="flex min-h-[70vh] items-center justify-center bg-gradient-to-b from-[#fff7f4] to-[#f8f8f8] p-4">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#f8ddd3] bg-white shadow-lg">
            <div className="bg-gradient-to-r from-[#f05a28] to-[#ff7a45] px-6 py-8 text-center text-white">
              <CheckCircle2 className="mx-auto mb-3 h-14 w-14" />
              <h2 className="text-2xl font-bold">Booking requested</h2>
              <p className="mt-1 text-sm text-white/90">
                {restaurantName} will confirm your table shortly
              </p>
            </div>
            <div className="space-y-4 p-6">
              <div className="rounded-2xl bg-[#fff7f4] p-4 text-center">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  Reservation number
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-[#f05a28]">
                  {success.reservation_number}
                </p>
              </div>
              <div className="rounded-2xl border border-dashed border-[#f8ddd3] bg-white p-4 text-center">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  Check-in code
                </p>
                <p className="mt-1 font-mono text-3xl font-bold tracking-[0.2em] text-gray-900">
                  {success.confirmation_code}
                </p>
                <p className="mt-2 text-xs text-gray-500">Show this code when you arrive</p>
              </div>
              <Button className="w-full bg-[#f05a28] hover:bg-[#d94f21]" onClick={() => navigate('/reservations')}>
                View my reservations
              </Button>
              <Button variant="outline" className="w-full" asChild>
                <ModeNavLink to={backToRestaurantPath}>Back to restaurant</ModeNavLink>
              </Button>
            </div>
          </div>
        </div>
      </AppLayout>
    );
  }

  const summaryCard = (
    <div className="overflow-hidden rounded-2xl border border-[#ecd9cf] bg-white shadow-[0_4px_24px_-8px_rgba(240,90,40,0.12)]">
      <div className="flex items-center gap-2 border-b border-[#f5ddd0] bg-[#fff4ee] px-5 py-3.5">
        <Sparkles className="h-4 w-4 text-[#f05a28]" />
        <p className="text-sm font-bold text-gray-900">Booking summary</p>
      </div>
      <dl className="divide-y divide-[#f5ebe3] px-5 py-1">
        <div className="flex items-start justify-between gap-3 py-3">
          <dt className="text-gray-500">Restaurant</dt>
          <dd className="text-right font-medium text-gray-900">{restaurantName}</dd>
        </div>
        {selectedBranch && branches.length > 1 ? (
          <div className="flex items-start justify-between gap-3 py-3">
            <dt className="text-gray-500">Branch</dt>
            <dd className="text-right font-medium text-gray-900">{selectedBranch.name}</dd>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="flex items-center gap-2 text-gray-500">
            <CalendarDays className="h-4 w-4 text-[#f05a28]" />
            Date
          </dt>
          <dd className="font-medium text-gray-900">
            {date ? format(parseISO(date), 'EEE, d MMM yyyy') : '—'}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="flex items-center gap-2 text-gray-500">
            <Users className="h-4 w-4 text-[#f05a28]" />
            Guests
          </dt>
          <dd className="font-medium text-gray-900">{partySize}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="flex items-center gap-2 text-gray-500">
            <Clock className="h-4 w-4 text-[#f05a28]" />
            Time
          </dt>
          <dd className="font-medium text-gray-900">
            {selectedTime ? formatTimeLabel(selectedTime) : '—'}
          </dd>
        </div>
        <div className="flex items-start justify-between gap-3 py-3">
          <dt className="flex items-center gap-2 text-gray-500">
            <Armchair className="h-4 w-4 text-[#f05a28]" />
            Table
          </dt>
          <dd className="text-right font-medium text-gray-900">
            {selectedTable
              ? selectedTable.display_label || selectedTable.table_number
              : step >= 2
                ? 'Restaurant assigns'
                : '—'}
          </dd>
        </div>
      </dl>
    </div>
  );

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#faf6f1]">
        <div className="border-b bg-white">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
            <Button variant="ghost" size="icon" asChild className="shrink-0">
              <ModeNavLink to={restaurantDetailBackPath}>
                <ChevronLeft className="h-5 w-5" />
              </ModeNavLink>
            </Button>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-[#f05a28]">
                Advance booking
              </p>
              <h1 className="truncate text-lg font-bold text-gray-900">{restaurantName}</h1>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-5xl px-4 py-6">
          {branches.length > 1 ? (
            <div className="mb-6 rounded-2xl border bg-white p-4 shadow-sm">
              <label className="mb-2 block text-sm font-semibold text-gray-900">Select branch</label>
              <Select value={String(branchId)} onValueChange={(v) => setBranchId(Number(v))}>
                <SelectTrigger className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={String(branch.id)}>
                      {branch.name} — {branch.city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="mb-8">
            <div className="flex items-center justify-between gap-2">
              {STEPS.map((label, index) => (
                <div key={label} className="flex flex-1 items-center">
                  <div className="flex flex-col items-center gap-1.5">
                    <div
                      className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition',
                        index < step
                          ? 'bg-[#f05a28] text-white'
                          : index === step
                            ? 'bg-[#f05a28] text-white ring-4 ring-[#f05a28]/20'
                            : 'bg-gray-200 text-gray-500',
                      )}
                    >
                      {index < step ? '✓' : index + 1}
                    </div>
                    <span
                      className={cn(
                        'hidden text-center text-[11px] font-medium sm:block',
                        index === step ? 'text-gray-900' : 'text-gray-400',
                      )}
                    >
                      {label}
                    </span>
                  </div>
                  {index < STEPS.length - 1 ? (
                    <div
                      className={cn(
                        'mx-1 h-0.5 flex-1 rounded-full',
                        index < step ? 'bg-[#f05a28]' : 'bg-gray-200',
                      )}
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div
              className={cn(
                'border bg-white',
                step === 0
                  ? 'rounded-3xl border-[#ecd9cf]/80 p-7 shadow-[0_8px_40px_-12px_rgba(240,90,40,0.14)] sm:p-9'
                  : 'rounded-2xl p-5 shadow-sm sm:p-6',
              )}
            >
              {step === 0 && (
                <div className="space-y-8">
                  <div>
                    <h2 className="flex items-center gap-3 text-2xl font-extrabold tracking-tight text-gray-900 sm:text-3xl">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#fff4ee]">
                        <CalendarDays className="h-6 w-6 text-[#f05a28]" />
                      </span>
                      When are you dining?
                    </h2>
                    <p className="mt-2 text-sm text-gray-500 sm:text-base">
                      Pick a date and party size to see available times.
                    </p>
                  </div>

                  <div>
                    <label className="mb-3 block text-sm font-semibold text-gray-900">Quick picks</label>
                    <div className="flex flex-wrap gap-2.5">
                      {dateOptions.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setDate(option.value)}
                          className={cn(
                            'rounded-full px-5 py-2.5 text-sm font-semibold transition-all duration-200',
                            date === option.value
                              ? 'bg-[#f05a28] text-white shadow-md shadow-[#f05a28]/25 hover:bg-[#e85322]'
                              : 'border border-[#ecd9cf] bg-white text-gray-700 hover:border-[#f05a28]/40 hover:bg-[#fff8f5] hover:text-[#f05a28]',
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-3 block text-sm font-semibold text-gray-900">Or choose a date</label>
                    <BookingDatePicker
                      value={date}
                      onChange={setDate}
                      open={datePickerOpen}
                      onOpenChange={setDatePickerOpen}
                    />
                  </div>

                  <div>
                    <label className="mb-3 block text-sm font-semibold text-gray-900">Party size</label>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="grid flex-1 grid-cols-4 gap-2.5 sm:max-w-md">
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((size) => (
                          <button
                            key={size}
                            type="button"
                            onClick={() => setPartySize(size)}
                            className={cn(
                              'flex h-12 items-center justify-center rounded-2xl border text-base font-bold transition-all duration-200',
                              partySize === size
                                ? 'border-[#f05a28] bg-[#f05a28] text-white shadow-md shadow-[#f05a28]/25'
                                : 'border-[#ecd9cf] bg-white text-gray-700 hover:border-[#f05a28]/40 hover:bg-[#fff8f5] hover:text-[#f05a28]',
                            )}
                          >
                            {size}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2 rounded-2xl border border-[#ecd9cf] bg-[#fffbf8] p-1.5">
                        <button
                          type="button"
                          aria-label="Decrease party size"
                          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#ecd9cf] bg-white text-gray-600 transition hover:border-[#f05a28]/40 hover:bg-[#fff4ee] hover:text-[#f05a28] disabled:opacity-40"
                          disabled={partySize <= 1}
                          onClick={() => setPartySize((p) => Math.max(1, p - 1))}
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-8 text-center text-lg font-bold text-gray-900">{partySize}</span>
                        <button
                          type="button"
                          aria-label="Increase party size"
                          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#ecd9cf] bg-white text-gray-600 transition hover:border-[#f05a28]/40 hover:bg-[#fff4ee] hover:text-[#f05a28] disabled:opacity-40"
                          disabled={partySize >= 20}
                          onClick={() => setPartySize((p) => Math.min(20, p + 1))}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-500">
                      <Users className="h-3.5 w-3.5 text-[#f05a28]" />
                      Up to 20 guests supported
                    </p>
                  </div>

                  <Button
                    className={cn(
                      'group h-12 w-full text-base font-semibold shadow-md transition-all duration-200',
                      date
                        ? 'bg-[#f05a28] text-white shadow-[#f05a28]/30 hover:bg-[#e85322] hover:shadow-lg hover:shadow-[#f05a28]/35'
                        : 'bg-gray-200 text-gray-400 shadow-none',
                    )}
                    disabled={!date}
                    onClick={() => setStep(1)}
                  >
                    Continue to time slots
                    <ChevronRight className="ml-2 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </Button>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
                      <Clock className="h-5 w-5 text-[#f05a28]" />
                      Select a time
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      {date ? format(parseISO(date), 'EEEE, d MMMM') : ''} · {partySize} guests
                    </p>
                  </div>

                  {loadingSlots ? (
                    <div className="flex items-center gap-2 py-8 text-gray-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading available times…
                    </div>
                  ) : null}

                  {timeSlotsError ? (
                    <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                      <p>Could not load available times.</p>
                      <p className="text-xs text-red-600">
                        {(timeSlotsErrorObj as Error)?.message || 'Please try again.'}
                      </p>
                      <Button type="button" size="sm" variant="outline" onClick={() => refetchTimeSlots()}>
                        Retry
                      </Button>
                    </div>
                  ) : null}

                  {!loadingSlots && !timeSlotsError && bookableTimeSlots.length === 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                      {timeSlotsPayload?.message || 'No reservation times available on this date — try another day.'}
                    </div>
                  ) : null}

                  {!loadingSlots &&
                  !timeSlotsError &&
                  bookableTimeSlots.length > 0 &&
                  slotsNeedTableAssignmentNote(bookableTimeSlots) ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                      Tables aren&apos;t listed yet — you can still book a time. The restaurant will
                      seat you when you arrive.
                    </div>
                  ) : null}

                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                    {bookableTimeSlots.map((slot) => {
                      const capacityLabel = formatSlotCapacityLabel(slot);
                      return (
                      <button
                        key={`${slot.id}-${slot.start_time}`}
                        type="button"
                        disabled={slot.is_full}
                        onClick={() => setSelectedTime(slot.start_time)}
                        className={cn(
                          'rounded-xl border-2 px-2 py-3 text-sm font-semibold transition',
                          slot.is_full
                            ? 'cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400'
                            : selectedTime === slot.start_time
                              ? 'border-[#f05a28] bg-[#fff7f4] text-[#f05a28] shadow-sm'
                              : 'border-gray-200 bg-white text-gray-800 hover:border-[#f8ddd3] hover:bg-[#fffaf8]',
                        )}
                      >
                        {formatTimeLabel(slot.start_time)}
                        {capacityLabel ? (
                          <span
                            className="mt-0.5 block text-[10px] font-normal leading-tight opacity-70"
                            title="Available booking slots for your party size"
                          >
                            {capacityLabel}
                          </span>
                        ) : null}
                      </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-3 pt-2">
                    <Button variant="outline" className="h-11" onClick={() => setStep(0)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      className="h-11 flex-1 bg-[#f05a28] hover:bg-[#d94f21]"
                      disabled={!selectedTime}
                      onClick={() => setStep(2)}
                    >
                      Continue
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
                      <MapPin className="h-5 w-5 text-[#f05a28]" />
                      Choose a table
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Optional — the restaurant can assign the best table for your party.
                    </p>
                  </div>

                  {derivedFloors.length > 1 ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveFloorId('all')}
                        className={cn(
                          'rounded-full px-3 py-1.5 text-sm font-medium',
                          activeFloorId === 'all'
                            ? 'bg-[#f05a28] text-white'
                            : 'bg-gray-100 text-gray-600',
                        )}
                      >
                        All floors
                      </button>
                      {derivedFloors.map((floor) => (
                        <button
                          key={floor.id ?? 'general'}
                          type="button"
                          onClick={() => setActiveFloorId(floor.id ?? null)}
                          className={cn(
                            'rounded-full px-3 py-1.5 text-sm font-medium',
                            activeFloorId === (floor.id ?? null)
                              ? 'bg-[#f05a28] text-white'
                              : 'bg-gray-100 text-gray-600',
                          )}
                        >
                          {floor.name}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {loadingTables ? (
                    <div className="flex items-center gap-2 py-6 text-gray-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Checking table availability…
                    </div>
                  ) : null}

                  {tablesError ? (
                    <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                      <p>Could not load tables.</p>
                      <Button type="button" size="sm" variant="outline" onClick={() => refetchTables()}>
                        Retry
                      </Button>
                    </div>
                  ) : null}

                  {!loadingTables && !tablesError && visibleTables.length === 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                      No tables match {partySize} guests at this time. You can continue — staff will assign one.
                    </div>
                  ) : null}

                  {fitBuckets.showBestFit ? (
                    <div className="space-y-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">Best fit</p>
                        <p className="text-xs text-gray-500">
                          Closest-size tables for {partySize} guests.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {fitBuckets.bestFit.map((table) => (
                          <button
                            key={table.id}
                            type="button"
                            onClick={() => setSelectedTableId(table.id)}
                            className={cn(
                              'rounded-2xl border-2 p-4 text-left transition',
                              selectedTableId === table.id
                                ? 'border-[#f05a28] bg-[#fff7f4] shadow-sm'
                                : 'border-gray-200 hover:border-[#f8ddd3]',
                            )}
                          >
                            <p className="font-bold text-gray-900">
                              {table.display_label || table.table_number}
                            </p>
                            <p className="mt-1 text-xs text-gray-500">{table.floor || 'General floor'}</p>
                            <p className="mt-2 flex items-center gap-1 text-xs font-medium text-gray-600">
                              <Users className="h-3 w-3" />
                              {table.effective_min_capacity ?? table.min_capacity ?? 1}–
                              {table.effective_capacity ?? table.capacity} seats
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {fitBuckets.larger.length > 0 || !fitBuckets.showBestFit ? (
                    <div className="space-y-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">Larger tables</p>
                        <p className="text-xs text-gray-500">
                          Bigger tables that can still accommodate your party.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {(fitBuckets.showBestFit ? fitBuckets.larger : fitBuckets.bestFit).map((table) => (
                          <button
                            key={table.id}
                            type="button"
                            onClick={() => setSelectedTableId(table.id)}
                            className={cn(
                              'rounded-2xl border-2 p-4 text-left transition',
                              selectedTableId === table.id
                                ? 'border-[#f05a28] bg-[#fff7f4] shadow-sm'
                                : 'border-gray-200 hover:border-[#f8ddd3]',
                            )}
                          >
                            <p className="font-bold text-gray-900">
                              {table.display_label || table.table_number}
                            </p>
                            <p className="mt-1 text-xs text-gray-500">{table.floor || 'General floor'}</p>
                            <p className="mt-2 flex items-center gap-1 text-xs font-medium text-gray-600">
                              <Users className="h-3 w-3" />
                              {table.effective_min_capacity ?? table.min_capacity ?? 1}–
                              {table.effective_capacity ?? table.capacity} seats
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setSelectedTableId(null)}
                    className={cn(
                      'w-full rounded-xl border-2 border-dashed px-4 py-3 text-sm font-medium transition',
                      selectedTableId === null
                        ? 'border-[#f05a28] bg-[#fff7f4] text-[#f05a28]'
                        : 'border-gray-200 text-gray-600 hover:border-[#f8ddd3]',
                    )}
                  >
                    Skip — let the restaurant assign a table
                  </button>

                  <div className="flex gap-3 pt-2">
                    <Button variant="outline" className="h-11" onClick={() => setStep(1)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button className="h-11 flex-1 bg-[#f05a28] hover:bg-[#d94f21]" onClick={() => setStep(3)}>
                      Continue
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">Guest details</h2>
                    <p className="mt-1 text-sm text-gray-500">We will share these with the restaurant for confirmation.</p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-sm font-semibold text-gray-900">Full name *</label>
                      <Input
                        placeholder="Your name"
                        value={guestName}
                        onChange={(e) => {
                          setGuestName(e.target.value);
                          if (fieldErrors.guestName) {
                            setFieldErrors((prev) => ({ ...prev, guestName: undefined }));
                          }
                        }}
                        className={cn('h-11', fieldErrors.guestName && 'border-red-500')}
                      />
                      {fieldErrors.guestName ? (
                        <p className="mt-1 text-xs text-red-500">{fieldErrors.guestName}</p>
                      ) : null}
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-gray-900">Phone *</label>
                      <Input
                        placeholder="+91 98765 43210"
                        value={guestPhone}
                        onChange={(e) => {
                          setGuestPhone(e.target.value);
                          if (fieldErrors.guestPhone) {
                            setFieldErrors((prev) => ({ ...prev, guestPhone: undefined }));
                          }
                        }}
                        className={cn('h-11', fieldErrors.guestPhone && 'border-red-500')}
                      />
                      {fieldErrors.guestPhone ? (
                        <p className="mt-1 text-xs text-red-500">{fieldErrors.guestPhone}</p>
                      ) : null}
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-gray-900">Email</label>
                      <Input
                        type="email"
                        placeholder="you@email.com"
                        value={guestEmail}
                        onChange={(e) => {
                          setGuestEmail(e.target.value);
                          if (fieldErrors.guestEmail) {
                            setFieldErrors((prev) => ({ ...prev, guestEmail: undefined }));
                          }
                        }}
                        className={cn('h-11', fieldErrors.guestEmail && 'border-red-500')}
                      />
                      {fieldErrors.guestEmail ? (
                        <p className="mt-1 text-xs text-red-500">{fieldErrors.guestEmail}</p>
                      ) : null}
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-sm font-semibold text-gray-900">Special requests</label>
                      <Textarea
                        placeholder="Birthday, dietary needs, window seat…"
                        value={specialRequests}
                        onChange={(e) => setSpecialRequests(e.target.value)}
                        maxLength={500}
                        rows={3}
                      />
                      <p className="mt-1 text-right text-xs text-muted-foreground">
                        {specialRequests.length}/500
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <Button variant="outline" className="h-11" onClick={() => setStep(2)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      className="h-11 flex-1 bg-[#f05a28] hover:bg-[#d94f21]"
                      disabled={
                        !guestName.trim() ||
                        guestPhone.replace(/\D/g, '').length !== 10 ||
                        createReservation.isPending
                      }
                      onClick={handleConfirm}
                    >
                      {createReservation.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Booking…
                        </>
                      ) : (
                        'Confirm reservation'
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <aside className="hidden lg:block">
              <div className="sticky top-24 space-y-4">{summaryCard}</div>
            </aside>
          </div>

          {step > 0 ? (
            <div className="mt-4 lg:hidden">{summaryCard}</div>
          ) : null}
        </div>
      </div>

      <ProceedToPayLoginSheet
        open={loginSheetOpen}
        onOpenChange={setLoginSheetOpen}
        onAuthenticated={() => {
          setLoginSheetOpen(false);
          void submitReservation();
        }}
      />
    </AppLayout>
  );
};

export default RestaurantReserve;
