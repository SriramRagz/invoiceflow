import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import { cn } from '@/lib/utils';
import type { DashboardSummary, InvoiceStatus } from '@/types';

type DisplayStatus = InvoiceStatus | 'overdue';

export interface StatusBreakdownProps {
  counts: DashboardSummary['invoice_counts_by_status'];
}

const STATUS_META: Record<DisplayStatus, { label: string; dot: string; bar: string }> = {
  draft: { label: 'Draft', dot: 'bg-slate-400', bar: 'bg-slate-300' },
  sent: { label: 'Sent', dot: 'bg-blue-500', bar: 'bg-blue-500' },
  overdue: { label: 'Overdue', dot: 'bg-red-500', bar: 'bg-red-500' },
  paid: { label: 'Paid', dot: 'bg-emerald-500', bar: 'bg-emerald-500' },
  cancelled: { label: 'Cancelled', dot: 'bg-slate-200', bar: 'bg-slate-200' },
};

/** The four mutually exclusive stored statuses (overdue is a subset of sent). */
const BAR_STATUSES: InvoiceStatus[] = ['paid', 'sent', 'draft', 'cancelled'];
const LEGEND_STATUSES: DisplayStatus[] = ['draft', 'sent', 'overdue', 'paid', 'cancelled'];

/**
 * Static width classes in 5% steps so Tailwind can generate them (no inline styles).
 * The bar is therefore approximate; exact counts are shown in the legend.
 */
const WIDTH_CLASSES = [
  'w-0', 'w-[5%]', 'w-[10%]', 'w-[15%]', 'w-[20%]', 'w-[25%]', 'w-[30%]', 'w-[35%]', 'w-[40%]', 'w-[45%]',
  'w-[50%]', 'w-[55%]', 'w-[60%]', 'w-[65%]', 'w-[70%]', 'w-[75%]', 'w-[80%]', 'w-[85%]', 'w-[90%]',
  'w-[95%]', 'w-full',
] as const;

function widthClass(count: number, total: number): string {
  if (total <= 0 || count <= 0) return WIDTH_CLASSES[0];
  // Integer counts (not money): any non-zero status gets at least one step so it stays visible.
  const step = Math.max(1, Math.round((count / total) * 20));
  return WIDTH_CLASSES[Math.min(step, 20)];
}

/** Compact invoice-count breakdown: approximate proportional bar plus exact counts. */
export function StatusBreakdown({ counts }: StatusBreakdownProps) {
  const total = BAR_STATUSES.reduce((sum, status) => sum + (counts[status] ?? 0), 0);

  return (
    <GlassCard hoverable={false} className="p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-500">Invoices by status</h2>
        <span className="text-xs text-slate-400">
          {total} {total === 1 ? 'invoice' : 'invoices'}
        </span>
      </div>

      <div
        className="mt-4 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100"
        role="img"
        aria-label={BAR_STATUSES.map((s) => `${STATUS_META[s].label} ${counts[s] ?? 0}`).join(', ')}
      >
        {BAR_STATUSES.filter((s) => (counts[s] ?? 0) > 0).map((status, i) => (
          <motion.span
            key={status}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.4, ease: 'easeOut', delay: 0.1 + i * 0.05 }}
            className={cn('h-full shrink-0 origin-left', STATUS_META[status].bar, widthClass(counts[status] ?? 0, total))}
          />
        ))}
      </div>

      <ul className="mt-4 flex flex-wrap gap-2">
        {LEGEND_STATUSES.map((status) => (
          <li key={status}>
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
              <Link
                to={`/invoices?status=${status}`}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-700',
                  status === 'overdue' && (counts.overdue ?? 0) > 0 && 'border-red-200 bg-red-50 text-red-700',
                )}
              >
                <span className={cn('size-2 rounded-full', STATUS_META[status].dot)} aria-hidden="true" />
                {STATUS_META[status].label}
                <span className="tabular-nums text-slate-900">{counts[status] ?? 0}</span>
              </Link>
            </motion.div>
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}
