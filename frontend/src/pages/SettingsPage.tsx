import { motion } from 'framer-motion';
import { AlertCircle, RefreshCw, Sparkles } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { BusinessProfileForm } from '@/components/settings/BusinessProfileForm';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Skeleton } from '@/components/ui/skeleton';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { getApiErrorMessage } from '@/services/api';
import type { BusinessProfile } from '@/types';

function OnboardingBanner() {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="mb-6 flex items-start gap-3 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-violet-50 px-5 py-4"
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
        <Sparkles className="size-4" aria-hidden="true" />
      </div>
      <div>
        <p className="font-semibold text-slate-900">Welcome to InvoiceFlow!</p>
        <p className="text-sm text-slate-600">Set up your business details. These appear on every invoice.</p>
      </div>
    </motion.div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading business settings">
      {[0, 1, 2].map((card) => (
        <GlassCard key={card} hoverable={false}>
          <div className="mb-5 flex items-center gap-3">
            <Skeleton className="size-9 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-56" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((field) => (
              <div key={field} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
            ))}
          </div>
        </GlassCard>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: profile, isPending, isError, error, refetch, isRefetching } = useBusinessProfile();

  const hasNoProfile = !isPending && !isError && profile === null;
  const isOnboarding = searchParams.get('onboarding') === '1' || hasNoProfile;

  const handleSaved = (_saved: BusinessProfile) => {
    if (isOnboarding) {
      toast.success("Business profile saved. You're all set!");
      navigate('/dashboard', { replace: true });
    } else {
      toast.success('Settings saved');
    }
  };

  const handleRetry = () => {
    refetch().catch((err: unknown) => toast.error(getApiErrorMessage(err)));
  };

  return (
    <PageWrapper title="Business settings" description="Your business profile appears on every invoice.">
      {isOnboarding && <OnboardingBanner />}

      {isPending ? (
        <SettingsSkeleton />
      ) : isError ? (
        <GlassCard hoverable={false} className="flex flex-col items-center gap-4 py-10 text-center">
          <AlertCircle className="size-8 text-rose-500" aria-hidden="true" />
          <div>
            <p className="font-semibold text-slate-900">Couldn't load your business settings</p>
            <p className="mt-1 text-sm text-slate-500">{getApiErrorMessage(error)}</p>
          </div>
          <GradientButton
            variant="secondary"
            onClick={handleRetry}
            loading={isRefetching}
            icon={<RefreshCw />}
          >
            Try again
          </GradientButton>
        </GlassCard>
      ) : (
        <BusinessProfileForm key={profile?.id ?? 'new'} profile={profile} onSaved={handleSaved} />
      )}
    </PageWrapper>
  );
}
