import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { StatusBadge } from '@/components/invoices/StatusBadge';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { GlassCard } from '@/components/ui/GlassCard';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDate, formatINR } from '@/lib/format';
import type { Invoice } from '@/types';

export interface InvoicesTableProps {
  invoices: Invoice[];
}

function clientLabel(invoice: Invoice): string {
  return invoice.client.company ? `${invoice.client.name} (${invoice.client.company})` : invoice.client.name;
}

/** Desktop table + mobile cards for a page of invoices. */
export function InvoicesTable({ invoices }: InvoicesTableProps) {
  const navigate = useNavigate();

  return (
    <>
      <GlassCard hoverable={false} className="hidden p-0 md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Number</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Issue date</TableHead>
              <TableHead>Due date</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="pr-6">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.map((invoice, index) => (
              <motion.tr
                key={invoice.id}
                data-slot="table-row"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03, duration: 0.2 }}
                onClick={() => navigate(`/invoices/${invoice.id}`)}
                className="cursor-pointer border-b transition-colors hover:bg-indigo-50/50"
              >
                <TableCell className="pl-6 font-medium">
                  <Link
                    to={`/invoices/${invoice.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="text-indigo-700 hover:underline focus-visible:underline focus-visible:outline-none"
                  >
                    {invoice.invoice_number}
                  </Link>
                </TableCell>
                <TableCell className="max-w-56 truncate">{clientLabel(invoice)}</TableCell>
                <TableCell>{formatDate(invoice.issue_date)}</TableCell>
                <TableCell className={invoice.is_overdue ? 'font-medium text-red-600' : undefined}>
                  {formatDate(invoice.due_date)}
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatINR(invoice.total)}</TableCell>
                <TableCell className="pr-6">
                  <StatusBadge status={invoice.status} isOverdue={invoice.is_overdue} />
                </TableCell>
              </motion.tr>
            ))}
          </TableBody>
        </Table>
      </GlassCard>

      <AnimatedList className="space-y-3 md:hidden">
        {invoices.map((invoice) => (
          <Link
            key={invoice.id}
            to={`/invoices/${invoice.id}`}
            className="block rounded-2xl focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            aria-label={`Invoice ${invoice.invoice_number} for ${invoice.client.name}`}
          >
            <GlassCard className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{invoice.invoice_number}</p>
                  <p className="truncate text-sm text-slate-600">{clientLabel(invoice)}</p>
                </div>
                <StatusBadge status={invoice.status} isOverdue={invoice.is_overdue} />
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div className="text-xs text-slate-500">
                  <p>Issued {formatDate(invoice.issue_date)}</p>
                  <p className={invoice.is_overdue ? 'font-medium text-red-600' : undefined}>
                    Due {formatDate(invoice.due_date)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-base font-semibold text-slate-900 tabular-nums">{formatINR(invoice.total)}</span>
                  <ChevronRight className="size-4 text-slate-400" aria-hidden="true" />
                </div>
              </div>
            </GlassCard>
          </Link>
        ))}
      </AnimatedList>
    </>
  );
}
