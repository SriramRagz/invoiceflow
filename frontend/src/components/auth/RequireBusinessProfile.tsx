import { useEffect, type ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { getApiErrorMessage } from '@/services/api';

function ProfileSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <Skeleton className="h-8 w-48 rounded-lg" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

/**
 * Redirects to /settings (onboarding) until the user has a business profile.
 * Used as a layout route in App.tsx; also accepts children.
 */
export function RequireBusinessProfile({ children }: { children?: ReactNode }) {
  // Shares the ['settings'] cache entry with the Settings page; resolves to null on 404.
  const { data, error, isPending, isError } = useBusinessProfile();

  const missingProfile = !isPending && !isError && data === null;
  const otherError = isError;

  useEffect(() => {
    if (otherError) {
      toast.error(`Could not load business settings: ${getApiErrorMessage(error)}`, {
        id: 'settings-load-error',
      });
    }
  }, [otherError, error]);

  if (isPending) return <ProfileSkeleton />;
  if (missingProfile) return <Navigate to="/settings?onboarding=1" replace />;
  return children ? <>{children}</> : <Outlet />;
}
