import { useQuery } from '@tanstack/react-query';
import { getDashboardSummary, getRecentInvoices } from '@/services/dashboardService';

/** Root key: other modules invalidate `['dashboard']` after invoice/client mutations. */
export const dashboardKeys = {
  all: ['dashboard'] as const,
  summary: () => ['dashboard', 'summary'] as const,
  recent: () => ['dashboard', 'recent'] as const,
};

export const RECENT_INVOICES_LIMIT = 5;

export function useDashboardSummary() {
  return useQuery({
    queryKey: dashboardKeys.summary(),
    queryFn: getDashboardSummary,
  });
}

export function useRecentInvoices() {
  return useQuery({
    queryKey: dashboardKeys.recent(),
    queryFn: () => getRecentInvoices(RECENT_INVOICES_LIMIT),
  });
}
