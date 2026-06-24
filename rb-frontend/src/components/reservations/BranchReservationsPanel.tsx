import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle,
  Clock,
  MapPin,
  Phone,
  Users,
  X,
} from 'lucide-react';

import {
  useBranchReservations,
  useUpdateBranchReservation,
} from '@/hooks/useReservations';
import { listTables } from '@/services/tablesService';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import type { Reservation } from '@/types/reservation';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'seated', label: 'Seated' },
  { value: 'completed', label: 'Completed' },
  { value: 'no_show', label: 'No Show' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'rejected', label: 'Rejected' },
];

const statusColor: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  confirmed: 'bg-green-100 text-green-800 border-green-200',
  seated: 'bg-purple-100 text-purple-800 border-purple-200',
  completed: 'bg-blue-100 text-blue-800 border-blue-200',
  no_show: 'bg-orange-100 text-orange-800 border-orange-200',
  cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
  rejected: 'bg-red-100 text-red-800 border-red-200',
};

type ActionType = 'confirm' | 'reject' | 'seat' | 'no_show' | 'complete' | null;

type BranchReservationsPanelProps = {
  restaurantId: number;
  branchId: number;
};

export default function BranchReservationsPanel({
  restaurantId,
  branchId,
}: BranchReservationsPanelProps) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedReservation, setSelectedReservation] = useState<Reservation | null>(null);
  const [actionType, setActionType] = useState<ActionType>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [assignTableId, setAssignTableId] = useState('none');

  const { data, isLoading, refetch } = useBranchReservations(restaurantId, branchId, {
    status: statusFilter === 'all' ? undefined : statusFilter,
    date: dateFilter || undefined,
    page,
  });

  const { data: tables = [] } = useQuery({
    queryKey: ['branch-tables-reservations', restaurantId, branchId],
    queryFn: () => listTables(restaurantId, branchId),
    enabled: !!restaurantId && !!branchId,
  });

  const updateStatus = useUpdateBranchReservation(restaurantId, branchId);

  const reservations: Reservation[] = data?.results ?? [];
  const totalPages = data?.total_pages ?? 1;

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
    };
    await updateStatus.mutateAsync({
      id: selectedReservation.id,
      status: statusMap[actionType],
      ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
      ...(internalNotes ? { internal_notes: internalNotes } : {}),
      ...(assignTableId !== 'none' ? { table: Number(assignTableId) } : {}),
    });
    setSelectedReservation(null);
    setActionType(null);
    refetch();
  };

  if (!restaurantId || !branchId) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-gray-500 shadow-sm">
        Select a branch to view reservations.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Reservations</h1>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <Select
          value={statusFilter}
          onValueChange={(value) => {
            setStatusFilter(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40">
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
        <Input
          type="date"
          className="w-44"
          value={dateFilter}
          onChange={(e) => {
            setDateFilter(e.target.value);
            setPage(1);
          }}
        />
        {dateFilter && (
          <Button variant="ghost" size="sm" onClick={() => setDateFilter('')}>
            Clear Date
          </Button>
        )}
      </div>

      {isLoading && <p className="py-8 text-center text-gray-500">Loading…</p>}
      {!isLoading && reservations.length === 0 && (
        <div className="py-12 text-center text-gray-400">No reservations found.</div>
      )}

      <div className="space-y-3">
        {reservations.map((reservation) => (
          <Card key={reservation.id} className="overflow-hidden">
            <CardContent className="p-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="text-base font-bold">{reservation.guest_name}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${statusColor[reservation.status] || ''}`}
                    >
                      {reservation.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-sm text-gray-500">
                    <span className="flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5" />
                      {reservation.guest_phone}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {reservation.reservation_date}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {reservation.reservation_time?.slice(0, 5)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {reservation.party_size} guests
                    </span>
                    {reservation.table_number && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        Table {reservation.table_number}
                      </span>
                    )}
                  </div>
                  {reservation.special_requests && (
                    <p className="text-xs italic text-gray-400">
                      &ldquo;{reservation.special_requests}&rdquo;
                    </p>
                  )}
                  <p className="font-mono text-xs text-gray-400">
                    {reservation.reservation_number}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {reservation.status === 'pending' && (
                    <>
                      <Button
                        size="sm"
                        className="bg-green-500 text-white hover:bg-green-600"
                        onClick={() => openAction(reservation, 'confirm')}
                      >
                        <CheckCircle className="mr-1 h-4 w-4" />
                        Confirm
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-red-200 text-red-500 hover:bg-red-50"
                        onClick={() => openAction(reservation, 'reject')}
                      >
                        <X className="mr-1 h-4 w-4" />
                        Reject
                      </Button>
                    </>
                  )}
                  {reservation.status === 'confirmed' && (
                    <>
                      <Button
                        size="sm"
                        className="bg-purple-500 text-white hover:bg-purple-600"
                        onClick={() => openAction(reservation, 'seat')}
                      >
                        Seat Guest
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-orange-500"
                        onClick={() => openAction(reservation, 'no_show')}
                      >
                        <AlertTriangle className="mr-1 h-4 w-4" />
                        No Show
                      </Button>
                    </>
                  )}
                  {reservation.status === 'seated' && (
                    <Button
                      size="sm"
                      className="bg-blue-500 text-white hover:bg-blue-600"
                      onClick={() => openAction(reservation, 'complete')}
                    >
                      Complete
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center gap-2 pt-4">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="px-4 py-2 text-sm text-gray-500">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            disabled={page === totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      <Dialog open={!!actionType} onOpenChange={() => setActionType(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionType === 'confirm' && 'Confirm Reservation'}
              {actionType === 'reject' && 'Reject Reservation'}
              {actionType === 'seat' && 'Seat Guest'}
              {actionType === 'no_show' && 'Mark No Show'}
              {actionType === 'complete' && 'Mark as Completed'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {selectedReservation && (
              <div className="rounded-lg bg-gray-50 p-3 text-sm">
                <p>
                  <strong>{selectedReservation.guest_name}</strong> —{' '}
                  {selectedReservation.party_size} guests
                </p>
                <p>
                  {selectedReservation.reservation_date} at{' '}
                  {selectedReservation.reservation_time?.slice(0, 5)}
                </p>
              </div>
            )}
            {actionType === 'confirm' && (
              <div>
                <label className="mb-1 block text-sm font-medium">Assign Table (optional)</label>
                <Select value={assignTableId} onValueChange={setAssignTableId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Auto-assign or select" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Auto / Already assigned</SelectItem>
                    {tables
                      .filter((table) => table.is_active)
                      .map((table) => (
                        <SelectItem key={table.id} value={table.id.toString()}>
                          {table.table_number} — {table.floor_name || 'Floor'} ({table.capacity}{' '}
                          seats)
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {actionType === 'reject' && (
              <div>
                <label className="mb-1 block text-sm font-medium">Reason for Rejection *</label>
                <Textarea
                  placeholder="e.g. Fully booked, private event, etc."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-sm font-medium">Internal Notes (optional)</label>
              <Textarea
                placeholder="Notes visible to staff only…"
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
              className={
                actionType === 'reject'
                  ? 'bg-red-500 hover:bg-red-600'
                  : actionType === 'confirm'
                    ? 'bg-green-500 hover:bg-green-600'
                    : 'bg-orange-500 hover:bg-orange-600'
              }
            >
              {updateStatus.isPending ? 'Saving…' : 'Confirm Action'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
