import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import {
  AlertTriangle,
  Calendar,
  CheckCircle,
  Clock,
  Hash,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';

import {
  useAvailableTables,
  useBranchReservations,
  useBranchReservationSummary,
  useCreateStaffReservation,
  useUpdateBranchReservation,
} from '@/hooks/useReservations';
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { formatPhoneError, isValidIndianPhone, normalizePhoneDigits } from '@/lib/validatePhone';
import { toast } from 'sonner';
import type { Reservation, ReservationTable } from '@/types/reservation';
import ReservationSlotPicker from '@/components/reservations/ReservationSlotPicker';

function ReservationTableAssignSelect({
  value,
  onValueChange,
  tables,
  isLoading,
  noneLabel = 'Auto / already assigned',
}: {
  value: string;
  onValueChange: (value: string) => void;
  tables: ReservationTable[];
  isLoading: boolean;
  noneLabel?: string;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium">Assign table (optional)</label>
      <Select value={value} onValueChange={onValueChange} disabled={isLoading}>
        <SelectTrigger>
          <SelectValue placeholder={isLoading ? 'Checking availability…' : 'Select a table'} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{noneLabel}</SelectItem>
          {tables.map((table) => {
            const available = table.is_available !== false;
            const labelBase = `${table.display_label || table.table_number} — ${
              table.floor || 'Floor'
            } (${table.effective_capacity ?? table.capacity} seats)`;
            return (
              <SelectItem
                key={table.id}
                value={table.id.toString()}
                disabled={!available}
                className={cn(!available && 'opacity-50')}
              >
                {available
                  ? labelBase
                  : `${labelBase} — ${table.unavailable_reason || 'Unavailable'}`}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      {tables.some((table) => table.is_available === false) ? (
        <p className="mt-1.5 text-xs text-slate-500">
          Greyed-out tables are unavailable for this date, time, and party size.
        </p>
      ) : null}
    </div>
  );
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'seated', label: 'Seated' },
  { value: 'completed', label: 'Completed' },
  { value: 'no_show', label: 'No show' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'rejected', label: 'Rejected' },
];

const statusStyle: Record<
  string,
  { badge: string; stripe: string; ring: string; dot: string }
> = {
  pending: {
    badge: 'bg-amber-500/15 text-amber-800 ring-1 ring-amber-500/30',
    stripe: 'bg-amber-500',
    ring: 'hover:ring-amber-500/25',
    dot: 'bg-amber-500',
  },
  confirmed: {
    badge: 'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/30',
    stripe: 'bg-emerald-500',
    ring: 'hover:ring-emerald-500/25',
    dot: 'bg-emerald-500',
  },
  seated: {
    badge: 'bg-violet-500/15 text-violet-800 ring-1 ring-violet-500/30',
    stripe: 'bg-violet-500',
    ring: 'hover:ring-violet-500/25',
    dot: 'bg-violet-500',
  },
  completed: {
    badge: 'bg-sky-500/15 text-sky-800 ring-1 ring-sky-500/30',
    stripe: 'bg-sky-500',
    ring: 'hover:ring-sky-500/25',
    dot: 'bg-sky-500',
  },
  no_show: {
    badge: 'bg-orange-500/15 text-orange-800 ring-1 ring-orange-500/30',
    stripe: 'bg-orange-500',
    ring: 'hover:ring-orange-500/25',
    dot: 'bg-orange-500',
  },
  cancelled: {
    badge: 'bg-slate-500/10 text-slate-600 ring-1 ring-slate-400/25',
    stripe: 'bg-slate-400',
    ring: 'hover:ring-slate-400/20',
    dot: 'bg-slate-400',
  },
  rejected: {
    badge: 'bg-rose-500/15 text-rose-800 ring-1 ring-rose-500/30',
    stripe: 'bg-rose-500',
    ring: 'hover:ring-rose-500/25',
    dot: 'bg-rose-500',
  },
};

type ActionType = 'confirm' | 'reject' | 'seat' | 'no_show' | 'complete' | 'cancel' | null;

type BranchReservationsPanelProps = {
  restaurantId: number;
  branchId: number;
};

function statusLabel(status: string) {
  return status.replace(/_/g, ' ');
}

export default function BranchReservationsPanel({
  restaurantId,
  branchId,
}: BranchReservationsPanelProps) {
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = format(tomorrowDate, 'yyyy-MM-dd');

  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState(todayStr);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selectedReservation, setSelectedReservation] = useState<Reservation | null>(null);
  const [actionType, setActionType] = useState<ActionType>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [assignTableId, setAssignTableId] = useState('none');
  const [newBookingOpen, setNewBookingOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingReservation, setEditingReservation] = useState<Reservation | null>(null);
  const [newGuestName, setNewGuestName] = useState('');
  const [newGuestPhone, setNewGuestPhone] = useState('');
  const [newPartySize, setNewPartySize] = useState(2);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newSource, setNewSource] = useState<'phone' | 'walk_in' | 'staff'>('phone');
  const [newRequests, setNewRequests] = useState('');
  const [editGuestName, setEditGuestName] = useState('');
  const [editGuestPhone, setEditGuestPhone] = useState('');
  const [editPartySize, setEditPartySize] = useState(2);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editRequests, setEditRequests] = useState('');
  const [editTableId, setEditTableId] = useState('none');

  const { data, isLoading, refetch, isFetching } = useBranchReservations(restaurantId, branchId, {
    status: statusFilter === 'all' ? undefined : statusFilter,
    date: dateFilter || undefined,
    page,
  });

  const { data: summary } = useBranchReservationSummary(restaurantId, branchId);

  const assignDate = selectedReservation?.reservation_date ?? '';
  const assignTime = selectedReservation?.reservation_time?.slice(0, 5) ?? '';
  const assignPartySize = selectedReservation?.party_size ?? 0;
  const assignDialogOpen = actionType === 'confirm' && !!selectedReservation;

  const {
    data: assignTablesPayload,
    isLoading: assignTablesLoading,
    isFetching: assignTablesFetching,
  } = useAvailableTables(
    branchId,
    assignDate,
    assignPartySize,
    assignTime || undefined,
    assignDialogOpen,
    {
      excludeId: selectedReservation?.id,
      includeUnavailable: true,
    },
  );
  const assignTables = assignTablesPayload?.tables ?? [];

  const editTimeShort = editTime ? editTime.slice(0, 5) : '';
  const editTablesEnabled = editOpen && !!editingReservation && !!editDate && !!editTimeShort && editPartySize > 0;

  const {
    data: editTablesPayload,
    isLoading: editTablesLoading,
    isFetching: editTablesFetching,
  } = useAvailableTables(
    branchId,
    editDate,
    editPartySize,
    editTimeShort || undefined,
    editTablesEnabled,
    {
      excludeId: editingReservation?.id,
      includeUnavailable: true,
    },
  );
  const editTables = editTablesPayload?.tables ?? [];

  useEffect(() => {
    if (!editOpen || editTableId === 'none' || editTablesLoading) return;
    const selected = editTables.find((table) => table.id.toString() === editTableId);
    if (selected && selected.is_available === false) {
      setEditTableId('none');
    }
  }, [editOpen, editTableId, editTables, editTablesLoading]);

  const updateStatus = useUpdateBranchReservation(restaurantId, branchId);
  const createStaffReservation = useCreateStaffReservation(restaurantId, branchId);

  const reservations: Reservation[] = data?.results ?? [];
  const totalPages = data?.total_pages ?? 1;

  const filteredReservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reservations;
    return reservations.filter(
      (r) =>
        r.guest_name.toLowerCase().includes(q) ||
        r.guest_phone.includes(q) ||
        r.reservation_number.toLowerCase().includes(q) ||
        (r.confirmation_code ?? '').toLowerCase().includes(q),
    );
  }, [reservations, searchQuery]);

  const stats = useMemo(
    () => ({
      pending: summary?.pending ?? 0,
      today: summary?.today ?? 0,
      confirmed: summary?.confirmed ?? 0,
    }),
    [summary],
  );

  const hasActiveFilters =
    statusFilter !== 'all' || dateFilter !== todayStr || searchQuery.trim().length > 0;

  const clearAllFilters = () => {
    setStatusFilter('all');
    setDateFilter(todayStr);
    setSearchQuery('');
    setPage(1);
  };

  const clearDateFilter = () => {
    setDateFilter('');
    setPage(1);
  };

  const openAction = (reservation: Reservation, action: ActionType) => {
    setSelectedReservation(reservation);
    setActionType(action);
    setRejectionReason('');
    setInternalNotes(reservation.internal_notes || '');
    setAssignTableId(reservation.table?.toString() ?? 'none');
  };

  const handleSubmitAction = async () => {
    if (!selectedReservation || !actionType) return;
    const statusMap: Record<string, string> = {
      confirm: 'confirmed',
      reject: 'rejected',
      seat: 'seated',
      no_show: 'no_show',
      complete: 'completed',
      cancel: 'cancelled',
    };
    const reservation = selectedReservation;
    const isManualBooking =
      reservation.source === 'phone' ||
      reservation.source === 'walk_in' ||
      reservation.source === 'staff';
    const hasGuestEmail = Boolean(reservation.guest_email?.trim());

    await updateStatus.mutateAsync({
      id: reservation.id,
      status: statusMap[actionType],
      ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
      ...(internalNotes ? { internal_notes: internalNotes } : {}),
      ...(assignTableId !== 'none' ? { table: Number(assignTableId) } : {}),
    });

    if (actionType === 'cancel' && isManualBooking && !hasGuestEmail) {
      toast.warning(
        'Booking cancelled. This was a phone booking — notify the guest manually.',
      );
    }

    setSelectedReservation(null);
    setActionType(null);
    refetch();
  };

  const setQuickDate = (dateStr: string) => {
    setDateFilter(dateStr);
    setPage(1);
  };

  const applyPendingFilter = () => {
    setStatusFilter((current) => (current === 'pending' ? 'all' : 'pending'));
    setPage(1);
  };

  const applyTodayFilter = () => {
    setDateFilter(todayStr);
    setPage(1);
  };

  const applyConfirmedFilter = () => {
    setStatusFilter((current) => (current === 'confirmed' ? 'all' : 'confirmed'));
    setPage(1);
  };

  const openEdit = (reservation: Reservation) => {
    setEditingReservation(reservation);
    setEditGuestName(reservation.guest_name);
    setEditGuestPhone(reservation.guest_phone);
    setEditPartySize(reservation.party_size);
    setEditDate(reservation.reservation_date);
    setEditTime(reservation.reservation_time);
    setEditRequests(reservation.special_requests || '');
    setEditTableId(reservation.table?.toString() ?? 'none');
    setEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingReservation) return;
    if (!editGuestName.trim() || !editDate || !editTime) {
      toast.error('Fill in guest name, date, and time');
      return;
    }
    if (!isValidIndianPhone(editGuestPhone)) {
      toast.error(formatPhoneError());
      return;
    }
    if (editTableId !== 'none') {
      const selected = editTables.find((table) => table.id.toString() === editTableId);
      if (selected && selected.is_available === false) {
        toast.error(selected.unavailable_reason || 'Selected table is unavailable for this slot');
        return;
      }
    }
    await updateStatus.mutateAsync({
      id: editingReservation.id,
      guest_name: editGuestName.trim(),
      guest_phone: normalizePhoneDigits(editGuestPhone),
      party_size: editPartySize,
      reservation_date: editDate,
      reservation_time: editTime.length === 5 ? `${editTime}:00` : editTime,
      special_requests: editRequests,
      table: editTableId === 'none' ? null : Number(editTableId),
    });
    setEditOpen(false);
    setEditingReservation(null);
    refetch();
  };

  const openNewBooking = () => {
    setNewDate(todayStr);
    setNewTime('');
    setNewBookingOpen(true);
  };

  const handleCreateBooking = async () => {
    if (!newGuestName.trim() || !newDate || !newTime) {
      toast.error('Fill in guest name, date, and time slot');
      return;
    }
    if (!isValidIndianPhone(newGuestPhone)) {
      toast.error(formatPhoneError());
      return;
    }
    await createStaffReservation.mutateAsync({
      branch: branchId,
      guest_name: newGuestName.trim(),
      guest_phone: normalizePhoneDigits(newGuestPhone),
      party_size: newPartySize,
      reservation_date: newDate,
      reservation_time: newTime.length === 5 ? `${newTime}:00` : newTime,
      special_requests: newRequests,
      source: newSource,
    });
    setNewBookingOpen(false);
    setNewGuestName('');
    setNewGuestPhone('');
    setNewRequests('');
    setNewTime('');
    refetch();
  };

  const canEditReservation = (status: string) => status === 'pending' || status === 'confirmed';

  if (!restaurantId || !branchId) {
    return (
      <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-gray-500">
        Select a branch to view reservations.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Compact toolbar: stats + filters + refresh */}
      <div className="sticky top-0 z-10 space-y-2 rounded-xl border border-slate-200/80 bg-white/95 p-2.5 shadow-sm backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={applyPendingFilter}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
              statusFilter === 'pending'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-amber-50 text-amber-800 hover:bg-amber-100',
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', statusFilter === 'pending' ? 'bg-white' : 'bg-amber-500')} />
            Pending
            <span className="tabular-nums opacity-90">{stats.pending}</span>
          </button>
          <button
            type="button"
            onClick={applyTodayFilter}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
              dateFilter === todayStr
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', dateFilter === todayStr ? 'bg-white' : 'bg-emerald-500')} />
            Today
            <span className="tabular-nums opacity-90">{stats.today}</span>
          </button>
          <button
            type="button"
            onClick={applyConfirmedFilter}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
              statusFilter === 'confirmed'
                ? 'bg-[#f05a28] text-white shadow-sm'
                : 'bg-[#fff4ef] text-[#c44a20] hover:bg-[#ffe8de]',
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', statusFilter === 'confirmed' ? 'bg-white' : 'bg-[#f05a28]')} />
            Confirmed
            <span className="tabular-nums opacity-90">{stats.confirmed}</span>
          </button>

          <div className="hidden h-5 w-px bg-slate-200 sm:block" />

          <div className="relative min-w-[140px] flex-1">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search name, phone, ref…"
              className="h-8 border-slate-200 bg-slate-50/80 pl-8 text-xs focus-visible:bg-white"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-[7.5rem] border-slate-200 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            className={cn(
              'h-8 px-2.5 text-xs',
              dateFilter === tomorrowStr && 'border-emerald-600 bg-emerald-50 text-emerald-800',
            )}
            onClick={() => setQuickDate(tomorrowStr)}
          >
            Tomorrow
          </Button>
          <Button
            variant="outline"
            size="sm"
            className={cn('h-8 px-2.5 text-xs', !dateFilter && 'border-slate-400 bg-slate-100')}
            onClick={clearDateFilter}
          >
            All dates
          </Button>
          <Input
            type="date"
            className="h-8 w-[9.5rem] border-slate-200 text-xs"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
          />
          {hasActiveFilters ? (
            <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-slate-500" onClick={clearAllFilters}>
              Clear filters
            </Button>
          ) : null}

          <Button
            size="sm"
            className="h-8 bg-[#f05a28] px-2.5 text-xs text-white hover:bg-[#d94f21]"
            onClick={openNewBooking}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            New booking
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="ml-auto h-8 shrink-0 px-2.5 text-xs"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
            <span className="sr-only sm:not-sr-only sm:ml-1">Refresh</span>
          </Button>
        </div>

        {(statusFilter !== 'all' || dateFilter !== todayStr || searchQuery.trim()) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
            <span>Active filters:</span>
            {statusFilter !== 'all' && (
              <button
                type="button"
                className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
                onClick={() => {
                  setStatusFilter('all');
                  setPage(1);
                }}
              >
                {statusLabel(statusFilter)} ×
              </button>
            )}
            {dateFilter !== todayStr && (
              <button
                type="button"
                className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
                onClick={() => {
                  setDateFilter(todayStr);
                  setPage(1);
                }}
              >
                {dateFilter || 'All dates'} ×
              </button>
            )}
            {searchQuery.trim() && (
              <button
                type="button"
                className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
                onClick={() => setSearchQuery('')}
              >
                &ldquo;{searchQuery.trim()}&rdquo; ×
              </button>
            )}
          </div>
        )}
      </div>

      {isLoading ? (
        <p className="py-8 text-center text-sm text-slate-500">Loading reservations…</p>
      ) : null}

      {!isLoading && filteredReservations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 text-center">
          <Calendar className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">No reservations found</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {hasActiveFilters
              ? 'No bookings match your current filters.'
              : 'New booking requests will appear here.'}
          </p>
          {hasActiveFilters ? (
            <Button variant="outline" size="sm" className="mt-3 h-8 text-xs" onClick={clearAllFilters}>
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : null}

      {!isLoading && filteredReservations.length > 0 ? (
      <>
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <div className="hidden border-b border-slate-100 bg-slate-50/90 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_minmax(0,0.9fr)_auto] lg:gap-3">
          <span>Guest</span>
          <span>When &amp; party</span>
          <span>Contact &amp; table</span>
          <span className="text-right">Actions</span>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredReservations.map((reservation) => {
            const style = statusStyle[reservation.status] ?? statusStyle.cancelled;
            return (
              <div
                key={reservation.id}
                className={cn(
                  'group relative flex flex-col gap-2 px-3 py-2 transition',
                  'hover:bg-gradient-to-r hover:from-slate-50/90 hover:to-white',
                  'lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_minmax(0,0.9fr)_auto] lg:items-center lg:gap-3 lg:py-2',
                )}
              >
                <div className={cn('absolute bottom-0 left-0 top-0 w-1', style.stripe)} />

                {/* Guest + status */}
                <div className="min-w-0 pl-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-slate-900">{reservation.guest_name}</span>
                    <span
                      className={cn(
                        'rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                        style.badge,
                      )}
                    >
                      {statusLabel(reservation.status)}
                    </span>
                    {reservation.source ? (
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-600">
                        {reservation.source.replace(/_/g, ' ')}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0 text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-0.5 font-mono">
                      <Hash className="h-2.5 w-2.5" />
                      {reservation.reservation_number}
                    </span>
                    {reservation.confirmation_code ? (
                      <span className="rounded bg-[#fff4ef] px-1 py-px font-mono font-semibold text-[#f05a28]">
                        {reservation.confirmation_code}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Date / time / party */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-2 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                    <Calendar className="h-3 w-3 text-[#f05a28]" />
                    {reservation.reservation_date}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-slate-400" />
                    {reservation.reservation_time?.slice(0, 5)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3 text-slate-400" />
                    {reservation.party_size}
                  </span>
                  {reservation.special_requests ? (
                    <span
                      className="max-w-[12rem] truncate text-[11px] italic text-slate-400"
                      title={reservation.special_requests}
                    >
                      &ldquo;{reservation.special_requests}&rdquo;
                    </span>
                  ) : null}
                </div>

                {/* Contact + table */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-2 text-xs text-slate-600">
                  <a
                    href={`tel:${reservation.guest_phone}`}
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#f05a28]"
                  >
                    <Phone className="h-3 w-3" />
                    {reservation.guest_phone}
                  </a>
                  {reservation.table_number ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-1.5 py-0.5 text-[11px] font-semibold text-violet-700">
                      <MapPin className="h-3 w-3" />
                      {reservation.table_number}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">No table</span>
                  )}
                </div>

                {/* Actions */}
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1 pl-2">
                  {canEditReservation(reservation.status) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs"
                      onClick={() => openEdit(reservation)}
                    >
                      <Pencil className="mr-1 h-3.5 w-3.5" />
                      Edit
                    </Button>
                  ) : null}
                  {reservation.status === 'pending' ? (
                    <>
                      <Button
                        size="sm"
                        className="h-7 bg-emerald-600 px-2.5 text-xs text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98]"
                        onClick={() => openAction(reservation, 'confirm')}
                      >
                        <CheckCircle className="mr-1 h-3.5 w-3.5" />
                        Confirm
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-rose-200 px-2.5 text-xs text-rose-600 hover:bg-rose-50 active:scale-[0.98]"
                        onClick={() => openAction(reservation, 'reject')}
                      >
                        <X className="mr-1 h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </>
                  ) : null}
                  {reservation.status === 'confirmed' ? (
                    <>
                      <Button
                        size="sm"
                        className="h-7 bg-violet-600 px-2.5 text-xs text-white shadow-sm hover:bg-violet-700 active:scale-[0.98]"
                        onClick={() => openAction(reservation, 'seat')}
                      >
                        Seat
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-slate-200 px-2 text-xs text-slate-600 hover:bg-slate-50 active:scale-[0.98]"
                        onClick={() => openAction(reservation, 'cancel')}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : null}
                  {reservation.status === 'seated' ? (
                    <>
                      <Button
                        size="sm"
                        className="h-7 bg-sky-600 px-2.5 text-xs text-white shadow-sm hover:bg-sky-700 active:scale-[0.98]"
                        onClick={() => openAction(reservation, 'complete')}
                      >
                        Complete
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-orange-200 px-2 text-xs text-orange-600 hover:bg-orange-50 active:scale-[0.98]"
                        onClick={() => openAction(reservation, 'no_show')}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span className="sr-only sm:not-sr-only sm:ml-1">No show</span>
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-center gap-2 py-1">
          <Button variant="outline" size="sm" className="h-7 text-xs" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
            Prev
          </Button>
          <span className="text-xs text-slate-500">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            disabled={page === totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
      </>
      ) : null}

      <Dialog open={!!actionType} onOpenChange={() => setActionType(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {actionType === 'confirm' && 'Confirm reservation'}
              {actionType === 'reject' && 'Reject reservation'}
              {actionType === 'seat' && 'Seat guest'}
              {actionType === 'no_show' && 'Mark as no show'}
              {actionType === 'complete' && 'Complete reservation'}
              {actionType === 'cancel' && 'Cancel reservation'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {selectedReservation ? (
              <div className="rounded-lg border border-[#f05a28]/20 bg-[#fff4ef] p-3 text-sm">
                <p className="font-semibold text-gray-900">{selectedReservation.guest_name}</p>
                <p className="text-gray-600">
                  {selectedReservation.party_size} guests · {selectedReservation.reservation_date} at{' '}
                  {selectedReservation.reservation_time?.slice(0, 5)}
                </p>
              </div>
            ) : null}
            {actionType === 'confirm' ? (
              <ReservationTableAssignSelect
                value={assignTableId}
                onValueChange={setAssignTableId}
                tables={assignTables}
                isLoading={assignTablesLoading || assignTablesFetching}
              />
            ) : null}
            {actionType === 'reject' ? (
              <div>
                <label className="mb-1.5 block text-sm font-medium">Reason for rejection *</label>
                <Textarea
                  placeholder="Fully booked, private event, etc."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                />
              </div>
            ) : null}
            <div>
              <label className="mb-1.5 block text-sm font-medium">Internal notes (optional)</label>
              <Textarea
                placeholder="Visible to staff only…"
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionType(null)}>
              Cancel
            </Button>
            <Button
              disabled={(actionType === 'reject' && !rejectionReason) || updateStatus.isPending}
              onClick={handleSubmitAction}
              className={cn(
                actionType === 'reject'
                  ? 'bg-red-600 hover:bg-red-700'
                  : actionType === 'confirm'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-[#f05a28] hover:bg-[#d94f21]',
              )}
            >
              {updateStatus.isPending ? 'Saving…' : 'Confirm action'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={newBookingOpen} onOpenChange={setNewBookingOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New manual booking</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-medium">Guest name *</label>
              <Input value={newGuestName} onChange={(e) => setNewGuestName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Phone *</label>
              <Input value={newGuestPhone} onChange={(e) => setNewGuestPhone(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium">Date *</label>
                <Input
                  type="date"
                  value={newDate}
                  onChange={(e) => {
                    setNewDate(e.target.value);
                    setNewTime('');
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Party size</label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={newPartySize}
                  onChange={(e) => setNewPartySize(Number(e.target.value) || 1)}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Time slot *</label>
              <ReservationSlotPicker
                branchId={branchId}
                restaurantId={restaurantId}
                staffMode
                date={newDate}
                partySize={newPartySize}
                selectedTime={newTime}
                onSelectTime={setNewTime}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Source</label>
              <Select value={newSource} onValueChange={(v) => setNewSource(v as typeof newSource)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="phone">Phone</SelectItem>
                  <SelectItem value="walk_in">Walk-up (logged reservation)</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-[11px] text-slate-500">
                “Walk-up” tags how this reservation was taken. It does not add anyone to the live
                Walk-In Queue.
              </p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Notes</label>
              <Textarea value={newRequests} onChange={(e) => setNewRequests(e.target.value)} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewBookingOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-[#f05a28] hover:bg-[#d94f21]"
              disabled={createStaffReservation.isPending || !newTime}
              onClick={() => void handleCreateBooking()}
            >
              Create booking
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setEditingReservation(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit reservation</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-medium">Guest name *</label>
              <Input value={editGuestName} onChange={(e) => setEditGuestName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Phone *</label>
              <Input value={editGuestPhone} onChange={(e) => setEditGuestPhone(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium">Date *</label>
                <Input
                  type="date"
                  value={editDate}
                  onChange={(e) => {
                    setEditDate(e.target.value);
                    setEditTime('');
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Party size</label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={editPartySize}
                  onChange={(e) => setEditPartySize(Number(e.target.value) || 1)}
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Time slot *</label>
              <ReservationSlotPicker
                branchId={branchId}
                date={editDate}
                partySize={editPartySize}
                selectedTime={editTime}
                onSelectTime={setEditTime}
                includeTime={
                  editingReservation && editDate === editingReservation.reservation_date
                    ? editingReservation.reservation_time
                    : undefined
                }
              />
            </div>
            {editTimeShort ? (
              <ReservationTableAssignSelect
                value={editTableId}
                onValueChange={setEditTableId}
                tables={editTables}
                isLoading={editTablesLoading || editTablesFetching}
                noneLabel="No table assigned"
              />
            ) : (
              <p className="text-xs text-slate-500">Select a time slot to see table availability.</p>
            )}
            <div>
              <label className="mb-1 block text-sm font-medium">Notes</label>
              <Textarea value={editRequests} onChange={(e) => setEditRequests(e.target.value)} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-[#f05a28] hover:bg-[#d94f21]"
              disabled={updateStatus.isPending || !editTime}
              onClick={() => void handleSaveEdit()}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
