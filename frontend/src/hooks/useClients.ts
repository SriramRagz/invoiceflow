import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clientService, type ClientInput } from '@/services/clientService';

export interface UseClientsOptions {
  search?: string;
  page?: number;
}

/** Paginated, searchable client list. Key: ['clients', {search, page}]. */
export function useClients({ search = '', page = 1 }: UseClientsOptions = {}) {
  return useQuery({
    queryKey: ['clients', { search, page }],
    queryFn: () => clientService.list({ search, page }),
    placeholderData: keepPreviousData,
  });
}

/** Single client with invoice_count and outstanding_total. Key: ['client', id]. */
export function useClient(id: number | undefined) {
  return useQuery({
    queryKey: ['client', id],
    queryFn: () => clientService.get(id as number),
    enabled: typeof id === 'number' && Number.isFinite(id),
  });
}

/** Invoices belonging to a client (for the detail page). */
export function useClientInvoices(clientId: number | undefined) {
  return useQuery({
    queryKey: ['invoices', { client_id: clientId, page_size: 50 }],
    queryFn: () => clientService.listInvoices(clientId as number),
    enabled: typeof clientId === 'number' && Number.isFinite(clientId),
  });
}

export function useCreateClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ClientInput) => clientService.create(input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['clients'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export interface UpdateClientVariables {
  id: number;
  input: ClientInput;
}

export function useUpdateClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: UpdateClientVariables) => clientService.update(id, input),
    onSuccess: async (_client, { id }) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['clients'] }),
        qc.invalidateQueries({ queryKey: ['client', id] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export function useDeleteClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => clientService.remove(id),
    onSuccess: async (_data, id) => {
      qc.removeQueries({ queryKey: ['client', id] });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['clients'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}
