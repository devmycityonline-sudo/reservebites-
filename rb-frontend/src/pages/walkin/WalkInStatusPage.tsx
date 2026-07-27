import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { CheckCircle2, Loader2, UtensilsCrossed } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { saveGuestDiningProfile } from "@/lib/guestDiningSession";
import { ensureWalkInProximity } from "@/lib/walkinProximity";
import { walkinApi } from "@/services/walkinApi";
import type { WalkInStatusResponse } from "@/types/walkin";
import { cn } from "@/lib/utils";

const WalkInStatusPage = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const navState = (location.state as {
    guestName?: string;
    guestPhone?: string;
    partySize?: number;
  } | null) ?? null;
  const guestNameFromState = navState?.guestName;
  const [menuChecking, setMenuChecking] = useState(false);

  const statusQuery = useQuery({
    queryKey: ["walkin-status", token],
    queryFn: () => walkinApi.getStatus(token!),
    enabled: Boolean(token),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "called") return 5_000;
      if (status === "waiting") return 10_000;
      return false;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => walkinApi.cancel(token!),
    onSuccess: (data) => {
      queryClient.setQueryData(["walkin-status", token], data);
      toast.success("Your spot was cancelled");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const seatMutation = useMutation({
    mutationFn: () => walkinApi.confirmSeat(token!),
    onSuccess: (data) => {
      queryClient.setQueryData(["walkin-status", token], data);
      toast.success("Welcome! Enjoy your meal.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const entry = statusQuery.data;

  const openMenuIfNearby = async (qrToken: string) => {
    if (!entry) return;
    setMenuChecking(true);
    try {
      const result = await ensureWalkInProximity(entry);
      if (!result.ok) {
        toast.error(result.reason);
        return;
      }
      saveGuestDiningProfile({
        guestName: entry.guest_name || guestNameFromState || '',
        guestPhone: entry.guest_phone || navState?.guestPhone || '',
        partySize: entry.party_size || navState?.partySize || 1,
        source: 'walkin',
      });
      navigate(`/table/${qrToken}`, {
        state: {
          fromWalkIn: true,
          guestName: entry.guest_name || guestNameFromState,
          guestPhone: entry.guest_phone || navState?.guestPhone,
          partySize: entry.party_size || navState?.partySize || 1,
        },
      });
    } finally {
      setMenuChecking(false);
    }
  };

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <p className="text-slate-600">Invalid status link.</p>
      </div>
    );
  }

  if (statusQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-orange-50/30">
        <Loader2 className="h-8 w-8 animate-spin text-[#f05a28]" />
      </div>
    );
  }

  if (statusQuery.isError || !entry) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-sm rounded-2xl border bg-white p-8 text-center shadow-sm">
          <p className="font-semibold text-slate-900">Queue entry not found</p>
          <p className="mt-2 text-sm text-slate-500">This link may have expired.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 via-white to-white px-4 py-8">
      <div className="mx-auto max-w-md">
        <div className="mb-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-[#f05a28]">ReserveBites</p>
          <h1 className="mt-2 text-xl font-bold text-slate-900">{entry.restaurant_name}</h1>
          <p className="text-sm text-slate-600">{entry.branch_name}</p>
        </div>

        <StatusCard
          entry={entry}
          guestLabel={guestNameFromState || entry.guest_name}
          onCancel={() => cancelMutation.mutate()}
          onConfirmSeat={() => seatMutation.mutate()}
          cancelling={cancelMutation.isPending}
          confirming={seatMutation.isPending}
          menuChecking={menuChecking}
          onOpenMenu={(qr) => void openMenuIfNearby(qr)}
          onRejoin={() => navigate(`/walkin/${entry.branch_walkin_token}`)}
        />

        <p className="mt-4 text-center text-xs text-slate-400">
          Joined {formatDistanceToNow(new Date(entry.joined_at), { addSuffix: true })}
        </p>
      </div>
    </div>
  );
};

type StatusCardProps = {
  entry: WalkInStatusResponse;
  guestLabel: string;
  onCancel: () => void;
  onConfirmSeat: () => void;
  cancelling: boolean;
  confirming: boolean;
  menuChecking: boolean;
  onOpenMenu: (qrToken: string) => void;
  onRejoin: () => void;
};

const StatusCard = ({
  entry,
  guestLabel,
  onCancel,
  onConfirmSeat,
  cancelling,
  confirming,
  menuChecking,
  onOpenMenu,
  onRejoin,
}: StatusCardProps) => {
  if (entry.status === "waiting") {
    const position = entry.position_in_line ?? entry.queue_position;
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <p className="text-sm text-slate-600">Hi {guestLabel}</p>
        <p className="mt-4 text-5xl font-black text-[#f05a28]">#{position}</p>
        <p className="mt-1 text-sm font-medium text-slate-700">in line</p>
        <p className="mt-3 text-sm text-slate-600">
          <span className="font-semibold">{entry.party_size}</span> guests
        </p>
        <WaitingDots />
        <p className="mt-4 text-sm text-slate-500">
          {entry.estimated_wait
            ? `Estimated wait ~${entry.estimated_wait} min`
            : "We'll notify you when your table is ready"}
        </p>
        <Button
          variant="outline"
          className="mt-6 w-full border-red-200 text-red-600 hover:bg-red-50"
          disabled={cancelling}
          onClick={onCancel}
        >
          {cancelling ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cancel my spot"}
        </Button>
      </div>
    );
  }

  if (entry.status === "called") {
    const table = entry.assigned_table;
    return (
      <div className="rounded-2xl border border-green-200 bg-green-50 p-6 text-center shadow-sm">
        <p className="text-lg font-bold text-green-800">Your table is ready!</p>
        <p className="mt-3 text-3xl font-black text-slate-900">
          Table {table?.table_number ?? "—"}
        </p>
        {table?.floor_name ? (
          <p className="mt-1 text-sm text-slate-600">({table.floor_name})</p>
        ) : null}
        <p className="mt-4 text-sm text-green-700">Please check in within 10 minutes</p>
        <Button
          className="mt-6 w-full bg-green-600 hover:bg-green-700"
          disabled={confirming}
          onClick={onConfirmSeat}
        >
          {confirming ? <Loader2 className="h-4 w-4 animate-spin" /> : "I'm here"}
        </Button>
        {table?.qr_token ? (
          <Button
            type="button"
            variant="outline"
            className="mt-2 w-full"
            disabled={menuChecking}
            onClick={() => onOpenMenu(table.qr_token!)}
          >
            {menuChecking ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <UtensilsCrossed className="mr-2 h-4 w-4" />
            )}
            View Menu
          </Button>
        ) : null}
      </div>
    );
  }

  if (entry.status === "seated") {
    const table = entry.assigned_table;
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
        <p className="mt-3 text-lg font-bold text-slate-900">Welcome! Enjoy your meal.</p>
        {table ? (
          <p className="mt-2 text-sm text-slate-600">Table {table.table_number}</p>
        ) : null}
        {table?.qr_token ? (
          <Button
            type="button"
            className="mt-6 w-full bg-[#f05a28] hover:bg-[#d94f21]"
            disabled={menuChecking}
            onClick={() => onOpenMenu(table.qr_token!)}
          >
            {menuChecking ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <UtensilsCrossed className="mr-2 h-4 w-4" />
            )}
            View Menu
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <p className="text-slate-700">This queue entry is no longer active.</p>
      <Button className="mt-6 w-full bg-[#f05a28] hover:bg-[#d94f21]" onClick={onRejoin}>
        Join again
      </Button>
    </div>
  );
};

const WaitingDots = () => (
  <div className="mt-6 flex justify-center gap-1.5">
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className={cn("h-2 w-2 rounded-full bg-[#f05a28] animate-pulse")}
        style={{ animationDelay: `${i * 0.2}s` }}
      />
    ))}
  </div>
);

export default WalkInStatusPage;
