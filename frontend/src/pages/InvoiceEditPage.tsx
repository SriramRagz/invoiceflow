import axios from 'axios';
import { useEffect } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { InvoiceForm } from '@/components/invoices/InvoiceForm';
import { InvoiceFormSkeleton } from '@/components/invoices/InvoiceFormSkeleton';
import { InvoiceLoadError } from '@/components/invoices/InvoiceLoadError';
import { valuesFromInvoice } from '@/components/invoices/invoiceFormUtils';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { useBusinessProfileForInvoices, useInvoice, useUpdateInvoice } from '@/hooks/useInvoices';
import { getApiErrorMessage } from '@/services/api';
import type { InvoiceCreate } from '@/types';

function parseId(value: string | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return n > 0 ? n : undefined;
}

export default function InvoiceEditPage() {
  const navigate = useNavigate();
  const { id: idParam } = useParams();
  const id = parseId(idParam);
  const invoiceQuery = useInvoice(id);
  const profileQuery = useBusinessProfileForInvoices();
  const updateInvoice = useUpdateInvoice(id ?? 0);
  const invoice = invoiceQuery.data;
  const notEditable = invoice !== undefined && invoice.status !== 'draft';

  useEffect(() => {
    if (notEditable && invoice) {
      toast.info(`Only drafts can be edited; ${invoice.invoice_number} is ${invoice.status}.`);
    }
  }, [notEditable, invoice]);

  const handleSubmit = async (payload: InvoiceCreate) => {
    const updated = await updateInvoice.mutateAsync(payload);
    toast.success(`Invoice ${updated.invoice_number} updated`);
    navigate(`/invoices/${updated.id}`);
  };

  if (notEditable && invoice) {
    return <Navigate to={`/invoices/${invoice.id}`} replace />;
  }

  const notFound =
    id === undefined || (axios.isAxiosError(invoiceQuery.error) && invoiceQuery.error.response?.status === 404);

  return (
    <PageWrapper
      title={invoice ? `Edit ${invoice.invoice_number}` : 'Edit invoice'}
      description="Changes are only possible while the invoice is a draft."
    >
      {notFound ? (
        <InvoiceLoadError notFound />
      ) : invoiceQuery.isError ? (
        <InvoiceLoadError
          notFound={false}
          message={getApiErrorMessage(invoiceQuery.error)}
          onRetry={() => void invoiceQuery.refetch()}
        />
      ) : profileQuery.isError ? (
        <InvoiceLoadError
          notFound={false}
          message={getApiErrorMessage(profileQuery.error)}
          onRetry={() => void profileQuery.refetch()}
        />
      ) : !invoice || profileQuery.isLoading ? (
        <InvoiceFormSkeleton />
      ) : (
        <InvoiceForm
          key={invoice.id}
          initialValues={valuesFromInvoice(invoice)}
          profile={profileQuery.data ?? null}
          onSubmit={handleSubmit}
          submitLabel="Save changes"
          submitting={updateInvoice.isPending}
          onCancel={() => navigate(`/invoices/${invoice.id}`)}
        />
      )}
    </PageWrapper>
  );
}
