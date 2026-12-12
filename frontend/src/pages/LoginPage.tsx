import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthDivider, AuthErrorAlert, AuthLayout } from '@/components/auth/AuthLayout';
import { FullScreenLoader } from '@/components/auth/ProtectedRoute';
import { GoogleLoginButton } from '@/components/auth/GoogleLoginButton';
import { LoginForm } from '@/components/auth/LoginForm';
import { useAuth } from '@/context/AuthContext';

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_state: 'Your Google sign-in session expired or was invalid. Please try again.',
  oauth_failed: 'Google sign-in failed. Please try again or use your email and password.',
};

interface FromLocation {
  pathname: string;
  search?: string;
  hash?: string;
}

function isFromLocation(value: unknown): value is FromLocation {
  return (
    typeof value === 'object' &&
    value !== null &&
    'pathname' in value &&
    typeof (value as { pathname: unknown }).pathname === 'string'
  );
}

/** Where to go after login: the page that bounced us here, or the dashboard. */
function getRedirectPath(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'from' in state) {
    const from: unknown = (state as { from: unknown }).from;
    if (isFromLocation(from) && from.pathname.startsWith('/') && !from.pathname.startsWith('/login')) {
      return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`;
    }
  }
  return '/dashboard';
}

export default function LoginPage() {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const redirectTo = getRedirectPath(location.state);
  const errorCode = searchParams.get('error');
  const oauthError = errorCode
    ? (OAUTH_ERROR_MESSAGES[errorCode] ?? 'Sign-in failed. Please try again.')
    : null;

  if (isLoading) return <FullScreenLoader />;
  if (user) return <Navigate to={redirectTo} replace />;

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to manage your invoices and clients."
      footer={
        <>
          New to InvoiceFlow?{' '}
          <Link to="/register" state={location.state} className="font-semibold text-indigo-600 hover:text-indigo-700">
            Create an account
          </Link>
        </>
      }
    >
      {oauthError && (
        <div className="mb-4">
          <AuthErrorAlert message={oauthError} />
        </div>
      )}
      <LoginForm onSuccess={() => navigate(redirectTo, { replace: true })} />
      <AuthDivider />
      <GoogleLoginButton />
    </AuthLayout>
  );
}
