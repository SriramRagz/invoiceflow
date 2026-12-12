import { GlassCard } from '@/components/ui/GlassCard';
import { Skeleton } from '@/components/ui/skeleton';

/** Loading placeholder matching the InvoiceForm layout. */
export function InvoiceFormSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-3" aria-busy="true" aria-label="Loading invoice form">
      <div className="space-y-6 lg:col-span-2">
        <GlassCard hoverable={false} className="space-y-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-10 w-full" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </GlassCard>
        <GlassCard hoverable={false} className="space-y-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-28 w-full" />
        </GlassCard>
      </div>
      <GlassCard hoverable={false} className="h-fit space-y-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-10 w-full" />
      </GlassCard>
    </div>
  );
}
