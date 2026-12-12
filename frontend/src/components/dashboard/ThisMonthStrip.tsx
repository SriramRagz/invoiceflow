import { CalendarDays } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { formatINR } from '@/lib/format';

export interface ThisMonthStripProps {
  billed: string;
  paid: string;
}

const monthFormatter = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });

/** "This month" billed vs paid. Values are server-computed strings, display only. */
export function ThisMonthStrip({ billed, paid }: ThisMonthStripProps) {
  return (
    <GlassCard hoverable={false} className="p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
        <CalendarDays className="size-4" aria-hidden="true" />
        This month
        <span className="text-slate-400">· {monthFormatter.format(new Date())}</span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-xs text-slate-500">Billed</dt>
          <dd className="mt-1 text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatINR(billed)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Paid</dt>
          <dd className="mt-1 text-xl font-semibold tracking-tight text-emerald-600 tabular-nums">
            {formatINR(paid)}
          </dd>
        </div>
      </dl>
    </GlassCard>
  );
}
