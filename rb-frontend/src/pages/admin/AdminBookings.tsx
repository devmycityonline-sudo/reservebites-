import { useState } from 'react';
import { format } from 'date-fns';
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
import { cn } from '@/lib/utils';
import type { Reservation } from '@/types/reservation';

const AdminBookings = () => {
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = format(tomorrowDate, 'yyyy-MM-dd');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState(todayStr);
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

  const hasActiveFilters =
    statusFilter !== 'all' || dateFilter !== todayStr || search.trim().length > 0;

  const clearAllFilters = () => {
    setStatusFilter('all');
    setDateFilter(todayStr);
    setSearch('');
    setPage(1);
  };

  const setQuickDate = (dateStr: string) => {
    setDateFilter(dateStr);
    setPage(1);
  };

  const clearDateFilter = () => {
    setDateFilter('');
    setPage(1);
  };

  const toggleStatusChip = (status: 'pending' | 'confirmed') => {
    setStatusFilter((current) => (current === status ? 'all' : status));
    setPage(1);
  };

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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleStatusChip('pending')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
              statusFilter === 'pending'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-amber-50 text-amber-800 hover:bg-amber-100',
            )}
          >
            Pending
          </button>
          <button
            type="button"
            onClick={() => toggleStatusChip('confirmed')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
              statusFilter === 'confirmed'
                ? 'bg-[#f05a28] text-white shadow-sm'
                : 'bg-[#fff4ef] text-[#c44a20] hover:bg-[#ffe8de]',
            )}
          >
            Confirmed
          </button>

          <div className="hidden h-5 w-px bg-slate-200 sm:block" />

          <button
            type="button"
            onClick={() => setQuickDate(todayStr)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
              dateFilter === todayStr
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
            )}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setQuickDate(tomorrowStr)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
              dateFilter === tomorrowStr
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
            )}
          >
            Tomorrow
          </button>
          <button
            type="button"
            onClick={clearDateFilter}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
              !dateFilter
                ? 'bg-slate-700 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
            )}
          >
            All dates
          </button>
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
          {hasActiveFilters ? (
            <Button variant="ghost" size="sm" className="text-slate-500" onClick={clearAllFilters}>
              Clear filters
            </Button>
          ) : null}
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
