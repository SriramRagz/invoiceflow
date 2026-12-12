import { ArrowLeft, UserX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

/** Shown when a client id doesn't exist (or belongs to someone else). */
export function ClientNotFound() {
  const navigate = useNavigate();
  return (
    <GlassCard hoverable={false} className="mx-auto flex max-w-md flex-col items-center gap-3 py-12 text-center">
      <div className="rounded-full bg-slate-100 p-3 text-slate-500">
        <UserX className="size-6" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-semibold text-slate-900">Client not found</h2>
      <p className="text-sm text-slate-500">It may have been deleted, or the link is incorrect.</p>
      <GradientButton variant="secondary" icon={<ArrowLeft />} onClick={() => navigate('/clients')}>
        Back to clients
      </GradientButton>
    </GlassCard>
  );
}
