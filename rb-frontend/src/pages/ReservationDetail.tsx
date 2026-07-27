import { Link, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Calendar, Clock, MapPin, Phone, User, Users, ChevronLeft } from 'lucide-react';

import AppLayout from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { useCancelReservation, useReservationDetail } from '@/hooks/useReservations';
import { formatReservationTime } from '@/lib/reservationSlots';
import { cn } from '@/lib/utils';

const statusBadge: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-600',
  no_show: 'bg-orange-100 text-orange-800',
  completed: 'bg-blue-100 text-blue-800',
  seated: 'bg-violet-100 text-violet-800',
};

const ReservationDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const reservationId = Number(id);
  const { data: reservation, isLoading } = useReservationDetail(reservationId);
  const cancelReservation = useCancelReservation();

  if (isLoading || !reservation) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-2xl px-4 py-16 text-center text-gray-500">
          {isLoading ? 'Loading reservation…' : 'Reservation not found.'}
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl px-4 py-8">
        <Button variant="ghost" size="sm" asChild className="mb-4">
          <Link to="/reservations">
            <ChevronLeft className="mr-1 h-4 w-4" />
            My reservations
          </Link>
        </Button>

        <div className="overflow-hidden rounded-3xl border bg-white shadow-sm">
          <div className="bg-gradient-to-r from-[#f05a28] to-[#ff7a45] px-6 py-5 text-white">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Reservation</p>
            <h1 className="text-xl font-bold">{reservation.restaurant_name}</h1>
            <p className="text-sm text-white/90">{reservation.branch_name}</p>
          </div>

          <div className="space-y-5 p-6">
            <div className="flex items-center justify-between gap-3">
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-bold uppercase',
                  statusBadge[reservation.status] ?? 'bg-gray-100 text-gray-600',
                )}
              >
                {reservation.status.replace(/_/g, ' ')}
              </span>
              <span className="font-mono text-xs text-gray-400">{reservation.reservation_number}</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <Calendar className="h-4 w-4 text-gray-400" />
                {new Date(reservation.reservation_date).toLocaleDateString('en-IN', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <Clock className="h-4 w-4 text-gray-400" />
                {formatReservationTime(reservation.reservation_time)}
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <Users className="h-4 w-4 text-gray-400" />
                {reservation.party_size} guests
              </div>
              {reservation.table_number ? (
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <MapPin className="h-4 w-4 text-gray-400" />
                  {reservation.table_number.includes('(merged)')
                    ? reservation.table_number
                    : `Table ${reservation.table_number}`}
                </div>
              ) : null}
            </div>

            {reservation.created_at ? (
              <p className="text-sm text-muted-foreground">
                Booked on {format(new Date(reservation.created_at), 'dd MMM yyyy, h:mm a')}
              </p>
            ) : null}

            {reservation.confirmation_code ? (
              <div className="rounded-2xl border border-dashed border-[#f8ddd3] bg-[#fff7f4] p-4 text-center">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Check-in code</p>
                <p className="mt-1 font-mono text-2xl font-bold tracking-[0.15em] text-[#f05a28]">
                  {reservation.confirmation_code}
                </p>
              </div>
            ) : null}

            <div className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600">
              <p className="font-semibold text-gray-900">Guest details</p>
              <p className="mt-2 flex items-center gap-2">
                <User className="h-3.5 w-3.5" />
                {reservation.guest_name}
              </p>
              <p className="mt-1 flex items-center gap-2">
                <Phone className="h-3.5 w-3.5" />
                {reservation.guest_phone}
              </p>
            </div>

            {reservation.special_requests ? (
              <p className="text-sm text-gray-600">
                <span className="font-semibold text-gray-900">Special requests: </span>
                {reservation.special_requests}
              </p>
            ) : null}

            {reservation.rejection_reason ? (
              <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                <strong>Rejected:</strong> {reservation.rejection_reason}
              </div>
            ) : null}

            <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3 text-xs text-amber-900">
              You can cancel pending or confirmed reservations up to 2 hours before your booking time.
            </div>

            {reservation.can_cancel ? (
              <Button
                variant="outline"
                className="w-full border-red-200 text-red-600 hover:bg-red-50"
                disabled={cancelReservation.isPending}
                onClick={() => void cancelReservation.mutateAsync(reservation.id)}
              >
                Cancel reservation
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default ReservationDetailPage;
