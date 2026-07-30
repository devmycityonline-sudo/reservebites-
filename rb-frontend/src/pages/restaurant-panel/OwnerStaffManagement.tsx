import { useMemo, useState } from "react";

import { Link } from "react-router-dom";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Check, Copy, Link2, Loader2, Pencil, Plus, Search } from "lucide-react";

import { toast } from "sonner";



import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";

import StatusPill from "@/components/panel/StatusPill";

import { useRegisterPanelPageSearch } from "@/context/PanelPageSearchContext";

import { Button } from "@/components/ui/button";

import { confirmAction } from "@/components/ui/ConfirmDialog";

import {

  Dialog,

  DialogContent,

  DialogFooter,

  DialogHeader,

  DialogTitle,

} from "@/components/ui/dialog";

import { Input } from "@/components/ui/input";

import { Label } from "@/components/ui/label";

import {
  STAFF_PASSWORD_RULES,
  getStaffPasswordRuleErrors,
  isStaffPasswordStrong,
} from "@/pages/restaurant-panel/staffFormShared";

import {

  Select,

  SelectContent,

  SelectItem,

  SelectTrigger,

  SelectValue,

} from "@/components/ui/select";

import { useBranchContext } from "@/hooks/useBranchContext";

import { getBranches, getMyRestaurant } from "@/services/restaurantService";

import staffApi, { type StaffMember } from "@/services/staffApi";



import { PERMISSION_LABELS } from "./staffFormShared";

const permissionLabels: Record<string, string> = PERMISSION_LABELS;



const OwnerStaffManagement = () => {

  const { restaurantId, branchId } = useBranchContext();

  const queryClient = useQueryClient();

  const [query, setQuery] = useState("");

  useRegisterPanelPageSearch({
    placeholder: "Search staff…",
    value: query,
    onChange: setQuery,
  });

  const [resetTarget, setResetTarget] = useState<StaffMember | null>(null);

  const [newPassword, setNewPassword] = useState("");

  const [shareOpen, setShareOpen] = useState(false);

  const [shareBranchId, setShareBranchId] = useState<number | null>(null);

  const [copied, setCopied] = useState(false);



  const { data: restaurant } = useQuery({

    queryKey: ["owner-restaurant", restaurantId],

    queryFn: () => getMyRestaurant(restaurantId!),

    enabled: Boolean(restaurantId),

  });



  const { data: branches = [] } = useQuery({

    queryKey: ["owner-branches", restaurantId],

    queryFn: () => getBranches(restaurantId!),

    enabled: Boolean(restaurantId),

  });



  const activeBranches = useMemo(

    () => branches.filter((branch) => branch.is_active),

    [branches],

  );



  const selectedShareBranch = useMemo(() => {

    const id = shareBranchId ?? branchId ?? activeBranches[0]?.id ?? null;

    return activeBranches.find((branch) => branch.id === id) ?? null;

  }, [activeBranches, branchId, shareBranchId]);



  const staffLoginUrl = useMemo(() => {

    if (!restaurant?.slug || !selectedShareBranch?.branch_code) {

      return "";

    }

    return `${window.location.origin}/restaurant-staff/${restaurant.slug}/${selectedShareBranch.branch_code}/login`;

  }, [restaurant?.slug, selectedShareBranch?.branch_code]);



  const whatsappShareUrl = useMemo(() => {

    if (!staffLoginUrl) return "";

    const text = `Here is your ReserveBites staff login link: ${staffLoginUrl}`;

    return `https://wa.me/?text=${encodeURIComponent(text)}`;

  }, [staffLoginUrl]);



  const { data: staffList = [], isLoading } = useQuery({

    queryKey: ["owner-staff", restaurantId],

    queryFn: () => staffApi.list(restaurantId!),

    enabled: Boolean(restaurantId),

  });



  const deactivateMutation = useMutation({

    mutationFn: (staffId: number) => staffApi.deactivate(restaurantId!, staffId),

    onSuccess: () => {

      toast.success("Staff member deactivated");

      void queryClient.invalidateQueries({ queryKey: ["owner-staff"] });

    },

    onError: (err: Error) => toast.error(err.message),

  });



  const activateMutation = useMutation({

    mutationFn: (staffId: number) => staffApi.update(restaurantId!, staffId, { is_active: true }),

    onSuccess: () => {

      toast.success("Staff member activated");

      void queryClient.invalidateQueries({ queryKey: ["owner-staff"] });

    },

    onError: (err: Error) => toast.error(err.message),

  });



  const resetMutation = useMutation({

    mutationFn: ({ staffId, password }: { staffId: number; password: string }) =>

      staffApi.resetPassword(restaurantId!, staffId, password),

    onSuccess: () => {

      toast.success("Password updated");

      setResetTarget(null);

      setNewPassword("");

    },

    onError: (err: Error) => toast.error(err.message),

  });



  const filtered = useMemo(() => {

    const term = query.trim().toLowerCase();

    if (!term) return staffList;

    return staffList.filter((member) =>

      [member.name, member.username, member.email, member.branch_name ?? ""].some((field) =>

        field.toLowerCase().includes(term),

      ),

    );

  }, [staffList, query]);



  const handleCopyLink = async () => {

    if (!staffLoginUrl) return;

    try {

      await navigator.clipboard.writeText(staffLoginUrl);

      setCopied(true);

      toast.success("Login link copied");

      window.setTimeout(() => setCopied(false), 2000);

    } catch {

      toast.error("Could not copy link");

    }

  };



  if (!restaurantId) {

    return (

      <OwnerPanelLayout>

        <p className="text-sm text-muted-foreground">Select a restaurant to manage staff.</p>

      </OwnerPanelLayout>

    );

  }



  return (

    <OwnerPanelLayout>

      <div className="space-y-6">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>

            <h1 className="text-2xl font-bold text-slate-800">Staff Management</h1>

            <p className="mt-1 text-sm text-slate-500">Create accounts and control module access for your team.</p>

          </div>

          <div className="flex flex-wrap gap-2">

            <Button

              variant="outline"

              className="rounded-xl"

              onClick={() => {

                setShareBranchId(branchId ?? activeBranches[0]?.id ?? null);

                setShareOpen(true);

              }}

              disabled={!restaurant?.slug || activeBranches.length === 0}

            >

              <Link2 className="mr-1 h-4 w-4" /> Share Login Link

            </Button>

            <Button asChild className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">

              <Link to="/restaurant-panel/staff/add">

                <Plus className="mr-1 h-4 w-4" /> Add Staff

              </Link>

            </Button>

          </div>

        </div>



        <div className="relative max-w-md">

          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

          <Input

            value={query}

            onChange={(e) => setQuery(e.target.value)}

            placeholder="Search staff..."

            className="pl-10"

          />

        </div>



        {isLoading ? (

          <div className="flex justify-center py-16">

            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />

          </div>

        ) : filtered.length === 0 ? (

          <p className="text-sm text-muted-foreground">No staff members yet.</p>

        ) : (

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">

            {filtered.map((member) => (

              <div key={member.id} className="rounded-2xl border bg-white p-4 shadow-sm">

                <div className="flex items-start justify-between gap-2">

                  <div>

                    <p className="font-semibold">{member.name}</p>

                    <p className="text-xs text-slate-500">@{member.username}</p>

                    <p className="text-xs text-slate-500">{member.branch_name ?? "No branch assigned"}</p>

                  </div>

                  <StatusPill label={member.is_active ? "active" : "inactive"} tone={member.is_active ? "green" : "slate"} />

                </div>

                <div className="mt-3 flex flex-wrap gap-1">

                  {Object.entries(member.permissions)

                    .filter(([, enabled]) => enabled)

                    .map(([key]) => (

                      <span key={key} className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-medium text-orange-700">

                        {permissionLabels[key] ?? key}

                      </span>

                    ))}

                </div>

                <div className="mt-3 flex flex-wrap gap-2">

                  <Button size="sm" variant="outline" asChild>

                    <Link to={`/restaurant-panel/staff/${member.id}/edit`}>

                      <Pencil className="mr-1 h-3.5 w-3.5" /> Edit

                    </Link>

                  </Button>

                  <Button size="sm" variant="outline" onClick={() => setResetTarget(member)}>

                    Reset password

                  </Button>

                  {member.is_active ? (

                    <Button

                      size="sm"

                      variant="outline"

                      className="text-red-600"

                      onClick={() => {
                        void (async () => {
                          const ok = await confirmAction({
                            title: `Deactivate ${member.name}?`,
                            description: 'They will no longer be able to sign in.',
                            confirmLabel: 'Deactivate',
                          });
                          if (ok) void deactivateMutation.mutateAsync(member.id);
                        })();
                      }}

                    >

                      Deactivate

                    </Button>

                  ) : (

                    <Button

                      size="sm"

                      variant="outline"

                      className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"

                      disabled={activateMutation.isPending}

                      onClick={() => {
                        void (async () => {
                          const ok = await confirmAction({
                            title: `Reactivate ${member.name}?`,
                            description: 'They will be able to sign in again.',
                            confirmLabel: 'Reactivate',
                            destructive: false,
                          });
                          if (ok) void activateMutation.mutateAsync(member.id);
                        })();
                      }}

                    >

                      Activate

                    </Button>

                  )}

                </div>

              </div>

            ))}

          </div>

        )}

      </div>



      <Dialog open={shareOpen} onOpenChange={setShareOpen}>

        <DialogContent className="max-w-lg">

          <DialogHeader>

            <DialogTitle>Staff Login Link</DialogTitle>

          </DialogHeader>

          <div className="space-y-4">

            {activeBranches.length > 1 ? (

              <div className="space-y-2">

                <Label htmlFor="share-branch">Branch</Label>

                <Select

                  value={String(selectedShareBranch?.id ?? "")}

                  onValueChange={(value) => setShareBranchId(Number(value))}

                >

                  <SelectTrigger id="share-branch">

                    <SelectValue placeholder="Select branch" />

                  </SelectTrigger>

                  <SelectContent>

                    {activeBranches.map((branch) => (

                      <SelectItem key={branch.id} value={String(branch.id)}>

                        {branch.name}

                      </SelectItem>

                    ))}

                  </SelectContent>

                </Select>

              </div>

            ) : null}

            <div className="space-y-2">

              <Label htmlFor="staff-login-url">Login URL</Label>

              <Input id="staff-login-url" readOnly value={staffLoginUrl} />

            </div>

            <p className="text-sm text-muted-foreground">

              Share this link with your staff members. They will use their username and password to sign in.

            </p>

          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row">

            <Button type="button" variant="outline" onClick={() => void handleCopyLink()} disabled={!staffLoginUrl}>

              {copied ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />}

              {copied ? "Copied!" : "Copy Link"}

            </Button>

            {whatsappShareUrl ? (

              <Button asChild className="bg-emerald-600 hover:bg-emerald-700">

                <a href={whatsappShareUrl} target="_blank" rel="noopener noreferrer">

                  Share via WhatsApp

                </a>

              </Button>

            ) : null}

          </DialogFooter>

        </DialogContent>

      </Dialog>



      <Dialog open={Boolean(resetTarget)} onOpenChange={(open) => !open && setResetTarget(null)}>

        <DialogContent>

          <DialogHeader>

            <DialogTitle>Reset password for {resetTarget?.name}</DialogTitle>

          </DialogHeader>

          <Input

            type="password"

            placeholder="8+ chars, upper, lower, number, special"

            value={newPassword}

            onChange={(e) => setNewPassword(e.target.value)}

          />

          {newPassword.length > 0 ? (
            <ul className="mt-2 space-y-1" aria-live="polite">
              {STAFF_PASSWORD_RULES.map((rule) => {
                const ok = rule.test(newPassword);
                return (
                  <li
                    key={rule.id}
                    className={ok ? "text-xs text-emerald-600" : "text-xs text-red-600"}
                  >
                    {ok ? "✓" : "✗"} {rule.label}
                  </li>
                );
              })}
            </ul>
          ) : null}

          <DialogFooter>

            <Button

              disabled={!isStaffPasswordStrong(newPassword) || resetMutation.isPending}

              onClick={() => {

                if (resetTarget) {
                  const errors = getStaffPasswordRuleErrors(newPassword);
                  if (errors.length) {
                    toast.error(errors[0]);
                    return;
                  }

                  void resetMutation.mutateAsync({ staffId: resetTarget.id, password: newPassword });

                }

              }}

            >

              Update password

            </Button>

          </DialogFooter>

        </DialogContent>

      </Dialog>

    </OwnerPanelLayout>

  );

};



export default OwnerStaffManagement;

