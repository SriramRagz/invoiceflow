import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

/** Full-screen centered spinner shown while the session is being restored. */
export function FullScreenLoader({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-indigo-50/40">
      <div className="flex flex-col items-center gap-3 text-slate-500" role="status" aria-live="polite">
        <Loader2 className="size-8 animate-spin text-indigo-600" aria-hidden="true" />
        <span className="text-sm">{label}</span>
      </div>
    </div>
  );
}

/**
 * Guards authenticated routes. Used as a layout route in App.tsx (renders <Outlet />)
 * and also accepts children.
 */
export function ProtectedRoute({ children }: { children?: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return children ? <>{children}</> : <Outlet />;
}
