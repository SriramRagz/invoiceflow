import { AlertCircle, ArrowLeft, Building2, FilePlus, FileText, IndianRupee, Mail, MapPin, Pencil, Phone, Receipt } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ClientInvoicesList } from '@/components/clients/ClientInvoicesList';
import { ClientNotFound } from '@/components/clients/ClientNotFound';
import { DeleteClientDialog } from '@/components/clients/DeleteClientDialog';
import { isNotFoundError, parseClientId } from '@/components/clients/clientErrors';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Skeleton } from '@/components/ui/skeleton';
import { useClient } from '@/hooks/useClients';
import { formatINR } from '@/lib/format';
import { getApiErrorMessage } from '@/services/api';
import type { ClientDetail } from '@/types';

interface InfoRowProps {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}

function InfoRow({ icon, label, children }: InfoRowProps) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-slate-400 [&_svg]:size-4" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
        <dd className="text-sm break-words text-slate-800">{children}</dd>
      </div>
    </div>
  );
}

interface StatCardProps {
  icon: ReactNode;
  label: string;
  value: string;
}

function StatCard({ icon, label, value }: StatCardProps) {
  return (
    <GlassCard className="flex items-center gap-4 p-5">
      <div className="rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 p-2.5 text-white [&_svg]:size-5">
        {icon}
      </div>
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="text-xl font-semibold text-slate-900 tabular-nums">{value}</p>
      </div>
    </GlassCard>
  );
}

function ClientInfoCard({ client }: { client: ClientDetail }) {
  const addressLines = [
    client.address_line1,
    client.address_line2,
    [client.city, client.state, client.pincode].filter(Boolean).join(', '),
  ].filter((line): line is string => Boolean(line));

  return (
    <GlassCard hoverable={false}>
      <dl className="grid gap-5 sm:grid-cols-2">
        <InfoRow icon={<Building2 />} label="Company">
          {client.company ?? '—'}
        </InfoRow>
        <InfoRow icon={<Mail />} label="Email">
          {client.email ? (
            <a href={`mailto:${client.email}`} className="text-indigo-600 hover:underline">
              {client.email}
            </a>
          ) : (
            <span className="text-slate-500">Not set (needed to email invoices)</span>
          )}
        </InfoRow>
        <InfoRow icon={<Phone />} label="Phone">
          {client.phone ? (
            <a href={`tel:${client.phone}`} className="text-indigo-600 hover:underline">
              {client.phone}
            </a>
          ) : (
            '—'
          )}
        </InfoRow>
        <InfoRow icon={<Receipt />} label="GSTIN">
          {client.gstin ? <span className="font-mono">{client.gstin}</span> : 'Unregistered'}
        </InfoRow>
        <InfoRow icon={<MapPin />} label="Address">
          {addressLines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
          <span className="block text-xs text-slate-500">State code {client.state_code}</span>
        </InfoRow>
      </dl>
    </GlassCard>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading client">
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <Skeleton className="h-48 rounded-2xl" />
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

export default function ClientDetailPage() {
  const { id: rawId } = useParams<{ id: string }>();
  const id = parseClientId(rawId);
  const navigate = useNavigate();
  const { data: client, isPending, isError, error, refetch } = useClient(id);

  if (id === undefined || (isError && isNotFoundError(error))) {
    return (
      <PageWrapper>
        <ClientNotFound />
      </PageWrapper>
    );
  }

  const backButton = (
    <GradientButton variant="ghost" size="sm" icon={<ArrowLeft />} onClick={() => navigate('/clients')}>
      All clients
    </GradientButton>
  );

  if (isPending) {
    return (
      <PageWrapper title="Client" actions={backButton}>
        <DetailSkeleton />
      </PageWrapper>
    );
  }

  if (isError) {
    return (
      <PageWrapper title="Client" actions={backButton}>
        <GlassCard hoverable={false} className="flex flex-col items-center gap-3 py-10 text-center">
          <AlertCircle className="size-6 text-rose-500" aria-hidden="true" />
          <p className="text-sm text-slate-600">{getApiErrorMessage(error)}</p>
          <GradientButton variant="secondary" onClick={() => void refetch()}>
            Try again
          </GradientButton>
        </GlassCard>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper
      title={client.name}
      description={client.company ?? undefined}
      actions={
        <>
          {backButton}
          <GradientButton variant="secondary" icon={<Pencil />} onClick={() => navigate(`/clients/${id}/edit`)}>
            Edit
          </GradientButton>
          <DeleteClientDialog clientId={client.id} clientName={client.name} />
          <GradientButton icon={<FilePlus />} onClick={() => navigate(`/invoices/new?client_id=${client.id}`)}>
            New invoice for this client
          </GradientButton>
        </>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard icon={<FileText />} label="Invoices" value={String(client.invoice_count)} />
          <StatCard icon={<IndianRupee />} label="Outstanding" value={formatINR(client.outstanding_total)} />
        </div>
        <ClientInfoCard client={client} />
        <ClientInvoicesList clientId={client.id} />
      </div>
    </PageWrapper>
  );
}
