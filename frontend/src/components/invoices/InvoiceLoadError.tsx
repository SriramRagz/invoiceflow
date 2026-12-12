import { FileQuestion, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

export interface InvoiceLoadErrorProps {
  /** true for 404 / invalid id; false for other failures (shows retry). */
  notFound: boolean;
  message?: string;
  onRetry?: () => void;
}

/** Not-found / load-error state for invoice detail and edit pages. */
export function InvoiceLoadError({ notFound, message, onRetry }: InvoiceLoadErrorProps) {
  const navigate = useNavigate();
  return (
    <GlassCard hoverable={false} className="flex flex-col items-center gap-3 py-12 text-center">
      <div className="rounded-full bg-slate-100 p-3 text-slate-500">
        <FileQuestion className="size-6" aria-hidden="true" />
      </div>
      <h2 className="text-base font-semibold text-slate-900">
        {notFound ? 'Invoice not found' : 'Could not load invoice'}
      </h2>
      <p className="max-w-sm text-sm text-slate-500">
        {notFound ? 'It may have been deleted, or the link is incorrect.' : message}
      </p>
      <div className="flex gap-2">
        {!notFound && onRetry && (
          <GradientButton variant="secondary" icon={<RefreshCw />} onClick={onRetry}>
            Try again
          </GradientButton>
        )}
        <GradientButton onClick={() => navigate('/invoices')}>Back to invoices</GradientButton>
      </div>
    </GlassCard>
  );
}
