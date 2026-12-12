import api from '@/services/api';
import type { DashboardSummary, Invoice } from '@/types';

/** GET /dashboard/summary: money totals (Decimal strings) and status counts. */
export async function getDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await api.get<DashboardSummary>('/dashboard/summary');
  return data;
}

/** GET /dashboard/recent-invoices: newest invoices first. */
export async function getRecentInvoices(limit = 5): Promise<Invoice[]> {
  const { data } = await api.get<Invoice[]>('/dashboard/recent-invoices', { params: { limit } });
  return data;
}
