import api from '@/services/api';
import type { Client, ClientDetail, Invoice, Paginated } from '@/types';

/** Payload for creating or updating a client (mirrors backend ClientCreate/ClientUpdate). */
export interface ClientInput {
  name: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  gstin?: string | null;
  address_line1?: string | null;
  address_line2?: string | null;
  city?: string | null;
  state_code: string;
  state?: string | null;
  pincode?: string | null;
}

export interface ClientListParams {
  search?: string;
  page?: number;
  pageSize?: number;
}

export const CLIENTS_PAGE_SIZE = 20;

export const clientService = {
  async list({ search, page = 1, pageSize = CLIENTS_PAGE_SIZE }: ClientListParams): Promise<Paginated<Client>> {
    const params: Record<string, string | number> = { page, page_size: pageSize };
    const trimmed = search?.trim();
    if (trimmed) params.search = trimmed;
    const { data } = await api.get<Paginated<Client>>('/clients', { params });
    return data;
  },

  async get(id: number): Promise<ClientDetail> {
    const { data } = await api.get<ClientDetail>(`/clients/${id}`);
    return data;
  },

  async create(input: ClientInput): Promise<Client> {
    const { data } = await api.post<Client>('/clients', input);
    return data;
  },

  async update(id: number, input: ClientInput): Promise<Client> {
    const { data } = await api.put<Client>(`/clients/${id}`, input);
    return data;
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/clients/${id}`);
  },

  /** Invoices for one client (endpoint owned by the invoices module). */
  async listInvoices(clientId: number, pageSize = 50): Promise<Paginated<Invoice>> {
    const { data } = await api.get<Paginated<Invoice>>('/invoices', {
      params: { client_id: clientId, page_size: pageSize },
    });
    return data;
  },
};
