import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { resolveMediaUrl } from '@/lib/mediaUrl';
import { adminDeliveryAgentApi } from '@/services/deliveryAgentPortalApi';
import type { DeliveryAgentAdminDetail } from '@/types/deliveryAgentPortal';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const DetailRow = ({ label, value }: { label: string; value?: string | null }) => (
  <div className="border-b border-gray-100 py-3 last:border-0">
    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
    <p className="mt-1 text-sm font-medium text-gray-900">{value || '—'}</p>
  </div>
);

const DocLink = ({ label, url }: { label: string; url?: string | null }) => {
  const href = url ? resolveMediaUrl(url) : '';
  return (
    <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
      <span className="text-sm font-medium text-gray-800">{label}</span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#E23744] hover:underline"
        >
          View <ExternalLink className="h-3.5 w-3.5" />
        </a>
      ) : (
        <span className="text-xs text-gray-400">Not uploaded</span>
      )}
    </div>
  );
};

const AdminDeliveryAgentDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [agent, setAgent] = useState<DeliveryAgentAdminDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback((silent = false) => {
    if (!id) return;
    if (!silent) setLoading(true);
    else setRefreshing(true);

    adminDeliveryAgentApi.detail(Number(id))
      .then((res) => setAgent(res.data))
      .catch(() => {
        if (!silent) toast.error('Failed to load agent');
      })
      .finally(() => {
        if (!silent) setLoading(false);
        else setRefreshing(false);
      });
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!id) return;
    const interval = window.setInterval(() => load(true), 15000);
    const onFocus = () => load(true);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [id, load]);

  const wasResubmitted = agent?.updated_at
    && agent.created_at
    && new Date(agent.updated_at).getTime() > new Date(agent.created_at).getTime() + 60000;

  const handleApprove = async () => {
    if (!agent) return;
    await adminDeliveryAgentApi.approve(agent.id);
    toast.success('Agent approved');
    load(true);
  };

  const handleReject = async () => {
    if (!agent || !rejectReason.trim()) {
      toast.error('Enter a rejection reason.');
      return;
    }
    try {
      await adminDeliveryAgentApi.reject(agent.id, rejectReason.trim());
      setRejectOpen(false);
      setRejectReason('');
      toast.success('Agent rejected');
      load(true);
    } catch {
      toast.error('Failed to reject agent');
    }
  };

  if (loading) {
    return (
      <AdminPanelLayout>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        </div>
      </AdminPanelLayout>
    );
  }

  if (!agent) {
    return (
      <AdminPanelLayout>
        <p className="text-center text-gray-500">Agent not found.</p>
        <Link to="/admin/agents" className="mt-4 block text-center text-[#E23744]">Back to list</Link>
      </AdminPanelLayout>
    );
  }

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/admin/agents')}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">{agent.name}</h1>
              <p className="text-sm text-gray-500">{agent.email}</p>
            </div>
            <StatusPill
              label={agent.status}
              tone={agent.status === 'approved' ? 'green' : agent.status === 'pending' ? 'amber' : 'red'}
            />
          </div>
          {agent.status === 'pending' ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="rounded-xl"
                disabled={refreshing}
                onClick={() => load(true)}
              >
                <RefreshCw className={refreshing ? 'mr-2 h-4 w-4 animate-spin' : 'mr-2 h-4 w-4'} />
                Refresh
              </Button>
              <Button className="rounded-xl bg-green-600 hover:bg-green-700" onClick={handleApprove}>Approve</Button>
              <Button variant="outline" className="rounded-xl" onClick={() => { setRejectOpen(true); setRejectReason(''); }}>Reject</Button>
            </div>
          ) : (
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={refreshing}
              onClick={() => load(true)}
            >
              <RefreshCw className={refreshing ? 'mr-2 h-4 w-4 animate-spin' : 'mr-2 h-4 w-4'} />
              Refresh
            </Button>
          )}
        </div>

        {agent.status === 'pending' && wasResubmitted ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
            <h2 className="text-lg font-bold text-amber-900">Application updated</h2>
            <p className="mt-2 text-sm text-amber-800">
              This partner edited and resubmitted their application
              {agent.updated_at ? ` on ${new Date(agent.updated_at).toLocaleString()}` : ''}.
              Review the updated details below.
            </p>
          </section>
        ) : null}

        {agent.status === 'rejected' && agent.rejection_reason ? (
          <section className="rounded-2xl border border-red-100 bg-red-50 p-5 shadow-sm">
            <h2 className="text-lg font-bold text-red-900">Rejection reason</h2>
            <p className="mt-2 text-sm text-red-800">{agent.rejection_reason}</p>
          </section>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-2 text-lg font-bold">Personal details</h2>
            <DetailRow label="Full name" value={agent.name} />
            <DetailRow label="Email" value={`${agent.email}${agent.email_verified ? ' (verified)' : ''}`} />
            <DetailRow label="Phone" value={agent.phone} />
            <DetailRow label="Alternate phone" value={agent.alternate_phone} />
            <DetailRow label="Date of birth" value={agent.date_of_birth} />
            <DetailRow label="Gender" value={agent.gender} />
            <DetailRow label="Emergency contact" value={`${agent.emergency_contact_name} — ${agent.emergency_contact_phone}`} />
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-2 text-lg font-bold">Work & location</h2>
            <DetailRow label="City" value={agent.city} />
            <DetailRow label="Area" value={agent.area} />
            <DetailRow label="Address" value={agent.address_line} />
            <DetailRow label="Pincode" value={agent.pincode} />
            <DetailRow label="Preferred zones" value={agent.preferred_areas?.join(', ')} />
            <DetailRow label="Availability" value={agent.availability_type} />
            <DetailRow label="Vehicle" value={`${agent.vehicle_type} — ${agent.vehicle_number}`} />
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">Identity documents</h2>
            <div className="space-y-2">
              <DetailRow label="Aadhar number" value={agent.aadhar_number} />
              <DocLink label="Aadhar document" url={agent.aadhar_document_url} />
              <DetailRow label="PAN number" value={agent.pan_number} />
              <DocLink label="PAN document" url={agent.pan_document_url} />
              <DetailRow label="Driving license" value={agent.driving_license_number} />
              <DocLink label="License document" url={agent.driving_license_document_url} />
              <DocLink label="RC book" url={agent.rc_document_url} />
              <DocLink label="Profile photo" url={agent.profile_photo_url} />
            </div>
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-2 text-lg font-bold">Bank details</h2>
            <DetailRow label="Account holder" value={agent.account_holder_name} />
            <DetailRow label="Account number" value={agent.account_number} />
            <DetailRow label="IFSC" value={agent.ifsc_code} />
            <DetailRow label="Bank name" value={agent.bank_name} />
            <DetailRow label="Applied on" value={new Date(agent.created_at).toLocaleString()} />
            <DetailRow
              label="Last updated"
              value={agent.updated_at ? new Date(agent.updated_at).toLocaleString() : new Date(agent.created_at).toLocaleString()}
            />
          </section>
        </div>
      </div>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Reject delivery partner</DialogTitle>
            <DialogDescription>
              Provide a reason for rejecting {agent.name}. The agent will see this on their dashboard.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Invalid driving license document..."
            rows={4}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button className="bg-red-600 hover:bg-red-700" onClick={() => void handleReject()}>Reject application</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPanelLayout>
  );
};

export default AdminDeliveryAgentDetail;
