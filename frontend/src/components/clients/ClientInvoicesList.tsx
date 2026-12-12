import { AlertCircle, ChevronRight, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/invoices/StatusBadge';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Skeleton } from '@/components/ui/skeleton';
import { useClientInvoices } from '@/hooks/useClients';
import { formatDate, formatINR } from '@/lib/format';
import { getApiErrorMessage } from '@/services/api';

export interface ClientInvoicesListProps {
  clientId: number;
}

/** This client's invoices, each linking to /invoices/:id. */
export function ClientInvoicesList({ clientId }: ClientInvoicesListProps) {
  const { data, isPending, isError, error, refetch } = useClientInvoices(clientId);

  return (
    <GlassCard hoverable={false} className="p-0">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
        <h2 className="text-base font-semibold text-slate-900">Invoices</h2>
        {data && data.total > data.items.length && (
          <span className="text-xs text-slate-500">
            Showing latest {data.items.length} of {data.total}
          </span>
        )}
      </div>

      {isPending ? (
        <div className="space-y-3 p-6" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center gap-3 p-8 text-center">
          <AlertCircle className="size-5 text-rose-500" aria-hidden="true" />
          <p className="text-sm text-slate-600">{getApiErrorMessage(error)}</p>
          <GradientButton variant="secondary" size="sm" onClick={() => void refetch()}>
            Try again
          </GradientButton>
        </div>
      ) : data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 p-10 text-center">
          <FileText className="size-6 text-slate-400" aria-hidden="true" />
          <p className="text-sm text-slate-500">No invoices for this client yet.</p>
        </div>
      ) : (
        <AnimatedList className="divide-y divide-slate-100">
          {data.items.map((invoice) => (
            <Link
              key={invoice.id}
              to={`/invoices/${invoice.id}`}
              className="group flex items-center gap-4 px-6 py-3.5 transition-colors hover:bg-indigo-50/60 focus-visible:bg-indigo-50/60 focus-visible:outline-none"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-sm font-medium text-slate-900">{invoice.invoice_number}</p>
                <p className="text-xs text-slate-500">
                  Issued {formatDate(invoice.issue_date)} · Due {formatDate(invoice.due_date)}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
                <span className="text-sm font-semibold text-slate-900 tabular-nums">{formatINR(invoice.total)}</span>
                <StatusBadge status={invoice.status} isOverdue={invoice.is_overdue} />
              </div>
              <ChevronRight
                className="size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500"
                aria-hidden="true"
              />
            </Link>
          ))}
        </AnimatedList>
      )}
    </GlassCard>
  );
}
