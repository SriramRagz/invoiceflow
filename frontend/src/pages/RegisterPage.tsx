import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AuthDivider, AuthLayout } from '@/components/auth/AuthLayout';
import { FullScreenLoader } from '@/components/auth/ProtectedRoute';
import { GoogleLoginButton } from '@/components/auth/GoogleLoginButton';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { useAuth } from '@/context/AuthContext';

export default function RegisterPage() {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();

  if (isLoading) return <FullScreenLoader />;
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start sending GST invoices in minutes."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Sign in
          </Link>
        </>
      }
    >
      <RegisterForm onSuccess={() => navigate('/dashboard', { replace: true })} />
      <AuthDivider />
      <GoogleLoginButton label="Sign up with Google" />
    </AuthLayout>
  );
}
