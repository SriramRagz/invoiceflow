import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GradientButton } from '@/components/ui/GradientButton';

export interface ClientsPaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

/** Previous/next pagination with a "showing x–y of z" summary. */
export function ClientsPagination({ page, pageSize, total, onPageChange, disabled }: ClientsPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="text-sm text-slate-500">
        Showing <span className="font-medium text-slate-700">{from}</span>–
        <span className="font-medium text-slate-700">{to}</span> of{' '}
        <span className="font-medium text-slate-700">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        <GradientButton
          variant="secondary"
          size="sm"
          icon={<ChevronLeft />}
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </GradientButton>
        <span className="text-sm text-slate-600">
          Page {page} of {totalPages}
        </span>
        <GradientButton
          variant="secondary"
          size="sm"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight />
        </GradientButton>
      </div>
    </nav>
  );
}
