import { AlertCircle, Clock, IndianRupee, Plus, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardEmpty, DashboardError, DashboardSkeleton } from '@/components/dashboard/DashboardStates';
import { RecentInvoices } from '@/components/dashboard/RecentInvoices';
import { StatCard } from '@/components/dashboard/StatCard';
import { StatusBreakdown } from '@/components/dashboard/StatusBreakdown';
import { ThisMonthStrip } from '@/components/dashboard/ThisMonthStrip';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GradientButton } from '@/components/ui/GradientButton';
import { useAuth } from '@/context/AuthContext';
import { useDashboardSummary, useRecentInvoices } from '@/hooks/useDashboard';
import { formatINR } from '@/lib/format';
import { getApiErrorMessage } from '@/services/api';
import type { DashboardSummary, User } from '@/types';

function greetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function displayName(user: User | null): string {
  const first = user?.full_name?.trim().split(/\s+/)[0];
  if (first) return first;
  return user?.email ?? 'there';
}

function totalInvoiceCount(summary: DashboardSummary): number {
  const c = summary.invoice_counts_by_status;
  return (c.draft ?? 0) + (c.sent ?? 0) + (c.paid ?? 0) + (c.cancelled ?? 0);
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const summaryQuery = useDashboardSummary();
  const recentQuery = useRecentInvoices();

  const greeting = `${greetingForHour(new Date().getHours())}, ${displayName(user)}`;
  const error = summaryQuery.error ?? recentQuery.error;
  const isLoading = summaryQuery.isPending || recentQuery.isPending;
  const isRetrying = summaryQuery.isFetching || recentQuery.isFetching;

  const retry = (): void => {
    if (summaryQuery.isError) void summaryQuery.refetch();
    if (recentQuery.isError) void recentQuery.refetch();
  };

  const summary = summaryQuery.data;
  const recent = recentQuery.data;

  let content: ReactNode;
  if (error) {
    content = <DashboardError message={getApiErrorMessage(error)} onRetry={retry} retrying={isRetrying} />;
  } else if (isLoading || !summary || !recent) {
    content = <DashboardSkeleton />;
  } else if (totalInvoiceCount(summary) === 0 && recent.length === 0) {
    content = <DashboardEmpty />;
  } else {
    const hasOverdue = summary.overdue_count > 0;
    content = (
      <div className="space-y-6">
        <section aria-label="Totals" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard index={0} label="Total billed" value={formatINR(summary.total_billed)} icon={IndianRupee} to="/invoices" tone="indigo" hint="Sent and paid invoices" />
          <StatCard index={1} label="Paid" value={formatINR(summary.total_paid)} icon={Wallet} to="/invoices?status=paid" tone="emerald" hint={`${summary.invoice_counts_by_status.paid ?? 0} paid invoices`} />
          <StatCard index={2} label="Outstanding" value={formatINR(summary.total_outstanding)} icon={Clock} to="/invoices?status=sent" tone="amber" hint={`${summary.invoice_counts_by_status.sent ?? 0} awaiting payment`} />
          <StatCard
            index={3}
            label="Overdue"
            value={formatINR(summary.overdue_amount)}
            icon={AlertCircle}
            to="/invoices?status=overdue"
            tone={hasOverdue ? 'red' : 'slate'}
            hint={`${summary.overdue_count} ${summary.overdue_count === 1 ? 'invoice' : 'invoices'}`}
          />
        </section>

        <section aria-label="This month and status" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ThisMonthStrip billed={summary.this_month_billed} paid={summary.this_month_paid} />
          <StatusBreakdown counts={summary.invoice_counts_by_status} />
        </section>

        <RecentInvoices invoices={recent} />
      </div>
    );
  }

  return (
    <PageWrapper
      title={greeting}
      description="Billed, paid and outstanding at a glance."
      actions={
        <GradientButton onClick={() => navigate('/invoices/new')} icon={<Plus aria-hidden="true" />}>
          New invoice
        </GradientButton>
      }
    >
      {content}
    </PageWrapper>
  );
}
