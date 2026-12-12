import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { invoiceService, type InvoiceFilters, type MarkPaidPayload } from '@/services/invoiceService';
import type { InvoiceCreate, InvoiceDetail } from '@/types';

export const invoiceKeys = {
  all: ['invoices'] as const,
  list: (filters: InvoiceFilters) => ['invoices', filters] as const,
  detail: (id: number) => ['invoice', id] as const,
};

/** Namespaced under ['clients'] / ['settings'] so those modules' invalidations refresh these too. */
const pickerKeys = {
  clients: (search: string) => ['clients', 'invoice-picker', search] as const,
  client: (id: number) => ['clients', 'invoice-picker', 'one', id] as const,
  profile: ['settings', 'invoice-preview'] as const,
};

/** Invalidate everything an invoice change can affect. */
function invalidateAfterChange(qc: QueryClient, invoice?: Pick<InvoiceDetail, 'id' | 'client'>): void {
  void qc.invalidateQueries({ queryKey: invoiceKeys.all });
  void qc.invalidateQueries({ queryKey: ['dashboard'] });
  void qc.invalidateQueries({ queryKey: ['clients'] });
  if (invoice) {
    void qc.invalidateQueries({ queryKey: invoiceKeys.detail(invoice.id) });
    void qc.invalidateQueries({ queryKey: ['client', invoice.client.id] });
  }
}

export function useInvoices(filters: InvoiceFilters) {
  return useQuery({
    queryKey: invoiceKeys.list(filters),
    queryFn: () => invoiceService.list(filters),
    placeholderData: keepPreviousData,
  });
}

export function useInvoice(id: number | undefined) {
  return useQuery({
    queryKey: invoiceKeys.detail(id ?? 0),
    queryFn: () => invoiceService.get(id ?? 0),
    enabled: id !== undefined && Number.isInteger(id) && id > 0,
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: InvoiceCreate) => invoiceService.create(payload),
    onSuccess: (invoice) => {
      qc.setQueryData(invoiceKeys.detail(invoice.id), invoice);
      invalidateAfterChange(qc, invoice);
    },
  });
}

export function useUpdateInvoice(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: InvoiceCreate) => invoiceService.update(id, payload),
    onSuccess: (invoice) => {
      qc.setQueryData(invoiceKeys.detail(invoice.id), invoice);
      invalidateAfterChange(qc, invoice);
    },
  });
}

export function useDeleteInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invoice: Pick<InvoiceDetail, 'id' | 'client'>) => invoiceService.remove(invoice.id),
    onSuccess: (_data, invoice) => {
      // Mark stale without refetching: the detail page is still mounted until we navigate away.
      void qc.invalidateQueries({ queryKey: invoiceKeys.detail(invoice.id), refetchType: 'none' });
      invalidateAfterChange(qc);
      void qc.invalidateQueries({ queryKey: ['client', invoice.client.id] });
    },
  });
}

function useInvoiceAction<TVars>(action: (vars: TVars) => Promise<InvoiceDetail>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (invoice) => {
      qc.setQueryData(invoiceKeys.detail(invoice.id), invoice);
      invalidateAfterChange(qc, invoice);
    },
  });
}

export function useSendInvoice() {
  return useInvoiceAction((id: number) => invoiceService.send(id));
}

export function useMarkInvoicePaid() {
  return useInvoiceAction(({ id, payload }: { id: number; payload: MarkPaidPayload }) =>
    invoiceService.markPaid(id, payload),
  );
}

export function useCancelInvoice() {
  return useInvoiceAction((id: number) => invoiceService.cancel(id));
}

export function useDownloadInvoicePdf() {
  return useMutation({
    mutationFn: ({ id, invoiceNumber }: { id: number; invoiceNumber: string }) =>
      invoiceService.downloadPdf(id, invoiceNumber),
  });
}

/** Clients for the invoice form's searchable picker. */
export function useInvoiceClientOptions(search: string) {
  return useQuery({
    queryKey: pickerKeys.clients(search.trim()),
    queryFn: () => invoiceService.listClientsForPicker(search),
    placeholderData: keepPreviousData,
  });
}

/** A single client, used when the selected client isn't in the current picker results. */
export function useInvoiceClient(id: number | undefined, enabled: boolean) {
  return useQuery({
    queryKey: pickerKeys.client(id ?? 0),
    queryFn: () => invoiceService.getClient(id ?? 0),
    enabled: enabled && id !== undefined && id > 0,
  });
}

/** Business profile for the GST split, default GST rate and the invoice preview header. */
export function useBusinessProfileForInvoices() {
  return useQuery({
    queryKey: pickerKeys.profile,
    queryFn: () => invoiceService.getBusinessProfile(),
    staleTime: 5 * 60_000,
  });
}
