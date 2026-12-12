import { motion } from 'framer-motion';
import { AlertTriangle, FilePlus2, RefreshCw, Sparkles, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Skeleton } from '@/components/ui/skeleton';

/** Placeholder layout matching the loaded dashboard. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-white/60 bg-white/70 p-5 shadow-lg shadow-indigo-500/5">
            <Skeleton className="size-10 rounded-xl" />
            <Skeleton className="mt-4 h-4 w-24" />
            <Skeleton className="mt-2 h-7 w-32" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-2xl border border-white/60 bg-white/70 p-5 shadow-lg shadow-indigo-500/5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-4 h-7 w-full" />
          </div>
        ))}
      </div>
      <div className="space-y-3 rounded-2xl border border-white/60 bg-white/70 p-5 shadow-lg shadow-indigo-500/5">
        <Skeleton className="h-5 w-36" />
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    </div>
  );
}

export interface DashboardErrorProps {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}

export function DashboardError({ message, onRetry, retrying = false }: DashboardErrorProps) {
  return (
    <GlassCard hoverable={false} className="flex flex-col items-center gap-3 py-10 text-center" role="alert">
      <span className="flex size-12 items-center justify-center rounded-full bg-red-100 text-red-600">
        <AlertTriangle className="size-6" aria-hidden="true" />
      </span>
      <div>
        <p className="font-semibold text-slate-900">Couldn't load your dashboard</p>
        <p className="mt-1 text-sm text-slate-500">{message}</p>
      </div>
      <GradientButton
        variant="secondary"
        onClick={onRetry}
        loading={retrying}
        icon={<RefreshCw aria-hidden="true" />}
      >
        Try again
      </GradientButton>
    </GlassCard>
  );
}

/** First-run state for users with no invoices yet. */
export function DashboardEmpty() {
  const navigate = useNavigate();

  return (
    <GlassCard hoverable={false} className="flex flex-col items-center gap-4 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/30">
        <Sparkles className="size-7" aria-hidden="true" />
      </span>
      <div className="max-w-md">
        <h2 className="text-lg font-semibold text-slate-900">Welcome to InvoiceFlow</h2>
        <p className="mt-1 text-sm text-slate-500">
          Create your first GST-ready invoice and your billed, paid and outstanding totals will show up here.
        </p>
      </div>
      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <GradientButton size="lg" onClick={() => navigate('/invoices/new')} icon={<FilePlus2 aria-hidden="true" />}>
          Create your first invoice
        </GradientButton>
        <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}>
          <Link
            to="/clients/new"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700"
          >
            <UserPlus className="size-4" aria-hidden="true" />
            Add a client
          </Link>
        </motion.div>
      </div>
    </GlassCard>
  );
}
