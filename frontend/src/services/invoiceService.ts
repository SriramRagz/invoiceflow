import axios from 'axios';
import api from '@/services/api';
import type { BusinessProfile, Client, InvoiceCreate, InvoiceDetail, Invoice, Paginated } from '@/types';

/** Status filter accepted by GET /invoices (`overdue` is computed server-side). */
export type InvoiceStatusFilter = 'draft' | 'sent' | 'paid' | 'cancelled' | 'overdue';

export interface InvoiceFilters {
  status?: InvoiceStatusFilter;
  client_id?: number;
  page?: number;
  page_size?: number;
}

export interface MarkPaidPayload {
  /** ISO date or datetime; server defaults to now when omitted. */
  paid_at?: string;
  payment_reference?: string;
}

function compactParams(filters: InvoiceFilters): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (filters.status) params.status = filters.status;
  if (filters.client_id !== undefined) params.client_id = filters.client_id;
  if (filters.page !== undefined) params.page = filters.page;
  if (filters.page_size !== undefined) params.page_size = filters.page_size;
  return params;
}

/** Trigger a browser download for a Blob, then revoke the object URL. */
function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Defer revocation so the browser has started the download.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/**
 * Blob responses hide the JSON error body; decode it so `getApiErrorMessage`
 * can show the server message (e.g. 404 "Invoice not found").
 */
async function rethrowBlobError(err: unknown): Promise<never> {
  if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
    try {
      const text = await err.response.data.text();
      err.response.data = JSON.parse(text) as unknown;
    } catch {
      // Leave the original error untouched if the body isn't JSON.
    }
  }
  throw err;
}

export const invoiceService = {
  async list(filters: InvoiceFilters = {}): Promise<Paginated<Invoice>> {
    const { data } = await api.get<Paginated<Invoice>>('/invoices', { params: compactParams(filters) });
    return data;
  },

  async get(id: number): Promise<InvoiceDetail> {
    const { data } = await api.get<InvoiceDetail>(`/invoices/${id}`);
    return data;
  },

  async create(payload: InvoiceCreate): Promise<InvoiceDetail> {
    const { data } = await api.post<InvoiceDetail>('/invoices', payload);
    return data;
  },

  async update(id: number, payload: InvoiceCreate): Promise<InvoiceDetail> {
    const { data } = await api.put<InvoiceDetail>(`/invoices/${id}`, payload);
    return data;
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/invoices/${id}`);
  },

  async send(id: number): Promise<InvoiceDetail> {
    const { data } = await api.post<InvoiceDetail>(`/invoices/${id}/send`);
    return data;
  },

  async markPaid(id: number, payload: MarkPaidPayload): Promise<InvoiceDetail> {
    const { data } = await api.post<InvoiceDetail>(`/invoices/${id}/mark-paid`, payload);
    return data;
  },

  async cancel(id: number): Promise<InvoiceDetail> {
    const { data } = await api.post<InvoiceDetail>(`/invoices/${id}/cancel`);
    return data;
  },

  /** Fetch the PDF through the authenticated axios instance and save it as `${invoiceNumber}.pdf`. */
  async downloadPdf(id: number, invoiceNumber: string): Promise<void> {
    try {
      const { data } = await api.get<Blob>(`/invoices/${id}/pdf`, { responseType: 'blob' });
      saveBlob(data, `${invoiceNumber}.pdf`);
    } catch (err: unknown) {
      await rethrowBlobError(err);
    }
  },

  /** Client picker for the invoice form (GET /clients is owned by the clients module). */
  async listClientsForPicker(search: string): Promise<Client[]> {
    const params: Record<string, string | number> = { page_size: 100 };
    if (search.trim()) params.search = search.trim();
    const { data } = await api.get<Paginated<Client>>('/clients', { params });
    return data.items;
  },

  /** Single client (for preselection when it isn't in the picker results). */
  async getClient(id: number): Promise<Client> {
    const { data } = await api.get<Client>(`/clients/${id}`);
    return data;
  },

  /** Business profile for GST split + preview; null when not set up yet (404). */
  async getBusinessProfile(): Promise<BusinessProfile | null> {
    try {
      const { data } = await api.get<BusinessProfile>('/settings');
      return data;
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 404) return null;
      throw err;
    }
  },
};
