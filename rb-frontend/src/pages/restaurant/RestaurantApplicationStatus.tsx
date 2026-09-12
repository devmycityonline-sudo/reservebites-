import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { format } from 'date-fns';
import { CheckCircle2, Clock, Loader2, XCircle, Plus, ArrowRight, Trash2, LayoutDashboard, FileText, Sparkles, Eye } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getOwnerApplications, deleteDraft, type OwnerDraft } from '@/services/ownerRegisterService';
import { openOwnerDashboard } from '@/context/OwnerPanelContext';

type ApplicationLocationState = {
  justSubmitted?: boolean;
  restaurantName?: string;
  fullName?: string;
  email?: string;
  wantsPremiumListing?: boolean;
};

const RestaurantApplicationStatus = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const submitToastShown = useRef(false);
  const [submitPremiumNotice, setSubmitPremiumNotice] = useState<'reserved' | 'skipped' | null>(null);
  const { user, isAuthenticated, logout } = useAuth();
  const isOwnerSession = isAuthenticated && user?.role === 'restaurant_owner';

  const [applications, setApplications] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<OwnerDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [discardTarget, setDiscardTarget] = useState<OwnerDraft | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [openingDashboardId, setOpeningDashboardId] = useState<number | null>(null);

  const loadApplications = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await getOwnerApplications();
      setApplications(data.applications || []);
      setDrafts(data.drafts || []);
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 401) {
        setError('Your session expired. Please log in again to view applications.');
      } else {
        setError('Could not load applications and drafts.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const state = location.state as ApplicationLocationState | null;
    if (submitToastShown.current || !state?.justSubmitted) return;
    submitToastShown.current = true;
    const name = state.restaurantName || 'your restaurant';
    toast.success(`Application submitted for ${name}! We'll review it within 24–48 hours.`);
    setSubmitPremiumNotice(state.wantsPremiumListing ? 'reserved' : 'skipped');
    navigate('.', { replace: true, state: null });
  }, [location.state, navigate]);

  useEffect(() => {
    if (isOwnerSession) {
      void loadApplications();
    }
  }, [isOwnerSession]);

  const handleDiscardDraft = async () => {
    if (!discardTarget) return;
    setDiscarding(true);
    setError('');
    try {
      await deleteDraft(discardTarget.id);
      setDiscardTarget(null);
      void loadApplications();
    } catch {
      setError('Could not discard draft.');
    } finally {
      setDiscarding(false);
    }
  };

  const handleOpenDashboard = async (restaurantId: number) => {
    setOpeningDashboardId(restaurantId);
    setError('');
    try {
      const path = await openOwnerDashboard(restaurantId);
      window.location.href = path;
    } catch {
      setError('Could not open dashboard for this restaurant.');
    } finally {
      setOpeningDashboardId(null);
    }
  };

  const handleLogout = async () => {
    await logout('/restaurant');
  };

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f6f4] px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg border border-orange-100">
          <div className="mb-6 flex justify-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white font-bold text-lg">
              RB
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-800">Partner Applications</h1>
          <p className="mt-3 text-sm text-slate-500">
            Please log in with your partner account to view your active applications and drafts.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Link
              to="/restaurant/login"
              className="inline-flex w-full items-center justify-center rounded-xl bg-primary py-3 text-sm font-semibold text-white shadow-md hover:bg-primary/95"
            >
              Partner login
            </Link>
            <Link
              to="/restaurant"
              className="text-sm text-slate-500 hover:text-slate-800"
            >
              ← Back to partner home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const hasContent = applications.length > 0 || drafts.length > 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50/30 via-[#f8f6f4] to-white px-4 py-8 md:px-8">
      <div className="mx-auto max-w-5xl">
        {/* Navigation / Header bar */}
        <div className="flex items-center justify-between mb-8 pb-4 border-b border-orange-100">
          <div className="flex items-center gap-2">
            <Link to="/restaurant" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-primary transition-colors">
              <Sparkles className="h-4 w-4 text-primary" />
              <span>Partner Home</span>
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-sm font-semibold text-slate-700">Applications Dashboard</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-slate-500">
              Logged in as <strong className="text-slate-700">{user?.email}</strong>
            </span>
            <button
              onClick={handleLogout}
              className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline"
            >
              Logout
            </button>
          </div>
        </div>

        {/* Dashboard Title & Register Button */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="font-heading text-3xl font-extrabold text-slate-900">Your Applications</h1>
            <p className="mt-1 text-sm text-slate-500">Manage drafts and monitor verification status of your outlets.</p>
          </div>
          <Link
            to="/restaurant/register"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-lg shadow-primary/20 hover:bg-primary/95 hover:shadow-primary/30 transition-all active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Register New Restaurant
          </Link>
        </div>

        {submitPremiumNotice === 'reserved' ? (
          <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-sm">
            <p className="font-semibold">Premium Listing reserved</p>
            <p className="mt-1 text-emerald-700/90">
              Your Featured placement will start automatically once your restaurant is approved and goes live.
            </p>
          </div>
        ) : submitPremiumNotice === 'skipped' ? (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm">
            <p className="font-semibold">Want more visibility from day one?</p>
            <p className="mt-1 text-amber-800/90">
              You can enable Premium Listing later from Plans &amp; Billing in your restaurant panel after approval.
            </p>
          </div>
        ) : null}

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 shadow-sm">
            <p>{error}</p>
            {error.toLowerCase().includes('session expired') ? (
              <Link
                to="/restaurant/login"
                className="mt-2 inline-flex font-semibold text-red-700 underline hover:text-red-800"
              >
                Partner login
              </Link>
            ) : null}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="mt-3 text-sm text-slate-500">Loading your applications...</p>
          </div>
        ) : !hasContent ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/50 p-12 text-center shadow-sm">
            <FileText className="mx-auto h-12 w-12 text-slate-300" />
            <h3 className="mt-4 text-base font-bold text-slate-800">No applications on file</h3>
            <p className="mt-2 text-sm text-slate-500 max-w-sm mx-auto">
              You haven&apos;t started any restaurant registration applications yet. Start registration to begin listing your restaurant.
            </p>
            <Link
              to="/restaurant/register"
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white shadow-md hover:bg-primary/95 transition-all"
            >
              Get Started
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Drafts Section */}
            {drafts.length > 0 && (
              <div>
                <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-slate-400" />
                  Drafts
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  {drafts.map((draft) => (
                    <div
                      key={draft.id}
                      className="flex flex-col justify-between rounded-xl border-l-4 border-l-slate-400 border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition-shadow"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                            Draft
                          </span>
                          <span className="text-xs text-slate-400">
                            Saved {format(new Date(draft.updated_at), 'PPp')}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-slate-800 truncate">
                          {draft.restaurant_name || 'Untitled Restaurant'}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Step {draft.current_step ?? 1} of 3 — complete document uploads and details to submit.
                        </p>
                      </div>

                      <div className="mt-6 flex items-center justify-between gap-3 pt-3 border-t border-slate-50">
                        <Link
                          to={`/restaurant/register?draft_id=${draft.id}`}
                          className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:text-primary/90 transition-colors"
                        >
                          Continue registration
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDiscardTarget(draft)}
                          className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-red-500 transition-colors"
                          title="Discard Draft"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Applications (Pending, Approved, Rejected) Section */}
            {applications.length > 0 && (
              <div className="space-y-8">
                {/* Pending review */}
                {applications.some((a) => a.approval_status === 'pending') && (
                  <div>
                    <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                      Pending Review
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {applications
                        .filter((a) => a.approval_status === 'pending')
                        .map((app) => (
                          <div
                            key={app.id}
                            className="rounded-xl border-l-4 border-l-amber-500 border border-slate-200 bg-white p-5 shadow-sm"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700 border border-amber-200">
                                  <Clock className="h-3 w-3" /> Under review
                                </span>
                                <h3 className="mt-2 text-lg font-bold text-slate-800 truncate">{app.name}</h3>
                                {app.submitted_at && (
                                  <p className="mt-1 text-xs text-slate-400">
                                    Submitted {format(new Date(app.submitted_at), 'PPp')}
                                  </p>
                                )}
                                <p className="mt-3 text-sm text-slate-600 bg-amber-50/50 rounded-lg p-3 border border-amber-100/50">
                                  Under review — we&apos;ll notify you by email.
                                </p>
                              </div>
                              <div className="mt-4 pt-3 border-t border-slate-50">
                                <Link
                                  to={`/restaurant/application/view?app_id=${app.id}`}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-700 hover:bg-amber-100 transition-colors"
                                >
                                  <Eye className="h-4 w-4" />
                                  View Application
                                </Link>
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Approved */}
                {applications.some((a) => a.approval_status === 'approved') && (
                  <div>
                    <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-green-600" />
                      Approved Outlets
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {applications
                        .filter((a) => a.approval_status === 'approved')
                        .map((app) => (
                          <div
                            key={app.id}
                            className="flex flex-col justify-between rounded-xl border-l-4 border-l-green-600 border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition-shadow"
                          >
                            <div>
                              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-green-700 border border-green-200">
                                <CheckCircle2 className="h-3 w-3" /> Live & Approved
                              </span>
                              <h3 className="mt-2 text-lg font-bold text-slate-800 truncate">{app.name}</h3>
                              {app.approved_at && (
                                <p className="mt-1 text-xs text-slate-400">
                                  Approved {format(new Date(app.approved_at), 'PPp')}
                                </p>
                              )}
                            </div>

                            <div className="mt-6 pt-3 border-t border-slate-50 flex items-center">
                              <button
                                type="button"
                                disabled={openingDashboardId === app.id}
                                onClick={() => void handleOpenDashboard(app.id)}
                                className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2 text-sm font-bold text-white shadow-md hover:bg-green-700 transition-colors disabled:opacity-60"
                              >
                                {openingDashboardId === app.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <LayoutDashboard className="h-4 w-4" />
                                )}
                                Open Dashboard
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Rejected */}
                {applications.some((a) => a.approval_status === 'rejected') && (
                  <div>
                    <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-red-500" />
                      Requires Changes
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {applications
                        .filter((a) => a.approval_status === 'rejected')
                        .map((app) => (
                          <div
                            key={app.id}
                            className="flex flex-col justify-between rounded-xl border-l-4 border-l-red-500 border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition-shadow"
                          >
                            <div>
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-red-700 border border-red-200">
                                <XCircle className="h-3 w-3" /> Rejected
                              </span>
                              <h3 className="mt-2 text-lg font-bold text-slate-800 truncate">{app.name}</h3>
                              <div className="mt-3 text-sm text-red-900 bg-red-50/50 rounded-lg p-3 border border-red-100/50">
                                <p className="font-semibold text-xs text-red-800 uppercase tracking-wide">Rejection Reason</p>
                                <p className="mt-1">{app.rejection_reason || 'No specific reason provided. Please contact support.'}</p>
                              </div>
                            </div>

                            <div className="mt-6 pt-3 border-t border-slate-50 flex items-center">
                              <Link
                                to={`/restaurant/register?resubmit=${app.id}`}
                                className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white shadow-md hover:bg-red-700 transition-colors"
                              >
                                Edit & Resubmit
                              </Link>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog open={Boolean(discardTarget)} onOpenChange={(open) => !open && !discarding && setDiscardTarget(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Discard draft?</DialogTitle>
            <DialogDescription>
              This will permanently delete your saved progress for{' '}
              <strong>{discardTarget?.restaurant_name || 'Untitled Restaurant'}</strong>. This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={discarding} onClick={() => setDiscardTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={discarding}
              onClick={() => void handleDiscardDraft()}
            >
              {discarding ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Discarding…
                </>
              ) : (
                'Discard draft'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default RestaurantApplicationStatus;
