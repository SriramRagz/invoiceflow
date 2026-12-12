import { motion } from 'framer-motion';
import { ArrowRight, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/invoices/StatusBadge';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { GlassCard } from '@/components/ui/GlassCard';
import { formatDate, formatINR } from '@/lib/format';
import type { Invoice } from '@/types';

export interface RecentInvoicesProps {
  invoices: Invoice[];
}

/** The latest invoices, each linking to its detail page. */
export function RecentInvoices({ invoices }: RecentInvoicesProps) {
  return (
    <GlassCard hoverable={false} className="p-0">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
        <h2 className="text-base font-semibold text-slate-900">Recent invoices</h2>
        <motion.div whileHover={{ x: 2 }} whileTap={{ scale: 0.97 }}>
          <Link
            to="/invoices"
            className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-700"
          >
            View all
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </motion.div>
      </div>

      {invoices.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-500">No invoices yet.</p>
      ) : (
        <AnimatedList className="divide-y divide-slate-100">
          {invoices.map((invoice) => (
            <motion.div key={invoice.id} whileHover={{ x: 4 }} whileTap={{ scale: 0.99 }}>
              <Link
                to={`/invoices/${invoice.id}`}
                className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-indigo-50/50 focus-visible:bg-indigo-50/50 focus-visible:outline-none"
              >
                <span className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 sm:flex">
                  <FileText className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{invoice.invoice_number}</p>
                  <p className="truncate text-xs text-slate-500">
                    {invoice.client.name}
                    <span className="text-slate-300"> · </span>
                    {formatDate(invoice.issue_date)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <span className="text-sm font-semibold text-slate-900 tabular-nums">{formatINR(invoice.total)}</span>
                  <StatusBadge status={invoice.status} isOverdue={invoice.is_overdue} />
                </div>
              </Link>
            </motion.div>
          ))}
        </AnimatedList>
      )}
    </GlassCard>
  );
}
