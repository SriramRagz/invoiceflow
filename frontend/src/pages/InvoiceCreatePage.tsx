import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { InvoiceForm } from '@/components/invoices/InvoiceForm';
import { InvoiceFormSkeleton } from '@/components/invoices/InvoiceFormSkeleton';
import { InvoiceLoadError } from '@/components/invoices/InvoiceLoadError';
import { defaultFormValues, normalizeGstRate } from '@/components/invoices/invoiceFormUtils';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { useBusinessProfileForInvoices, useCreateInvoice } from '@/hooks/useInvoices';
import { getApiErrorMessage } from '@/services/api';
import type { InvoiceCreate } from '@/types';

function parseClientId(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n > 0 ? n : null;
}

export default function InvoiceCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const clientId = parseClientId(searchParams.get('client_id'));
  const profileQuery = useBusinessProfileForInvoices();
  const createInvoice = useCreateInvoice();

  const handleSubmit = async (payload: InvoiceCreate) => {
    const invoice = await createInvoice.mutateAsync(payload);
    toast.success(`Invoice ${invoice.invoice_number} created`);
    navigate(`/invoices/${invoice.id}`);
  };

  return (
    <PageWrapper title="New invoice" description="Draft a GST invoice. You can review it before sending.">
      {profileQuery.isLoading ? (
        <InvoiceFormSkeleton />
      ) : profileQuery.isError ? (
        <InvoiceLoadError
          notFound={false}
          message={getApiErrorMessage(profileQuery.error)}
          onRetry={() => void profileQuery.refetch()}
        />
      ) : (
        <InvoiceForm
          initialValues={defaultFormValues(clientId, normalizeGstRate(profileQuery.data?.default_gst_rate))}
          profile={profileQuery.data ?? null}
          onSubmit={handleSubmit}
          submitLabel="Create draft"
          submitting={createInvoice.isPending}
          onCancel={() => navigate(-1)}
        />
      )}
    </PageWrapper>
  );
}
