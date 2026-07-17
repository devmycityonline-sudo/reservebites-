import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import StatusPill from "@/components/panel/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSupportTicketLiveUpdates } from "@/hooks/useSupportTicketLiveUpdates";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import type { SupportTicketWsPayload } from "@/lib/supportTicketWebSocket";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  adminPlatformApi,
  type SupportTicket,
  type SupportTicketDetail,
} from "@/services/adminPlatformService";

const statusTone = (status: string) => {
  if (status === "resolved" || status === "closed") return "green";
  if (status === "open") return "red";
  return "amber";
};

const appendAdminMessage = (
  ticket: SupportTicketDetail,
  message: SupportTicketDetail["messages"][number],
): SupportTicketDetail => {
  if (ticket.messages.some((row) => row.id === message.id)) return ticket;
  return { ...ticket, messages: [...ticket.messages, message] };
};

const AdminSupport = () => {
  const queryClient = useQueryClient();
  const { isSuperAdmin } = useAdminPermissions();
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [reply, setReply] = useState("");

  const ticketsQuery = useQuery({
    queryKey: ["admin-support-tickets", statusFilter, priorityFilter, overdueOnly],
    queryFn: async () => {
      const { data } = await adminPlatformApi.supportTickets({
        status: statusFilter === "all" ? undefined : statusFilter,
        priority: priorityFilter === "all" ? undefined : priorityFilter,
        overdue: overdueOnly || undefined,
      });
      return data.results;
    },
  });

  const handleLiveEvent = useCallback(
    (payload: SupportTicketWsPayload) => {
      if (selectedId == null || payload.ticket_id !== selectedId) return;

      queryClient.setQueryData<SupportTicketDetail>(
        ["admin-support-ticket", selectedId],
        (current) => {
          if (!current) return current;
          if (payload.type === "ticket.status_update") {
            return { ...current, status: payload.status, updated_at: payload.updated_at ?? current.updated_at };
          }
          return appendAdminMessage(current, {
            id: payload.message.id,
            sender: 0,
            sender_name: payload.message.sender_name,
            sender_role: payload.message.sender_role,
            message: payload.message.message,
            created_at: payload.message.created_at ?? new Date().toISOString(),
          });
        },
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-support-tickets"] });
    },
    [queryClient, selectedId],
  );

  useSupportTicketLiveUpdates({
    ticketId: selectedId,
    enabled: selectedId != null,
    pollIntervalMs: 10_000,
    onEvent: handleLiveEvent,
    onPoll: () => {
      if (selectedId != null) {
        void queryClient.invalidateQueries({ queryKey: ["admin-support-ticket", selectedId] });
      }
    },
  });

  const detailQuery = useQuery({
    queryKey: ["admin-support-ticket", selectedId],
    queryFn: async () => {
      const { data } = await adminPlatformApi.supportTicket(selectedId!);
      return data;
    },
    enabled: selectedId != null,
    retry: 1,
  });

  const adminsQuery = useQuery({
    queryKey: ["admin-support-admins"],
    queryFn: async () => {
      const { data } = await adminPlatformApi.supportAdmins();
      return data.results;
    },
    enabled: isSuperAdmin,
  });

  useEffect(() => {
    if (!selectedId && ticketsQuery.data?.length) {
      setSelectedId(ticketsQuery.data[0].id);
    }
  }, [ticketsQuery.data, selectedId]);

  const updateTicket = useMutation({
    mutationFn: (payload: { status?: string; priority?: string; assigned_to?: number | null }) =>
      adminPlatformApi.updateSupportTicket(selectedId!, payload),
    onSuccess: (res) => {
      queryClient.setQueryData(["admin-support-ticket", selectedId], res.data);
      void queryClient.invalidateQueries({ queryKey: ["admin-support-tickets"] });
      toast.success("Ticket updated");
    },
    onError: () => toast.error("Failed to update ticket"),
  });

  const replyMutation = useMutation({
    mutationFn: (message: string) => adminPlatformApi.replySupportTicket(selectedId!, message),
    onSuccess: (res) => {
      setReply("");
      queryClient.setQueryData<SupportTicketDetail>(
        ["admin-support-ticket", selectedId],
        (current) => (current ? appendAdminMessage(current, res.data) : current),
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-support-tickets"] });
      toast.success("Reply sent");
    },
    onError: () => toast.error("Failed to send reply"),
  });

  const ticket: SupportTicketDetail | undefined = detailQuery.data;
  const tickets: SupportTicket[] = useMemo(() => {
    const rows = [...(ticketsQuery.data ?? [])];
    rows.sort((a, b) => {
      if (a.is_overdue !== b.is_overdue) return a.is_overdue ? -1 : 1;
      const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY;
      const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY;
      if (aDue !== bDue) return aDue - bDue;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return rows;
  }, [ticketsQuery.data]);
  const showDetailLoading = selectedId != null && detailQuery.isFetching && !ticket;
  const showDetailError = selectedId != null && detailQuery.isError;

  return (
    <AdminPanelLayout>
      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold">Support Tickets</h1>
            <div className="flex gap-2">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All status</SelectItem>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="w-36">
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All priority</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant={overdueOnly ? "default" : "outline"}
                className={overdueOnly ? "bg-red-600 text-white hover:bg-red-700" : ""}
                onClick={() => setOverdueOnly((value) => !value)}
              >
                Overdue
              </Button>
            </div>
          </div>

          {ticketsQuery.isLoading ? (
            <div className="flex min-h-[30vh] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-gray-500">
                    <th className="px-3 py-2">Ticket</th>
                    <th className="px-3 py-2">User</th>
                    <th className="px-3 py-2">Subject</th>
                    <th className="px-3 py-2">Order</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Priority</th>
                    <th className="px-3 py-2">Created</th>
                    <th className="px-3 py-2">Due</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedId(row.id)}
                      className={cn(
                        "cursor-pointer border-b",
                        row.is_overdue
                          ? "bg-red-50/90 hover:bg-red-50"
                          : "bg-white hover:bg-orange-50/40",
                        selectedId === row.id && (row.is_overdue ? "bg-red-100/90 ring-1 ring-inset ring-red-200" : "bg-orange-50"),
                      )}
                    >
                      <td className="px-3 py-2 font-medium">{row.ticket_number}</td>
                      <td className="px-3 py-2">{row.user_name}</td>
                      <td className="px-3 py-2">{row.subject}</td>
                      <td className="px-3 py-2">
                        {row.order_number ? (
                          <div>
                            <p className="font-medium">#{row.order_number}</p>
                            <p className="text-xs text-gray-500">{row.restaurant_name}</p>
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2">{row.category_label || "—"}</td>
                      <td className="px-3 py-2 capitalize">{row.priority}</td>
                      <td className="px-3 py-2 text-xs text-gray-600" title={format(new Date(row.created_at), "MMM d, yyyy h:mm a")}>
                        {formatDistanceToNow(new Date(row.created_at), { addSuffix: true })}
                      </td>
                      <td className="px-3 py-2">
                        {row.due_at ? (
                          <div className="space-y-1">
                            <p className={cn("text-xs", row.is_overdue ? "font-medium text-red-700" : "text-gray-600")}>
                              {format(new Date(row.due_at), "MMM d, h:mm a")}
                            </p>
                            {row.is_overdue ? (
                              <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                                Overdue
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <StatusPill label={row.status.replace("_", " ")} tone={statusTone(row.status)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {tickets.length === 0 && (
                <p className="py-8 text-center text-gray-500">No tickets found.</p>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          {!selectedId ? (
            <p className="text-sm text-gray-500">Select a ticket to view details.</p>
          ) : showDetailLoading ? (
            <div className="flex min-h-[40vh] items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
            </div>
          ) : showDetailError ? (
            <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm text-gray-500">Could not load this ticket.</p>
              <Button type="button" variant="outline" onClick={() => void detailQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : ticket ? (
            <>
              <h2 className="text-lg font-bold">{ticket.ticket_number}</h2>
              <p className="text-sm text-gray-600">{ticket.subject}</p>
              <p className="mt-1 text-xs text-gray-500">
                {ticket.user_name} • {ticket.user_email}
              </p>
              {ticket.due_at ? (
                <p className={`mt-2 text-xs font-medium ${ticket.is_overdue ? "text-red-600" : "text-gray-600"}`}>
                  Response due {format(new Date(ticket.due_at), "MMM d, yyyy h:mm a")}
                  {ticket.is_overdue ? " (overdue)" : ""}
                </p>
              ) : null}

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <Select
                  value={ticket.priority}
                  onValueChange={(v) => updateTicket.mutate({ priority: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={ticket.status}
                  onValueChange={(v) => updateTicket.mutate({ status: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
                {isSuperAdmin ? (
                  <Select
                    value={ticket.assigned_to ? String(ticket.assigned_to) : "none"}
                    onValueChange={(v) =>
                      updateTicket.mutate({
                        assigned_to: v === "none" ? null : Number(v),
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Assign to" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned</SelectItem>
                      {(adminsQuery.data ?? []).map((admin) => (
                        <SelectItem key={admin.id} value={String(admin.id)}>
                          {admin.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
              </div>

              <div className="mt-4 max-h-72 space-y-2 overflow-y-auto text-sm">
                {(ticket.messages ?? []).map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-xl p-2 ${msg.sender_role === "customer" ? "bg-gray-100" : "bg-orange-50 text-orange-800"}`}
                  >
                    <p className="text-xs font-semibold">{msg.sender_name}</p>
                    <p>{msg.message}</p>
                    <p className="mt-1 text-[10px] text-gray-400">
                      {format(new Date(msg.created_at), "MMM d, h:mm a")}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex gap-2">
                <Input
                  placeholder="Type your reply"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && reply.trim()) replyMutation.mutate(reply.trim());
                  }}
                />
                <Button
                  className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
                  disabled={!reply.trim() || replyMutation.isPending}
                  onClick={() => replyMutation.mutate(reply.trim())}
                >
                  Send
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-gray-500">Select a ticket to view details.</p>
          )}
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminSupport;
