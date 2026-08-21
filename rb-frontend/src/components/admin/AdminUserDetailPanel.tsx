import { format } from "date-fns";
import { useRef } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AtSign,
  Building2,
  CalendarDays,
  Gift,
  Info,
  KeyRound,
  LayoutGrid,
  Loader2,
  Phone,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Truck,
  User,
  X,
} from "lucide-react";

import AdminUserAvatar from "@/components/admin/AdminUserAvatar";
import AdminUserDetailScrollHint from "@/components/admin/AdminUserDetailScrollHint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminUserDetailScrollHint } from "@/hooks/useAdminUserDetailScrollHint";
import {
  USER_ROLE_BADGE_CLASS,
  USER_STATUS_BADGE_CLASS,
  formatAdminUserDisplayName,
  roleBadgeClass,
} from "@/lib/adminUserListDisplay";
import type { AdminUserDetail } from "@/services/adminPlatformService";
import type { LoyaltyAdjustmentLogEntry } from "@/services/loyaltyApi";

/** Matches admin panel interactive hover convention (e.g. AdminOwnerChatbotTickets). */
const PANEL_INTERACTIVE_TRANSITION = "transition-colors duration-150 ease-in-out";

type AdminUserDetailPanelProps = {
  user: AdminUserDetail;
  isSuperAdmin: boolean;
  onClose: () => void;
  onOpenOrder: (orderId: number) => void;
  loyaltyAdjustments: LoyaltyAdjustmentLogEntry[];
  loyaltyHistoryLoading: boolean;
  adjustAmount: string;
  adjustReason: string;
  adjusting: boolean;
  onAdjustAmountChange: (value: string) => void;
  onAdjustReasonChange: (value: string) => void;
  onSubmitLoyaltyAdjustment: () => void;
};

function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
        <Icon className="h-4 w-4" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <div className="mt-0.5 text-sm font-medium text-foreground">{children}</div>
      </div>
    </div>
  );
}

function SectionCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-sm">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-900">
        <Icon className="h-4 w-4 text-orange-500" aria-hidden />
        {title}
      </h3>
      {children}
    </section>
  );
}

export default function AdminUserDetailPanel({
  user,
  isSuperAdmin,
  onClose,
  onOpenOrder,
  loyaltyAdjustments,
  loyaltyHistoryLoading,
  adjustAmount,
  adjustReason,
  adjusting,
  onAdjustAmountChange,
  onAdjustReasonChange,
  onSubmitLoyaltyAdjustment,
}: AdminUserDetailPanelProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { showScrollHint } = useAdminUserDetailScrollHint(scrollContainerRef, user.id);
  const displayName = formatAdminUserDisplayName(user.name, user.email, user.username);
  const roleBadgeTone =
    roleBadgeClass[user.role_raw] ?? roleBadgeClass[user.role] ?? "bg-gray-100 text-gray-700";

  return (
    <div className="flex h-full flex-col bg-[#f8f6f4]">
      <div className="border-b bg-white px-4 py-4 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-3">
              <AdminUserAvatar userId={user.id} name={user.name} className="!h-12 !w-12 text-sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold text-gray-900">{displayName}</p>
                <p className="truncate text-sm text-muted-foreground">{user.email || user.username}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={`${USER_ROLE_BADGE_CLASS} ${roleBadgeTone}`}>
                    {user.role_label || user.role_raw}
                  </span>
                  <span
                    className={`${USER_STATUS_BADGE_CLASS} ${user.status === "active" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}
                  >
                    {user.status}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <Button
            variant="outline"
            size="icon"
            className={`shrink-0 border-orange-200 hover:border-orange-300 hover:bg-orange-50 ${PANEL_INTERACTIVE_TRANSITION}`}
            onClick={onClose}
            aria-label="Close user details"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollContainerRef}
          className="h-full space-y-4 overflow-y-auto px-4 py-5 sm:px-5"
        >
        <SectionCard title="Profile" icon={User}>
          <div className="divide-y divide-gray-100">
            <DetailRow icon={AtSign} label="Username">
              {user.username}
            </DetailRow>
            <DetailRow icon={Phone} label="Phone">
              {user.phone || "—"}
            </DetailRow>
            <DetailRow icon={KeyRound} label="Auth method">
              {user.auth_provider_label || user.auth_provider}
            </DetailRow>
            <DetailRow icon={LayoutGrid} label="Panel">
              {user.panel || "—"}
            </DetailRow>
            <DetailRow icon={Building2} label="Affiliation">
              {user.affiliation || "—"}
            </DetailRow>
            {user.delivery_status ? (
              <DetailRow icon={Truck} label="Delivery status">
                <span className="capitalize">{user.delivery_status.replace(/_/g, " ")}</span>
              </DetailRow>
            ) : null}
            <DetailRow icon={ShoppingBag} label="Total orders">
              {user.total_orders.toLocaleString()}
            </DetailRow>
            <DetailRow icon={CalendarDays} label="Joined">
              {format(new Date(user.joined), "MMM d, yyyy")}
            </DetailRow>
          </div>
        </SectionCard>

        {user.role_raw === "customer" && user.loyalty ? (
          <SectionCard title="Loyalty points" icon={Gift}>
            <div className="divide-y divide-gray-100">
              <DetailRow icon={Gift} label="Balance">
                {user.loyalty.points_balance.toLocaleString()} pts
              </DetailRow>
              <DetailRow icon={ShieldCheck} label="Tier">
                {user.loyalty.tier_label}
              </DetailRow>
              <DetailRow icon={Receipt} label="Lifetime earned">
                {user.loyalty.lifetime_points_earned.toLocaleString()} pts
              </DetailRow>
            </div>

            {isSuperAdmin ? (
              <div className="mt-4 space-y-2 border-t border-gray-100 pt-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Manual adjustment (credits/debits balance only)
                </p>
                <Input
                  type="number"
                  placeholder="Amount (+ credit, − debit)"
                  value={adjustAmount}
                  onChange={(e) => onAdjustAmountChange(e.target.value)}
                />
                <Input
                  placeholder="Reason (required)"
                  value={adjustReason}
                  onChange={(e) => onAdjustReasonChange(e.target.value)}
                />
                <Button
                  size="sm"
                  className={`bg-orange-500 text-white hover:bg-orange-600 ${PANEL_INTERACTIVE_TRANSITION}`}
                  disabled={adjusting}
                  onClick={onSubmitLoyaltyAdjustment}
                >
                  {adjusting ? "Applying…" : "Apply adjustment"}
                </Button>
                <div className="pt-2">
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">Recent adjustments</p>
                  {loyaltyHistoryLoading ? (
                    <div className="flex justify-center py-3">
                      <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
                    </div>
                  ) : loyaltyAdjustments.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No adjustments yet.</p>
                  ) : (
                    <ul className="max-h-40 space-y-2 overflow-y-auto text-xs text-gray-600">
                      {loyaltyAdjustments.map((entry) => (
                        <li key={entry.id} className="rounded-lg border border-gray-100 bg-gray-50 px-2 py-1.5">
                          <span
                            className={
                              entry.points_delta >= 0
                                ? "font-semibold text-green-700"
                                : "font-semibold text-red-700"
                            }
                          >
                            {entry.points_delta >= 0 ? "+" : ""}
                            {entry.points_delta}
                          </span>
                          {" pts · "}
                          {entry.reason || "—"}
                          <span className="mt-0.5 block text-[11px] text-gray-400">
                            {entry.admin_name} · {format(new Date(entry.created_at), "MMM d, yyyy h:mm a")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : null}
          </SectionCard>
        ) : null}

        <SectionCard title="Recent orders" icon={Receipt}>
          {user.recent_orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No orders yet.</p>
          ) : (
            <ul className="space-y-2">
              {user.recent_orders.map((order) => (
                <li key={order.id}>
                  <button
                    type="button"
                    className={`w-full rounded-lg border border-gray-100 bg-gray-50/80 px-3 py-2.5 text-left text-sm hover:border-orange-200 hover:bg-orange-50 ${PANEL_INTERACTIVE_TRANSITION}`}
                    onClick={() => onOpenOrder(order.id)}
                  >
                    <span className="font-semibold text-orange-700">#{order.order_number}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {order.restaurant_name} · ₹{order.total_amount} · {order.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <div
          role="note"
          className="flex items-start gap-3 rounded-xl border border-sky-200/80 bg-sky-50/80 px-4 py-3 text-sm text-sky-950"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden />
          <p>
            <span className="font-semibold">Live platform data.</span> This panel reads directly from the
            production user record — not mock or cached preview data.
          </p>
        </div>
        </div>
        <AdminUserDetailScrollHint visible={showScrollHint} />
      </div>
    </div>
  );
}
