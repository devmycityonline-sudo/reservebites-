import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, MapPin, RefreshCw, Users, X } from 'lucide-react';

import AppLayout from '@/components/layout/AppLayout';
import { useCancelReservation, useMyReservations } from '@/hooks/useReservations';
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
  { label: 'All', value: undefined },
  { label: 'Upcoming', value: 'confirmed' },
  { label: 'Pending', value: 'pending' },
  { label: 'Past', value: 'completed' },
  { label: 'Cancelled', value: 'cancelled' },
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

const Reservations = () => {
  const [activeTab, setActiveTab] = useState<string | undefined>(undefined);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const { data: reservations = [], isLoading, refetch } = useMyReservations(activeTab);
  const cancelReservation = useCancelReservation();

  const handleCancel = async () => {
    if (cancelId) {
      await cancelReservation.mutateAsync(cancelId);
      setCancelId(null);
    }
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl px-4 py-8">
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
              onClick={() => setActiveTab(tab.value)}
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
              <Link to="/dine-in">Book a table</Link>
            </Button>
          </div>
        )}

        <div className="space-y-4">
          {reservations.map((reservation: Reservation) => (
            <Card key={reservation.id} className="overflow-hidden">
              <CardContent className="p-0">
                <div className="flex items-start justify-between border-b p-4">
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
                    {reservation.reservation_time.slice(0, 5)}
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Users className="h-4 w-4" />
                    {reservation.party_size} guests
                  </div>
                  {reservation.table_number && (
                    <div className="flex items-center gap-2 text-gray-600">
                      <MapPin className="h-4 w-4" />
                      Table {reservation.table_number}
                    </div>
                  )}
                </div>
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
    </AppLayout>
  );
};

export default Reservations;
