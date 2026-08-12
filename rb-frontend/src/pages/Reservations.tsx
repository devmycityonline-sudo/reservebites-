import { useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Calendar, Clock, Loader2, MapPin, RefreshCw, Users, X } from 'lucide-react';

import AppLayout from '@/components/layout/AppLayout';
import { ModeNavLink } from '@/hooks/useModeSwitchGuard';
import { ORDER_MODE_HUB_PATHS } from '@/lib/orderMode';
import { useCancelReservation, useMyReservations } from '@/hooks/useReservations';
import { formatReservationTime } from '@/lib/reservationSlots';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { Reservation } from '@/types/reservation';

const STATUS_TABS = [
  { label: 'All', value: undefined, params: {} as const },
  { label: 'Active', value: 'active', params: { status_group: 'active' as const } },
  { label: 'Pending', value: 'pending', params: { status: 'pending' as const } },
  { label: 'Confirmed', value: 'confirmed', params: { status: 'confirmed' as const } },
  { label: 'Past', value: 'past', params: { status_group: 'past' as const, page: 1 } },
  { label: 'Cancelled', value: 'cancelled', params: { status: 'cancelled' as const } },
] as const;

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    pending: 'bg-yellow-100 text-yellow-800',
    confirmed: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
    cancelled: 'bg-gray-100 text-gray-600',
    no_show: 'bg-orange-100 text-orange-800',
    completed: 'bg-blue-100 text-blue-800',
    seated: 'bg-purple-100 text-purple-800',
  };
  return map[status] || 'bg-gray-100 text-gray-600';
};

const Reservations = ({ embedded = false }: { embedded?: boolean }) => {
  const [activeTab, setActiveTab] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [cancelId, setCancelId] = useState<number | null>(null);

  const tabConfig = STATUS_TABS.find((t) => t.value === activeTab) ?? STATUS_TABS[0];
  const queryParams = {
    ...tabConfig.params,
    page: tabConfig.value === 'past' ? page : undefined,
    page_size: tabConfig.value === 'past' ? 20 : undefined,
  };

  const { data, isLoading, refetch } = useMyReservations(queryParams);
  const reservations = data?.results ?? [];
  const totalPages = data?.total_pages ?? 1;
  const cancelReservation = useCancelReservation();

  const handleCancel = async () => {
    if (cancelId) {
      await cancelReservation.mutateAsync(cancelId);
      setCancelId(null);
    }
  };

  const body = (
      <div className={embedded ? 'w-full' : 'mx-auto max-w-3xl px-4 py-8'}>
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">My Reservations</h1>
            <p className="text-sm text-gray-500">Manage, modify, or view your table bookings.</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => refetch()}>
            <RefreshCw className="mr-1 h-4 w-4" />
            Refresh
          </Button>
        </div>

        <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.label}
              type="button"
              onClick={() => {
                setActiveTab(tab.value);
                setPage(1);
              }}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-all ${
                activeTab === tab.value
                  ? 'bg-orange-500 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isLoading && <p className="py-8 text-center text-gray-500">Loading…</p>}
        {!isLoading && reservations.length === 0 && (
          <div className="py-12 text-center">
            <Calendar className="mx-auto mb-3 h-12 w-12 text-gray-300" />
            <p className="text-gray-500">No reservations found.</p>
            <Button asChild className="mt-4 bg-orange-500 hover:bg-orange-600">
              <ModeNavLink to={ORDER_MODE_HUB_PATHS.dine_in}>Book a table</ModeNavLink>
            </Button>
          </div>
        )}

        <div className="space-y-4">
          {reservations.map((reservation: Reservation) => (
            <Card key={reservation.id} className="overflow-hidden transition hover:shadow-md">
              <CardContent className="p-0">
                <Link to={`/reservations/${reservation.id}`} className="block border-b p-4 hover:bg-gray-50/80">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-lg font-bold">{reservation.restaurant_name}</p>
                      <p className="text-sm text-gray-500">{reservation.branch_name}</p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadge(reservation.status)}`}
                    >
                      {reservation.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>
                </Link>
                <div className="grid grid-cols-2 gap-3 p-4 text-sm">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Calendar className="h-4 w-4" />
                    {new Date(reservation.reservation_date).toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Clock className="h-4 w-4" />
                    {formatReservationTime(reservation.reservation_time)}
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Users className="h-4 w-4" />
                    {reservation.party_size} guests
                  </div>
                  {reservation.table_number && (
                    <div className="flex items-center gap-2 text-gray-600">
                      <MapPin className="h-4 w-4" />
                      {reservation.table_number.includes('(merged)')
                        ? reservation.table_number
                        : `Table ${reservation.table_number}`}
                    </div>
                  )}
                </div>
                {reservation.created_at ? (
                  <p className="px-4 pb-2 text-xs text-muted-foreground">
                    Booked on {format(new Date(reservation.created_at), 'dd MMM yyyy')}
                  </p>
                ) : null}
                <div className="flex items-center justify-between px-4 pb-3">
                  <div>
                    <span className="text-xs text-gray-400">Ref: </span>
                    <span className="font-mono text-xs text-gray-600">
                      {reservation.reservation_number}
                    </span>
                    {reservation.confirmation_code && (
                      <span className="ml-3 rounded bg-orange-50 px-2 py-0.5 font-mono text-xs text-orange-700">
                        Code: {reservation.confirmation_code}
                      </span>
                    )}
                  </div>
                  {reservation.can_cancel && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-500 hover:bg-red-50 hover:text-red-700"
                      onClick={() => setCancelId(reservation.id)}
                    >
                      <X className="mr-1 h-4 w-4" />
                      Cancel
                    </Button>
                  )}
                </div>
                {reservation.rejection_reason && (
                  <div className="mx-3 mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                    <strong>Rejected:</strong> {reservation.rejection_reason}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {activeTab === 'past' && totalPages > 1 ? (
          <div className="mt-6 flex justify-center gap-2">
            <Button variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <span className="flex items-center px-4 text-sm text-gray-500">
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
        ) : null}

        <AlertDialog open={!!cancelId} onOpenChange={() => setCancelId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel Reservation?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. The restaurant will be notified.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep Reservation</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleCancel}
                className="bg-red-500 hover:bg-red-600"
              >
                Yes, Cancel
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
  );

  if (embedded) return body;
  return <AppLayout>{body}</AppLayout>;
};

export default Reservations;
