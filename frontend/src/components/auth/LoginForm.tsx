import { LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AuthErrorAlert } from '@/components/auth/AuthLayout';
import { validateEmail } from '@/components/auth/validation';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GradientButton } from '@/components/ui/GradientButton';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/services/api';

interface LoginErrors {
  email?: string;
  password?: string;
}

export interface LoginFormProps {
  /** Called after a successful login (e.g. to navigate). */
  onSuccess?: () => void;
}

function validate(email: string, password: string): LoginErrors {
  return {
    email: validateEmail(email),
    password: password ? undefined : 'Password is required',
  };
}

/** Email/password sign-in form with inline validation and API error display. */
export function LoginForm({ onSuccess }: LoginFormProps) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const errors = submitted ? validate(email, password) : {};

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setSubmitted(true);
    setApiError(null);
    const current = validate(email, password);
    if (current.email || current.password) return;

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      toast.success('Welcome back!');
      onSuccess?.();
    } catch (err: unknown) {
      const message = getApiErrorMessage(err);
      setApiError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
      <AuthErrorAlert message={apiError} />
      <AnimatedInput
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        placeholder="you@company.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={errors.email}
        disabled={submitting}
        required
      />
      <AnimatedInput
        label="Password"
        type="password"
        name="password"
        autoComplete="current-password"
        placeholder="Your password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        disabled={submitting}
        required
      />
      <GradientButton type="submit" fullWidth size="lg" loading={submitting} icon={<LogIn />}>
        {submitting ? 'Signing in...' : 'Sign in'}
      </GradientButton>
    </form>
  );
}
