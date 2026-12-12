import { Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/services/api';

const FAILURE_PATH = '/login?error=oauth_failed';

/** Landing page for the Google OAuth redirect: `#access_token=..&refresh_token=..`. */
export default function AuthCallbackPage() {
  const { setTokens } = useAuth();
  const navigate = useNavigate();
  const handled = useRef(false);

  useEffect(() => {
    // Guard against StrictMode double-invocation: tokens are single-use.
    if (handled.current) return;
    handled.current = true;

    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');

    // Never leave tokens in the address bar or browser history.
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);

    if (!accessToken || !refreshToken) {
      navigate(FAILURE_PATH, { replace: true });
      return;
    }

    setTokens({ access_token: accessToken, refresh_token: refreshToken })
      .then(() => {
        toast.success('Signed in with Google');
        navigate('/dashboard', { replace: true });
      })
      .catch((err: unknown) => {
        toast.error(getApiErrorMessage(err));
        navigate(FAILURE_PATH, { replace: true });
      });
  }, [navigate, setTokens]);

  return (
    <AuthLayout title="Signing you in" subtitle="Completing Google sign-in...">
      <div className="flex justify-center py-4" role="status" aria-live="polite">
        <Loader2 className="size-8 animate-spin text-indigo-600" aria-hidden="true" />
      </div>
    </AuthLayout>
  );
}
