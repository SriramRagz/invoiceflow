import { SearchX, UserPlus, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

export interface ClientsEmptyStateProps {
  /** Active search term; when set, renders the "no results" variant. */
  search?: string;
  onClearSearch?: () => void;
}

/** Friendly empty state for the clients list ("no clients yet" or "no results"). */
export function ClientsEmptyState({ search, onClearSearch }: ClientsEmptyStateProps) {
  const navigate = useNavigate();

  if (search) {
    return (
      <GlassCard hoverable={false} className="flex flex-col items-center gap-3 py-12 text-center">
        <div className="rounded-full bg-slate-100 p-3 text-slate-500">
          <SearchX className="size-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">No matching clients</h2>
        <p className="max-w-sm text-sm text-slate-500">
          Nothing matches &ldquo;{search}&rdquo;. Try a different name, company or email.
        </p>
        {onClearSearch && (
          <GradientButton variant="secondary" onClick={onClearSearch}>
            Clear search
          </GradientButton>
        )}
      </GlassCard>
    );
  }

  return (
    <GlassCard hoverable={false} className="flex flex-col items-center gap-3 py-12 text-center">
      <div className="rounded-full bg-indigo-50 p-3 text-indigo-600">
        <Users className="size-6" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-semibold text-slate-900">No clients yet</h2>
      <p className="max-w-sm text-sm text-slate-500">
        Add the people and companies you bill. You&rsquo;ll pick them when creating invoices.
      </p>
      <GradientButton icon={<UserPlus />} onClick={() => navigate('/clients/new')}>
        Add your first client
      </GradientButton>
    </GlassCard>
  );
}
