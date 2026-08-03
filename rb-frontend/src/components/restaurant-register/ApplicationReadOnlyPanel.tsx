import { format } from 'date-fns';
import {
  Building2,
  Clock3,
  ExternalLink,
  FileText,
  ImageIcon,
  Mail,
  MapPin,
  Phone,
  Store,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { resolveMediaUrl } from '@/lib/mediaUrl';
import { DAYS, SERVICE_TYPE_OPTIONS } from '@/types/restaurantRegister';
import type { OwnerRegistrationDetail } from '@/services/ownerRegisterService';
import {
  isImageUrl,
  resolveDocumentMedia,
  type DocumentMediaEntry,
  type DocumentMediaValue,
} from '@/utils/documentMedia';

const labelService = (v: string) =>
  SERVICE_TYPE_OPTIONS.find((s) => s.value === v)?.label ?? v.replace(/_/g, ' ');

const formatLabel = (v: string) =>
  v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';

const Row = ({ label, value, icon: Icon }: { label: string; value: ReactNode; icon?: typeof Store }) => (
  <div className="border-b border-orange-50/80 py-3 last:border-0">
    <dt className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {Icon ? <Icon className="h-3.5 w-3.5 shrink-0 text-primary/70" /> : null}
      {label}
    </dt>
    <dd className="break-words text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">{value || '—'}</dd>
  </div>
);

const Section = ({
  title,
  icon: Icon,
  children,
  className = '',
}: {
  title: string;
  icon?: typeof Store;
  children: ReactNode;
  className?: string;
}) => (
  <section
    className={`rounded-2xl border border-orange-100/80 bg-white shadow-sm ring-1 ring-orange-50 ${className}`}
  >
    <div className="border-b border-orange-50 bg-gradient-to-r from-orange-50/80 to-white px-4 py-3 sm:px-5">
      <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
        {Icon ? (
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
        {title}
      </h3>
    </div>
    <div className="px-4 py-1 sm:px-5">{children}</div>
  </section>
);

const Chip = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-800 ring-1 ring-orange-100">
    {children}
  </span>
);

const GalleryImageCard = ({ url, label, index }: { url: string; label: string; index: number }) => {
  const [failed, setFailed] = useState(false);
  const resolved = resolveMediaUrl(url);

  if (!resolved) return null;

  return (
    <a
      href={resolved}
      target="_blank"
      rel="noreferrer"
      className="group overflow-hidden rounded-xl border border-orange-100 bg-orange-50/30 shadow-sm"
    >
      {failed ? (
        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-orange-50/80 px-3 text-muted-foreground">
          <ImageIcon className="h-8 w-8 text-primary/40" />
          <p className="text-center text-[11px] font-medium">Preview unavailable</p>
        </div>
      ) : (
        <img
          src={resolved}
          alt={`${label} ${index + 1}`}
          className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-105"
          onError={() => setFailed(true)}
        />
      )}
    </a>
  );
};

const ImageGrid = ({ urls, label }: { urls: string[]; label: string }) => {
  if (!urls.length) return null;
  return (
    <div className="py-3">
      <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <ImageIcon className="h-3.5 w-3.5" />
        {label}
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {urls.map((url, index) => (
          <GalleryImageCard key={`${label}-${index}-${url}`} url={url} label={label} index={index} />
        ))}
      </div>
    </div>
  );
};

const DocLinkRow = ({ label, doc }: { label: string; doc: DocumentMediaEntry }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const href = resolveMediaUrl(doc.url);

  return (
    <div className="overflow-hidden rounded-xl border border-orange-100 bg-white shadow-sm">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="group flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-orange-50/40"
      >
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{label}</p>
          <p className="truncate text-xs text-muted-foreground">{doc.filename}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
          {doc.is_image ? 'View image' : 'Open file'}
          <ExternalLink className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        </span>
      </a>
      {doc.is_image ? (
        <a href={href} target="_blank" rel="noreferrer" className="block border-t border-orange-50 bg-orange-50/20 p-3">
          {imgFailed ? (
            <div className="mx-auto flex max-h-48 min-h-[8rem] w-full max-w-sm flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-orange-200 bg-orange-50/50 px-4 py-8 text-muted-foreground">
              <FileText className="h-10 w-10 text-primary/50" />
              <p className="text-center text-xs font-medium">Preview unavailable</p>
              <p className="truncate text-center text-[11px] text-muted-foreground">{doc.filename}</p>
            </div>
          ) : (
            <img
              src={href}
              alt={doc.filename}
              className="mx-auto max-h-48 rounded-lg border border-orange-100 object-contain"
              onError={() => setImgFailed(true)}
            />
          )}
        </a>
      ) : null}
    </div>
  );
};

const HoursTable = ({
  title,
  hours,
}: {
  title: string;
  hours?: Record<string, { is_open: boolean; open: string; close: string }>;
}) => {
  if (!hours) return null;
  const rows = DAYS.map(({ key, label }) => {
    const day = hours[key];
    if (!day?.is_open) return { label, value: 'Closed' };
    return { label, value: `${day.open} – ${day.close}` };
  });
  return (
    <div className="py-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <div className="overflow-hidden rounded-xl border border-orange-100">
        <table className="w-full text-sm">
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-orange-50 last:border-0">
                <td className="bg-orange-50/40 px-3 py-2 font-medium text-foreground">{row.label}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

type ApplicationReadOnlyPanelProps = {
  data: OwnerRegistrationDetail;
  showNotice?: boolean;
  showHero?: boolean;
  detailLayout?: 'single' | 'split';
};

const ApplicationReadOnlyPanel = ({
  data,
  showNotice = true,
  showHero = true,
  detailLayout = 'split',
}: ApplicationReadOnlyPanelProps) => {
  const maskAccount = (num: string) => {
    if (!num || num.length < 4) return num || '—';
    return `••••${num.slice(-4)}`;
  };

  const restaurantImages = (data.media?.restaurant ?? []).map((url) => resolveMediaUrl(url)).filter(Boolean);
  const foodImages = (data.media?.food ?? []).map((url) => resolveMediaUrl(url)).filter(Boolean);
  const menuImages = (data.media?.menu ?? []).map((url) => resolveMediaUrl(url)).filter(Boolean);
  const docMedia = data.media?.documents;
  const coverFallback =
    data.cover_image_url && isImageUrl(data.cover_image_url) ? resolveMediaUrl(data.cover_image_url) : '';
  const displayRestaurantImages =
    restaurantImages.length > 0 ? restaurantImages : coverFallback ? [coverFallback] : [];
  const coverImage =
    [coverFallback, ...displayRestaurantImages, ...foodImages, ...menuImages].find(Boolean) || '';
  const hasAnyPhotos = displayRestaurantImages.length + foodImages.length + menuImages.length > 0;

  const uploadedDocuments: Array<{ label: string; doc: DocumentMediaEntry }> = [];
  (
    [
      { label: 'Aadhaar card', value: docMedia?.aadhar as DocumentMediaValue },
      { label: 'FSSAI certificate', value: docMedia?.fssai as DocumentMediaValue },
      { label: 'PAN card', value: docMedia?.pan as DocumentMediaValue },
      { label: 'GST certificate', value: docMedia?.gst as DocumentMediaValue },
      { label: 'Cancelled cheque', value: docMedia?.cancelled_cheque as DocumentMediaValue },
    ] as const
  ).forEach((item) => {
    const resolved = resolveDocumentMedia(item.value);
    if (resolved) uploadedDocuments.push({ label: item.label, doc: resolved });
  });

  const statusStyles: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-900 ring-amber-200',
    approved: 'bg-emerald-100 text-emerald-900 ring-emerald-200',
    rejected: 'bg-red-100 text-red-900 ring-red-200',
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {showNotice ? (
        <p className="rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 px-4 py-3 text-sm text-amber-900">
          Read-only view — your application cannot be edited while it is under review.
        </p>
      ) : null}

      {showHero ? (
        <section className="overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-md ring-1 ring-orange-50">
          <div className="relative h-40 bg-gradient-to-br from-[#2d1810] via-primary/90 to-orange-400 sm:h-52">
            {coverImage ? (
              <img
                src={coverImage}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-40"
                onError={(event) => {
                  event.currentTarget.style.display = 'none';
                }}
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-widest text-orange-100">Partner application</p>
                  <h2 className="font-heading text-2xl font-bold text-white sm:text-3xl">{data.restaurant_name}</h2>
                  <p className="mt-1 text-sm text-orange-50">
                    {data.city}, {data.state}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${statusStyles[data.approval_status] || 'bg-white/20 text-white'}`}
                >
                  {data.approval_status.replace('_', ' ')}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 border-b border-orange-50 px-4 py-3 sm:px-6">
            {data.cuisine_types.map((c) => (
              <Chip key={c}>{c}</Chip>
            ))}
            {data.service_types.map((s) => (
              <Chip key={s}>{labelService(s)}</Chip>
            ))}
          </div>
          {data.description ? (
            <p className="border-b border-orange-50 px-4 py-4 text-sm leading-relaxed text-muted-foreground sm:px-6">
              {data.description}
            </p>
          ) : null}
        </section>
      ) : null}

      <Section title="Photos & menu" icon={ImageIcon}>
        {hasAnyPhotos ? (
          <>
            <ImageGrid urls={displayRestaurantImages} label="Restaurant photos" />
            <ImageGrid urls={foodImages} label="Food photos" />
            <ImageGrid urls={menuImages} label="Menu images" />
          </>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No restaurant photos on file for this submission.
          </p>
        )}
      </Section>

      <div className={detailLayout === 'split' ? 'grid gap-5 lg:grid-cols-2' : 'grid gap-5 grid-cols-1'}>
        <Section title="Restaurant details" icon={Store}>
          <dl>
            <Row label="Name" value={data.restaurant_name} />
            <Row label="Services" value={data.service_types.map(labelService).join(', ')} />
            <Row label="Cuisines" value={data.cuisine_types.join(', ')} />
            <Row label="GST" value={data.gst_number || 'Not provided'} />
          </dl>
        </Section>

        <Section title="Owner & contact" icon={Mail}>
          <dl>
            <Row label="Full name" value={data.full_name} icon={Building2} />
            <Row label="Email" value={data.email} icon={Mail} />
            <Row label="Phone" value={data.phone} icon={Phone} />
          </dl>
        </Section>
      </div>

      <Section title="Location & branch" icon={MapPin}>
        <dl>
          <Row
            label="Address"
            value={[data.address_line1, data.address_line2, data.locality].filter(Boolean).join(', ')}
          />
          <Row label="City" value={`${data.city}, ${data.state} ${data.pincode}`} />
          {data.branch_address ? <Row label="Branch" value={data.branch_address} /> : null}
          {data.branch_phone ? <Row label="Branch phone" value={data.branch_phone} /> : null}
          {data.google_maps_link ? (
            <Row
              label="Map"
              value={
                <a href={data.google_maps_link} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
                  View on Google Maps
                </a>
              }
            />
          ) : null}
        </dl>
      </Section>

      <Section title="Operating hours" icon={Clock3}>
        <HoursTable title="Delivery hours" hours={data.delivery_hours || data.operating_hours} />
        {data.dining_hours ? <HoursTable title="Dining hours" hours={data.dining_hours} /> : null}
        {data.delivery_radius_km ? (
          <dl className="border-t border-orange-50">
            <Row label="Delivery radius" value={`${data.delivery_radius_km} km · ${formatLabel(data.delivery_type)}`} />
          </dl>
        ) : null}
      </Section>

      <Section title="Documents & bank" icon={FileText}>
        <dl>
          <Row label="Aadhaar" value={data.aadhar_number ? `••••${data.aadhar_number.slice(-4)}` : '—'} />
          <Row label="FSSAI" value={data.fssai_number || '—'} />
          <Row label="FSSAI expiry" value={data.fssai_expiry ? format(new Date(data.fssai_expiry), 'PP') : '—'} />
          <Row label="PAN" value={data.pan_number} />
          <Row label="Name on PAN" value={data.owner_name_on_pan} />
          <Row label="Business type" value={formatLabel(data.business_type)} />
          <Row label="Bank" value={data.bank_name || '—'} />
          <Row label="Account holder" value={data.account_holder_name} />
          <Row label="Account no." value={maskAccount(data.bank_account_number)} />
          <Row label="IFSC" value={data.ifsc_code} />
          <Row label="Account type" value={formatLabel(data.account_type)} />
        </dl>
        {uploadedDocuments.length ? (
          <div className="mt-2 space-y-2 border-t border-orange-50 pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Uploaded documents</p>
            {uploadedDocuments.map((item) => (
              <DocLinkRow key={item.label} label={item.label} doc={item.doc} />
            ))}
          </div>
        ) : null}
      </Section>

      {data.submitted_at ? (
        <p className="text-center text-xs text-muted-foreground">
          Submitted {format(new Date(data.submitted_at), 'PPp')}
        </p>
      ) : null}
    </div>
  );
};

export default ApplicationReadOnlyPanel;
