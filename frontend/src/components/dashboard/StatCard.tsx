import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import { cn } from '@/lib/utils';

export type StatCardTone = 'indigo' | 'emerald' | 'amber' | 'red' | 'slate';

export interface StatCardProps {
  label: string;
  /** Already-formatted value (e.g. via formatINR). */
  value: string;
  icon: LucideIcon;
  to: string;
  tone?: StatCardTone;
  hint?: string;
  /** Entrance order, used for the staggered fade-in. */
  index?: number;
}

const toneClasses: Record<StatCardTone, { icon: string; ring: string; value: string }> = {
  indigo: { icon: 'bg-indigo-100 text-indigo-600', ring: '', value: 'text-slate-900' },
  emerald: { icon: 'bg-emerald-100 text-emerald-600', ring: '', value: 'text-slate-900' },
  amber: { icon: 'bg-amber-100 text-amber-600', ring: '', value: 'text-slate-900' },
  red: { icon: 'bg-red-100 text-red-600', ring: 'border-red-200 bg-red-50/70', value: 'text-red-700' },
  slate: { icon: 'bg-slate-100 text-slate-500', ring: '', value: 'text-slate-900' },
};

/** Clickable KPI tile linking to the matching filtered invoices list. */
export function StatCard({ label, value, icon: Icon, to, tone = 'indigo', hint, index = 0 }: StatCardProps) {
  const styles = toneClasses[tone];

  return (
    <Link
      to={to}
      className="group block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
      aria-label={`${label}: ${value}${hint ? `, ${hint}` : ''}`}
    >
      <GlassCard
        transition={{ duration: 0.3, ease: 'easeOut', delay: index * 0.07 }}
        whileTap={{ scale: 0.98 }}
        className={cn('h-full p-5', styles.ring)}
      >
        <div className="flex items-start justify-between gap-3">
          <span className={cn('flex size-10 items-center justify-center rounded-xl', styles.icon)}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <ArrowUpRight
            className="size-4 text-slate-300 transition-colors group-hover:text-indigo-500"
            aria-hidden="true"
          />
        </div>
        <p className="mt-4 text-sm font-medium text-slate-500">{label}</p>
        <p className={cn('mt-1 truncate text-2xl font-semibold tracking-tight tabular-nums', styles.value)}>
          {value}
        </p>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </GlassCard>
    </Link>
  );
}
