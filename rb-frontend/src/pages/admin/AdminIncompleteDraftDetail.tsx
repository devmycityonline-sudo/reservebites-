import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  Loader2,
  Mail,
  Phone,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
import { Button } from '@/components/ui/button';
import { PARTNER_STEPS } from '@/constants/restaurantPartnerImages';
import {
  getAdminIncompleteDraftDetail,
  type AdminIncompleteDraft,
} from '@/services/ownerRegisterService';
import {
  buildDraftDataEntries,
  formatAdminDate,
  getStepLabel,
  getStepSubtitle,
  isStaleDraft,
} from '@/utils/adminIncompleteDraftUtils';

const AdminIncompleteDraftDetail = () => {
  const { draftId } = useParams();
  const [draft, setDraft] = useState<AdminIncompleteDraft | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = Number(draftId);
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getAdminIncompleteDraftDetail(id)
      .then(({ data }) => setDraft(data))
      .catch(() => toast.error('Failed to load draft details.'))
      .finally(() => setLoading(false));
  }, [draftId]);

  const formEntries = useMemo(
    () => buildDraftDataEntries(draft?.data).filter((e) => e.group === 'form'),
    [draft?.data],
  );

  const metaEntries = useMemo(
    () => buildDraftDataEntries(draft?.data).filter((e) => e.group === 'meta' || e.group === 'other'),
    [draft?.data],
  );

  if (loading) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      </AdminPanelLayout>
    );
  }

  if (!draft) {
    return (
      <AdminPanelLayout>
        <div className="rounded-2xl border border-dashed border-orange-200 bg-white p-12 text-center">
          <Building2 className="mx-auto mb-3 h-10 w-10 text-orange-400" />
          <p className="text-lg font-semibold text-gray-800">Draft not found</p>
          <p className="mt-1 text-sm text-gray-500">This registration may have been completed or removed.</p>
          <Link to="/admin/restaurants/incomplete" className="mt-5 inline-block">
            <Button variant="outline" className="rounded-xl border-orange-200">
              Back to incomplete list
            </Button>
          </Link>
        </div>
      </AdminPanelLayout>
    );
  }

  const stale = isStaleDraft(draft.last_updated);
  const isUntitled = draft.restaurant_name === 'Untitled';

  return (
    <AdminPanelLayout>
      <motion.div
        className="space-y-6"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/admin/restaurants/incomplete">
            <Button variant="ghost" size="icon" className="rounded-xl hover:bg-orange-50">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">
              Incomplete registration
            </p>
            <h1 className={`truncate text-2xl font-bold ${isUntitled ? 'italic text-gray-500' : 'text-gray-900'}`}>
              {draft.restaurant_name}
            </h1>
          </div>
          {stale ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
              Inactive 24h+
            </span>
          ) : (
            <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
              Recently active
            </span>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-500 via-orange-500 to-orange-600 p-6 text-white shadow-lg shadow-orange-500/20">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-orange-100">Registration progress</p>
              <p className="mt-1 text-3xl font-bold">{draft.progress_percent}%</p>
              <p className="mt-1 text-sm text-orange-100">
                Step {draft.current_step} of {draft.total_steps} · {getStepLabel(draft.current_step)}
              </p>
            </div>
            <div className="relative h-24 w-24 shrink-0">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="8" />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="white"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${draft.progress_percent * 2.64} 264`}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-lg font-bold">
                {draft.current_step}/{draft.total_steps}
              </span>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {PARTNER_STEPS.map((step) => {
            const done = draft.current_step > step.id;
            const current = draft.current_step === step.id;
            return (
              <div
                key={step.id}
                className={`rounded-xl border p-4 transition-colors ${
                  current
                    ? 'border-orange-300 bg-orange-50 shadow-sm'
                    : done
                      ? 'border-green-200 bg-green-50/60'
                      : 'border-gray-100 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className="text-2xl">{step.icon}</span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Step {step.id}</p>
                    <p className="font-semibold text-gray-900">{step.title}</p>
                    <p className="mt-0.5 text-xs text-gray-500">{step.subtitle}</p>
                    {current ? (
                      <span className="mt-2 inline-block rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                        In progress
                      </span>
                    ) : done ? (
                      <span className="mt-2 inline-block rounded-full bg-green-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                        Done
                      </span>
                    ) : (
                      <span className="mt-2 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
                        Pending
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-gray-500">
              <User className="h-4 w-4" /> Owner details
            </h2>
            <dl className="space-y-3 text-sm">
              <div className="flex gap-3">
                <dt className="w-20 shrink-0 text-gray-400">Name</dt>
                <dd className="font-medium text-gray-900">{draft.owner_name}</dd>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-orange-400" />
                <dd className="break-all text-gray-800">{draft.owner_email}</dd>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 shrink-0 text-orange-400" />
                <dd className="text-gray-800">{draft.owner_phone || '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-gray-500">
              <Clock className="h-4 w-4" /> Timeline
            </h2>
            <dl className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
                <div>
                  <dt className="text-gray-400">Started</dt>
                  <dd className="font-medium text-gray-900">{formatAdminDate(draft.started_at)}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
                <div>
                  <dt className="text-gray-400">Last active</dt>
                  <dd className={`font-medium ${stale ? 'text-amber-700' : 'text-gray-900'}`}>
                    {formatAdminDate(draft.last_updated)}
                  </dd>
                </div>
              </div>
              <div className="rounded-lg bg-orange-50 px-3 py-2 text-xs text-orange-800">
                Currently on: <strong>{getStepLabel(draft.current_step)}</strong>
                {getStepSubtitle(draft.current_step) ? ` — ${getStepSubtitle(draft.current_step)}` : ''}
              </div>
            </dl>
          </div>
        </div>

        {formEntries.length > 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-gray-500">Saved form fields</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {formEntries.map((entry) => (
                <div
                  key={entry.label}
                  className="rounded-xl border border-gray-100 bg-gray-50/50 px-4 py-3"
                >
                  <p className="text-xs font-medium text-gray-400">{entry.label}</p>
                  <p className="mt-1 break-words text-sm font-medium text-gray-900">{entry.value}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {metaEntries.length > 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-gray-500">Draft metadata</h2>
            <div className="divide-y divide-gray-100">
              {metaEntries.map((entry) => (
                <div key={entry.label} className="flex gap-4 py-3 text-sm first:pt-0 last:pb-0">
                  <span className="w-36 shrink-0 text-gray-400">{entry.label}</span>
                  <span className="flex-1 break-words font-medium text-gray-800">{entry.value}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {formEntries.length === 0 && metaEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/50 p-8 text-center text-sm text-gray-500">
            No additional draft data saved yet — owner may have only started Step 1.
          </div>
        ) : null}

        <div className="flex justify-between pt-2">
          <Link to="/admin/restaurants/incomplete">
            <Button variant="outline" className="rounded-xl border-orange-200">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to list
            </Button>
          </Link>
          <Link to="/admin/restaurants/incomplete">
            <Button className="rounded-xl bg-orange-500 hover:bg-orange-600">
              View all incomplete
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </motion.div>
    </AdminPanelLayout>
  );
};

export default AdminIncompleteDraftDetail;
