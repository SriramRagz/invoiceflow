import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { InvoiceStatus } from '@/types';

type DisplayStatus = InvoiceStatus | 'overdue';

const STATUS_STYLES: Record<DisplayStatus, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'border-slate-200 bg-slate-100 text-slate-700' },
  sent: { label: 'Sent', className: 'border-blue-200 bg-blue-50 text-blue-700' },
  overdue: { label: 'Overdue', className: 'border-red-200 bg-red-50 text-red-700' },
  paid: { label: 'Paid', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  cancelled: { label: 'Cancelled', className: 'border-slate-200 bg-transparent text-slate-400 line-through' },
};

export interface StatusBadgeProps {
  status: InvoiceStatus;
  /** From the API's `is_overdue`; only meaningful for `sent` invoices. */
  isOverdue?: boolean;
  className?: string;
}

/** Shared invoice status pill: draft gray, sent blue, overdue red, paid green, cancelled muted. */
export function StatusBadge({ status, isOverdue = false, className }: StatusBadgeProps) {
  const display: DisplayStatus = isOverdue && status === 'sent' ? 'overdue' : status;
  const { label, className: styleClass } = STATUS_STYLES[display];

  return (
    <Badge variant="outline" data-status={display} className={cn('font-medium', styleClass, className)}>
      {label}
    </Badge>
  );
}
