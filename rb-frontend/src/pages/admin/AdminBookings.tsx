import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
import { useAdminReservations, useUpdateAdminReservation } from '@/hooks/useReservations';
import { downloadAdminReservationsCsv } from '@/services/reservationService';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Reservation } from '@/types/reservation';

const AdminBookings = () => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [statusEdits, setStatusEdits] = useState<Record<number, string>>({});

  const { data, isLoading, refetch } = useAdminReservations({
    status: statusFilter === 'all' ? undefined : statusFilter,
    date: dateFilter || undefined,
    search: search || undefined,
    page,
  });

  const reservations: Reservation[] = data?.results ?? [];
  const totalPages = data?.total_pages ?? 1;
  const updateAdminReservation = useUpdateAdminReservation();

  const handleStatusUpdate = async (reservation: Reservation) => {
    const nextStatus = statusEdits[reservation.id];
    if (!nextStatus || nextStatus === reservation.status) return;
    await updateAdminReservation.mutateAsync({ id: reservation.id, status: nextStatus });
    refetch();
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await downloadAdminReservationsCsv({
        status: statusFilter === 'all' ? undefined : statusFilter,
        date: dateFilter || undefined,
        search: search || undefined,
      });
      toast.success('Reservations exported');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-2xl font-bold">Platform Reservations</h1>
          <Button variant="outline" disabled={exporting || isLoading} onClick={() => void handleExportCsv()}>
            {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
            Export CSV
          </Button>
        </div>

        <div className="flex flex-wrap gap-3">
          <Input
            placeholder="Search name, phone, ref…"
            className="w-60"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                'all',
                'pending',
                'confirmed',
                'seated',
                'completed',
                'cancelled',
                'rejected',
                'no_show',
              ].map((status) => (
                <SelectItem key={status} value={status}>
                  {status === 'all' ? 'All Statuses' : status.replace('_', ' ')}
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
        </div>

        <Card className="rounded-2xl">
          <CardContent className="pt-4">
            <p className="text-sm text-gray-500">
              Total: <strong>{data?.total ?? 0}</strong> reservations
            </p>
          </CardContent>
        </Card>

        {isLoading && <p className="py-8 text-center text-gray-500">Loading…</p>}

        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                {['Ref', 'Guest', 'Restaurant', 'Branch', 'Date', 'Time', 'Party', 'Status', 'Admin'].map(
                  (header) => (
                    <th key={header} className="px-4 py-3 text-left font-semibold text-gray-600">
                      {header}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {reservations.map((reservation) => (
                <tr key={reservation.id} className="border-t hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">
                    {reservation.reservation_number}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{reservation.guest_name}</p>
                    <p className="text-xs text-gray-400">{reservation.guest_phone}</p>
                  </td>
                  <td className="px-4 py-3">{reservation.restaurant_name}</td>
                  <td className="px-4 py-3">{reservation.branch_name}</td>
                  <td className="px-4 py-3">{reservation.reservation_date}</td>
                  <td className="px-4 py-3">{reservation.reservation_time?.slice(0, 5)}</td>
                  <td className="px-4 py-3">{reservation.party_size}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-semibold">
                      {reservation.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Select
                        value={statusEdits[reservation.id] ?? reservation.status}
                        onValueChange={(value) =>
                          setStatusEdits((prev) => ({ ...prev, [reservation.id]: value }))
                        }
                      >
                        <SelectTrigger className="h-8 w-32 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {['pending', 'confirmed', 'seated', 'completed', 'cancelled', 'rejected', 'no_show'].map(
                            (status) => (
                              <SelectItem key={status} value={status}>
                                {status.replace('_', ' ')}
                              </SelectItem>
                            ),
                          )}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        disabled={updateAdminReservation.isPending}
                        onClick={() => void handleStatusUpdate(reservation)}
                      >
                        Update
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoading && reservations.length === 0 && (
            <p className="py-8 text-center text-gray-400">No reservations found.</p>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex justify-center gap-2">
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
      </div>
    </AdminPanelLayout>
  );
};

export default AdminBookings;
