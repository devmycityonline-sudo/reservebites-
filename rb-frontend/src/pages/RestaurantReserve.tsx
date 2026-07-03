import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import {
  Calendar,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Users,
} from 'lucide-react';

import AppLayout from '@/components/layout/AppLayout';
import ProceedToPayLoginSheet from '@/components/flows/ProceedToPayLoginSheet';
import { useAuth } from '@/context/AuthContext';
import {
  useAvailableTables,
  useBranchTimeSlots,
  useCreateReservation,
} from '@/hooks/useReservations';
import { publicApi } from '@/services/customerApi';
import type { PublicBranch } from '@/types/customer';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const minDate = format(addDays(new Date(), 1), 'yyyy-MM-dd');
const STEPS = ['Date & Party', 'Select Time', 'Choose Table', 'Your Details'];

const RestaurantReserve = () => {
  const navigate = useNavigate();
  const { id: slug } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, user } = useAuth();

  const [loadingRestaurant, setLoadingRestaurant] = useState(true);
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
  const [loginSheetOpen, setLoginSheetOpen] = useState(false);
  const [success, setSuccess] = useState<{
    reservation_number: string;
    confirmation_code: string;
  } | null>(null);

  useEffect(() => {
    if (!slug) {
      setLoadingRestaurant(false);
      return;
    }
    setLoadingRestaurant(true);
    const branchParam = searchParams.get('branch');
    const branchFromUrl = branchParam ? Number(branchParam) : NaN;

    publicApi
      .getPublicRestaurantDetail(slug)
      .then((res) => {
        setRestaurantName(res.data.name);
        const active = res.data.branches.filter((b) => b.is_active);
        setBranches(active);
        const selected =
          (Number.isFinite(branchFromUrl) && active.find((b) => b.id === branchFromUrl)) ||
          active.find((b) => b.is_primary) ||
          active[0];
        if (selected) setBranchId(selected.id);
      })
      .catch(() => {
        setBranches([]);
        setBranchId(null);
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

  const bId = branchId ?? 0;
  const {
    data: timeSlots = [],
    isLoading: loadingSlots,
    isError: timeSlotsError,
    error: timeSlotsErrorObj,
    refetch: refetchTimeSlots,
  } = useBranchTimeSlots(bId, date);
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

  useEffect(() => {
    setSelectedTableId(null);
    setActiveFloorId('all');
  }, [branchId, date, partySize, selectedTime]);
  const createReservation = useCreateReservation();

  const selectedTable = tables.find((table) => table.id === selectedTableId);

  const handleConfirm = async () => {
    if (!isAuthenticated) {
      setLoginSheetOpen(true);
      return;
    }
    if (!guestName || !guestPhone || !date || !selectedTime || !branchId) return;

    const result = await createReservation.mutateAsync({
      branch: branchId,
      table: selectedTableId ?? undefined,
      guest_name: guestName,
      guest_phone: guestPhone,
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
  };

  if (loadingRestaurant) {
    return (
      <AppLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AppLayout>
    );
  }

  if (!branchId) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <p className="text-gray-500">This restaurant has no active branches for reservations.</p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/dine-in">Browse restaurants</Link>
          </Button>
        </div>
      </AppLayout>
    );
  }

  if (success) {
    return (
      <AppLayout>
        <div className="flex min-h-[70vh] items-center justify-center p-4">
          <Card className="w-full max-w-md text-center">
            <CardContent className="space-y-4 pb-8 pt-10">
              <CheckCircle className="mx-auto h-16 w-16 text-green-500" />
              <h2 className="text-2xl font-bold">Reservation Requested!</h2>
              <p className="text-gray-600">The restaurant will confirm shortly.</p>
              <div className="space-y-2 rounded-xl bg-gray-50 p-4">
                <p className="text-sm text-gray-500">Reservation Number</p>
                <p className="font-mono text-xl font-bold text-orange-600">
                  {success.reservation_number}
                </p>
                <p className="mt-2 text-sm text-gray-500">Check-in Code</p>
                <p className="font-mono text-2xl font-bold tracking-widest">
                  {success.confirmation_code}
                </p>
              </div>
              <Button className="w-full" onClick={() => navigate('/reservations')}>
                View My Reservations
              </Button>
            </CardContent>
          </Card>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="mx-auto max-w-2xl">
          <div className="mb-4">
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/restaurant/${slug}`}>
                <ChevronLeft className="mr-1 h-4 w-4" />
                Back to {restaurantName || 'restaurant'}
              </Link>
            </Button>
          </div>

          {branches.length > 1 && (
            <div className="mb-6">
              <label className="mb-1 block text-sm font-medium">Branch</label>
              <Select value={String(branchId)} onValueChange={(v) => setBranchId(Number(v))}>
                <SelectTrigger>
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
          )}

          <div className="mb-8 flex items-center justify-between">
            {STEPS.map((label, index) => (
              <div key={label} className="flex items-center gap-2">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                    index <= step ? 'bg-orange-500 text-white' : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {index + 1}
                </div>
                <span
                  className={`hidden text-sm sm:block ${
                    index === step ? 'font-semibold text-gray-800' : 'text-gray-400'
                  }`}
                >
                  {label}
                </span>
                {index < STEPS.length - 1 && (
                  <ChevronRight className="mx-1 h-4 w-4 text-gray-300" />
                )}
              </div>
            ))}
          </div>

          <Card>
            <CardContent className="p-6">
              {step === 0 && (
                <div className="space-y-6">
                  <CardTitle className="flex items-center gap-2">
                    <Calendar className="h-5 w-5" />
                    Select Date & Party Size
                  </CardTitle>
                  <div>
                    <label className="mb-1 block text-sm font-medium">Reservation Date</label>
                    <Input
                      type="date"
                      min={minDate}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium">Party Size</label>
                    <div className="flex items-center gap-3">
                      <Button
                        variant="outline"
                        size="sm"
                        type="button"
                        onClick={() => setPartySize((p) => Math.max(1, p - 1))}
                      >
                        −
                      </Button>
                      <span className="w-8 text-center text-xl font-bold">{partySize}</span>
                      <Button
                        variant="outline"
                        size="sm"
                        type="button"
                        onClick={() => setPartySize((p) => Math.min(20, p + 1))}
                      >
                        +
                      </Button>
                      <span className="ml-2 text-gray-500">
                        <Users className="mr-1 inline h-4 w-4" />
                        guests
                      </span>
                    </div>
                  </div>
                  <Button className="w-full" disabled={!date} onClick={() => setStep(1)}>
                    Continue <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="h-5 w-5" />
                    Select Time
                  </CardTitle>
                  {loadingSlots && <p className="text-gray-500">Loading available times…</p>}
                  {timeSlotsError && (
                    <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                      <p>Could not load available times.</p>
                      <p className="text-xs text-red-600">
                        {(timeSlotsErrorObj as Error)?.message ||
                          'Make sure the backend is running and migrations are applied.'}
                      </p>
                      <Button type="button" size="sm" variant="outline" onClick={() => refetchTimeSlots()}>
                        Retry
                      </Button>
                    </div>
                  )}
                  {!loadingSlots && !timeSlotsError && timeSlots.length === 0 && (
                    <p className="text-gray-500">
                      No time slots available on this date. The restaurant may be closed — try another
                      day.
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {timeSlots.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setSelectedTime(slot.start_time)}
                        className={`rounded-xl border-2 p-3 text-sm font-medium transition-all ${
                          selectedTime === slot.start_time
                            ? 'border-orange-500 bg-orange-50 text-orange-700'
                            : 'border-gray-200 hover:border-orange-300'
                        }`}
                      >
                        {slot.start_time.slice(0, 5)}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-3 pt-2">
                    <Button variant="outline" onClick={() => setStep(0)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button className="flex-1" disabled={!selectedTime} onClick={() => setStep(2)}>
                      Continue <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <CardTitle className="flex items-center gap-2">
                    <MapPin className="h-5 w-5" />
                    Choose Table
                  </CardTitle>

                  {derivedFloors.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveFloorId('all')}
                        className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                          activeFloorId === 'all'
                            ? 'bg-orange-500 text-white'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        All floors
                      </button>
                      {derivedFloors.map((floor) => (
                        <button
                          key={floor.id ?? 'general'}
                          type="button"
                          onClick={() => setActiveFloorId(floor.id ?? null)}
                          className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                            activeFloorId === (floor.id ?? null)
                              ? 'bg-orange-500 text-white'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {floor.name}
                        </button>
                      ))}
                    </div>
                  )}

                  {derivedFloors.length === 1 && (
                    <p className="text-sm text-gray-500">
                      Floor: <span className="font-medium text-gray-700">{derivedFloors[0].name}</span>
                    </p>
                  )}

                  {loadingTables && <p className="text-gray-500">Checking availability…</p>}
                  {tablesError && (
                    <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                      <p>Could not load tables.</p>
                      <p className="text-xs text-red-600">
                        {(tablesErrorObj as Error)?.message ||
                          'Check that the backend is running and migrations are applied.'}
                      </p>
                      <Button type="button" size="sm" variant="outline" onClick={() => refetchTables()}>
                        Retry
                      </Button>
                    </div>
                  )}
                  {!loadingTables && !tablesError && visibleTables.length === 0 && (
                    <p className="text-amber-600">
                      No tables available for {partySize} guests at this time. You can skip — the
                      restaurant will assign one.
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {visibleTables.map((table) => (
                      <button
                        key={table.id}
                        type="button"
                        onClick={() => setSelectedTableId(table.id)}
                        className={`rounded-xl border-2 p-4 text-left transition-all ${
                          selectedTableId === table.id
                            ? 'border-orange-500 bg-orange-50'
                            : 'border-gray-200 hover:border-orange-300'
                        }`}
                      >
                        <p className="font-bold">{table.display_label || table.table_number}</p>
                        <p className="text-sm text-gray-500">{table.floor || '—'}</p>
                        <p className="text-sm text-gray-500">
                          <Users className="mr-1 inline h-3 w-3" />
                          {table.effective_min_capacity ?? table.min_capacity ?? 1}–
                          {table.effective_capacity ?? table.capacity} seats
                          {table.is_merged_group ? ' · merged' : ''}
                        </p>
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400">
                    Table selection is optional — the restaurant can assign one for you.
                  </p>
                  <div className="flex gap-3 pt-2">
                    <Button variant="outline" onClick={() => setStep(1)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button className="flex-1" onClick={() => setStep(3)}>
                      Continue <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <CardTitle>Your Details</CardTitle>
                  <div className="space-y-1 rounded-xl bg-orange-50 p-4 text-sm">
                    <p>
                      <span className="font-medium">Date:</span> {date}
                    </p>
                    <p>
                      <span className="font-medium">Time:</span> {selectedTime?.slice(0, 5)}
                    </p>
                    <p>
                      <span className="font-medium">Party:</span> {partySize} guests
                    </p>
                    {selectedTable && (
                      <p>
                        <span className="font-medium">Table:</span>{' '}
                        {selectedTable.display_label || selectedTable.table_number}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium">Full Name *</label>
                    <Input
                      placeholder="Your name"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium">Phone Number *</label>
                    <Input
                      placeholder="+91 98765 43210"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium">Email (optional)</label>
                    <Input
                      type="email"
                      placeholder="you@email.com"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium">Special Requests</label>
                    <Textarea
                      placeholder="Dietary requirements, occasion, seating preference…"
                      value={specialRequests}
                      onChange={(e) => setSpecialRequests(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <Button variant="outline" onClick={() => setStep(2)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      className="flex-1 bg-orange-500 hover:bg-orange-600"
                      disabled={!guestName || !guestPhone || createReservation.isPending}
                      onClick={handleConfirm}
                    >
                      {createReservation.isPending ? 'Booking…' : 'Confirm Reservation'}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ProceedToPayLoginSheet
        open={loginSheetOpen}
        onOpenChange={setLoginSheetOpen}
        onAuthenticated={() => setLoginSheetOpen(false)}
      />
    </AppLayout>
  );
};

export default RestaurantReserve;
