import { ChevronLeft, ChevronRight, FileText, Plus, RefreshCw, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { InvoicesTable } from '@/components/invoices/InvoicesTable';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useInvoices } from '@/hooks/useInvoices';
import { getApiErrorMessage } from '@/services/api';
import type { InvoiceFilters, InvoiceStatusFilter } from '@/services/invoiceService';

const PAGE_SIZE = 20;

type TabValue = 'all' | InvoiceStatusFilter;

const TABS: { value: TabValue; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
];

const EMPTY_STATES: Record<TabValue, { title: string; body: string }> = {
  all: { title: 'No invoices yet', body: 'Create your first GST invoice in under a minute.' },
  draft: { title: 'No drafts', body: 'Invoices you save but have not sent will appear here.' },
  sent: { title: 'No sent invoices', body: 'Send a draft to your client and it will show up here.' },
  overdue: { title: 'Nothing overdue', body: 'Great news: every sent invoice is within its due date.' },
  paid: { title: 'No paid invoices yet', body: 'Mark sent invoices as paid when the money arrives.' },
  cancelled: { title: 'No cancelled invoices', body: 'Cancelled invoices are kept here for your records.' },
};

function parseTab(value: string | null): TabValue {
  return TABS.some((t) => t.value === value) ? (value as TabValue) : 'all';
}

function parsePositiveInt(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return n > 0 ? n : undefined;
}

function TableSkeleton() {
  return (
    <GlassCard hoverable={false} className="space-y-3" aria-busy="true" aria-label="Loading invoices">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-5 flex-1" />
          <Skeleton className="hidden h-5 w-24 sm:block" />
          <Skeleton className="h-5 w-20" />
        </div>
      ))}
    </GlassCard>
  );
}

export default function InvoicesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseTab(searchParams.get('status'));
  const clientId = parsePositiveInt(searchParams.get('client_id'));
  const page = parsePositiveInt(searchParams.get('page')) ?? 1;

  const filters: InvoiceFilters = {
    ...(tab !== 'all' ? { status: tab } : {}),
    ...(clientId !== undefined ? { client_id: clientId } : {}),
    page,
    page_size: PAGE_SIZE,
  };
  const { data, isLoading, isError, error, refetch, isFetching, isPlaceholderData } = useInvoices(filters);

  const setParam = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next);
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const newInvoiceHref = clientId !== undefined ? `/invoices/new?client_id=${clientId}` : '/invoices/new';
  const clientName = data?.items[0]?.client.name;
  const empty = EMPTY_STATES[tab];

  return (
    <PageWrapper
      title="Invoices"
      description="Create, send and track your invoices."
      actions={
        <GradientButton icon={<Plus />} onClick={() => navigate(newInvoiceHref)}>
          New invoice
        </GradientButton>
      }
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={(value) => setParam({ status: value === 'all' ? null : value, page: null })}>
          <div className="max-w-full overflow-x-auto">
            <TabsList aria-label="Filter invoices by status">
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value} className="px-3">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>

        {clientId !== undefined && (
          <motion.button
            type="button"
            onClick={() => setParam({ client_id: null, page: null })}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            className="inline-flex items-center gap-1.5 self-start rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
            aria-label="Clear client filter"
          >
            Client: {clientName ?? `#${clientId}`}
            <X className="size-3.5" aria-hidden="true" />
          </motion.button>
        )}
      </div>

      {isLoading ? (
        <TableSkeleton />
      ) : isError ? (
        <GlassCard hoverable={false} className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="text-sm text-rose-600">{getApiErrorMessage(error)}</p>
          <GradientButton variant="secondary" icon={<RefreshCw />} onClick={() => void refetch()}>
            Try again
          </GradientButton>
        </GlassCard>
      ) : !data || data.items.length === 0 ? (
        <GlassCard hoverable={false} className="flex flex-col items-center gap-3 py-12 text-center">
          <div className="rounded-full bg-indigo-50 p-3 text-indigo-600">
            <FileText className="size-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">{empty.title}</h2>
          <p className="max-w-sm text-sm text-slate-500">{empty.body}</p>
          {(tab === 'all' || tab === 'draft') && (
            <GradientButton icon={<Plus />} onClick={() => navigate(newInvoiceHref)}>
              New invoice
            </GradientButton>
          )}
          {page > 1 && (
            <GradientButton variant="secondary" size="sm" onClick={() => setParam({ page: null })}>
              Back to first page
            </GradientButton>
          )}
          {tab !== 'all' && (
            <GradientButton variant="ghost" size="sm" onClick={() => setParam({ status: null, page: null })}>
              View all invoices
            </GradientButton>
          )}
        </GlassCard>
      ) : (
        <div className={isFetching && isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <InvoicesTable invoices={data.items} />

          {totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between gap-3" aria-label="Pagination">
              <p className="text-sm text-slate-500">
                Page {data.page} of {totalPages} · {data.total} invoices
              </p>
              <div className="flex gap-2">
                <GradientButton
                  variant="secondary"
                  size="sm"
                  icon={<ChevronLeft />}
                  disabled={page <= 1}
                  onClick={() => setParam({ page: page - 1 <= 1 ? null : String(page - 1) })}
                  aria-label="Previous page"
                >
                  Prev
                </GradientButton>
                <GradientButton
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setParam({ page: String(page + 1) })}
                  aria-label="Next page"
                >
                  Next
                  <ChevronRight />
                </GradientButton>
              </div>
            </nav>
          )}
        </div>
      )}
    </PageWrapper>
  );
}
