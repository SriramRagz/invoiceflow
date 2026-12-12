// frontend/src/types/index.ts  (mirrors backend Pydantic schemas)
export interface User { id: number; email: string; full_name: string | null; avatar_url: string | null; oauth_provider: string | null; created_at: string; }
export interface TokenPair { access_token: string; refresh_token: string; token_type: 'bearer'; }

export interface BusinessProfile {
  id: number; business_name: string; gstin: string | null; email: string | null; phone: string | null;
  address_line1: string | null; address_line2: string | null; city: string | null;
  state: string; state_code: string; pincode: string | null;
  invoice_prefix: string; default_gst_rate: string; bank_details: string | null;
}

export interface Client {
  id: number; name: string; company: string | null; email: string | null; phone: string | null;
  gstin: string | null; address_line1: string | null; address_line2: string | null; city: string | null;
  state: string; state_code: string; pincode: string | null; created_at: string;
}
export interface ClientDetail extends Client { invoice_count: number; outstanding_total: string; }

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'cancelled';
export interface InvoiceItem { id?: number; description: string; hsn_sac: string | null; quantity: string; rate: string; gst_rate: string; amount?: string; position: number; }
export interface Invoice {
  id: number; invoice_number: string; client: Pick<Client, 'id' | 'name' | 'company' | 'email'>;
  issue_date: string; due_date: string; status: InvoiceStatus; is_overdue: boolean;
  /** 'bill_of_supply' when the seller had no GSTIN when the invoice was saved (no GST charged). */
  document_type: 'tax_invoice' | 'bill_of_supply';
  tax_type: 'intra_state' | 'inter_state';
  subtotal: string; cgst_amount: string; sgst_amount: string; igst_amount: string; total: string;
  currency: 'INR'; notes: string | null; sent_at: string | null; paid_at: string | null;
  payment_reference: string | null; created_at: string;
}
export interface InvoiceDetail extends Invoice { items: InvoiceItem[]; }
export interface InvoiceCreate { client_id: number; issue_date: string; due_date: string; notes?: string; items: Omit<InvoiceItem, 'id' | 'amount'>[]; }

export interface Paginated<T> { items: T[]; total: number; page: number; page_size: number; }
export interface DashboardSummary {
  total_billed: string; total_paid: string; total_outstanding: string;
  overdue_count: number; overdue_amount: string;
  invoice_counts_by_status: Record<InvoiceStatus | 'overdue', number>;
  this_month_billed: string; this_month_paid: string;
}
export interface ApiError { error: { code: string; message: string } }
