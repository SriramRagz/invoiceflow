import axios from 'axios';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { InvoiceActions } from '@/components/invoices/InvoiceActions';
import { InvoiceLoadError } from '@/components/invoices/InvoiceLoadError';
import { InvoicePreview } from '@/components/invoices/InvoicePreview';
import { StatusBadge } from '@/components/invoices/StatusBadge';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GlassCard } from '@/components/ui/GlassCard';
import { Skeleton } from '@/components/ui/skeleton';
import { useBusinessProfileForInvoices, useInvoice, useInvoiceClient } from '@/hooks/useInvoices';
import { formatDate } from '@/lib/format';
import { getApiErrorMessage } from '@/services/api';

function parseId(value: string | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return n > 0 ? n : undefined;
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading invoice">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 w-28" />
        <Skeleton className="h-10 w-28" />
        <Skeleton className="h-10 w-36" />
      </div>
      <GlassCard hoverable={false} className="space-y-4">
        <div className="flex justify-between">
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-6 w-36" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>
        <Skeleton className="h-40 w-full" />
        <Skeleton className="ml-auto h-24 w-64" />
      </GlassCard>
    </div>
  );
}

const BackLink = () => (
  <Link
    to="/invoices"
    className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-indigo-700"
  >
    <ArrowLeft className="size-4" aria-hidden="true" />
    All invoices
  </Link>
);

export default function InvoiceDetailPage() {
  const { id: idParam } = useParams();
  const id = parseId(idParam);
  const invoiceQuery = useInvoice(id);
  const profileQuery = useBusinessProfileForInvoices();
  const invoice = invoiceQuery.data;
  // Full client record (address, GSTIN) for the bill-to block; optional.
  const clientQuery = useInvoiceClient(invoice?.client.id, invoice !== undefined);

  const notFound =
    id === undefined || (axios.isAxiosError(invoiceQuery.error) && invoiceQuery.error.response?.status === 404);

  if (notFound) {
    return (
      <PageWrapper>
        <BackLink />
        <InvoiceLoadError notFound />
      </PageWrapper>
    );
  }

  if (invoiceQuery.isError && !invoice) {
    return (
      <PageWrapper>
        <BackLink />
        <InvoiceLoadError
          notFound={false}
          message={getApiErrorMessage(invoiceQuery.error)}
          onRetry={() => void invoiceQuery.refetch()}
        />
      </PageWrapper>
    );
  }

  if (!invoice) {
    return (
      <PageWrapper>
        <BackLink />
        <Skeleton className="mb-6 h-8 w-64" />
        <DetailSkeleton />
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <BackLink />
      <div className="mb-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{invoice.invoice_number}</h1>
          <StatusBadge status={invoice.status} isOverdue={invoice.is_overdue} />
        </div>
        {invoice.is_overdue && (
          <p
            role="status"
            className="inline-flex w-fit items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm text-red-700"
          >
            <AlertTriangle className="size-4" aria-hidden="true" />
            Payment was due on {formatDate(invoice.due_date)}.
          </p>
        )}
        <p className="text-sm text-slate-500">
          Billed to {invoice.client.name} · Issued {formatDate(invoice.issue_date)}
          {invoice.sent_at && ` · Sent ${formatDate(invoice.sent_at)}`}
          {invoice.paid_at && ` · Paid ${formatDate(invoice.paid_at)}`}
        </p>
        <InvoiceActions invoice={invoice} />
      </div>

      <InvoicePreview invoice={invoice} profile={profileQuery.data ?? null} client={clientQuery.data ?? null} />
    </PageWrapper>
  );
}
