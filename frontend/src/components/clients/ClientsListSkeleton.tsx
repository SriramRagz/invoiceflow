import { GlassCard } from '@/components/ui/GlassCard';
import { Skeleton } from '@/components/ui/skeleton';

const ROWS = [0, 1, 2, 3, 4];

/** Loading placeholder matching the responsive clients list. */
export function ClientsListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading clients">
      <GlassCard hoverable={false} className="hidden space-y-4 md:block">
        <Skeleton className="h-4 w-1/3" />
        {ROWS.map((i) => (
          <div key={i} className="grid grid-cols-5 gap-4">
            <Skeleton className="h-5" />
            <Skeleton className="h-5" />
            <Skeleton className="h-5" />
            <Skeleton className="h-5" />
            <Skeleton className="h-5 w-2/3 justify-self-end" />
          </div>
        ))}
      </GlassCard>
      <div className="space-y-3 md:hidden">
        {ROWS.map((i) => (
          <GlassCard key={i} hoverable={false} className="space-y-2 p-4">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
