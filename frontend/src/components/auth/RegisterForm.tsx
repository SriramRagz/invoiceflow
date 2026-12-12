import { UserPlus } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AuthErrorAlert } from '@/components/auth/AuthLayout';
import { MIN_PASSWORD_LENGTH, validateEmail, validatePassword } from '@/components/auth/validation';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GradientButton } from '@/components/ui/GradientButton';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/services/api';

interface RegisterValues {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

interface RegisterErrors {
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export interface RegisterFormProps {
  /** Called after the account is created and the user is signed in. */
  onSuccess?: () => void;
}

const INITIAL_VALUES: RegisterValues = { fullName: '', email: '', password: '', confirmPassword: '' };

function validate(values: RegisterValues): RegisterErrors {
  return {
    email: validateEmail(values.email),
    password: validatePassword(values.password),
    confirmPassword: !values.confirmPassword
      ? 'Please confirm your password'
      : values.confirmPassword !== values.password
        ? 'Passwords do not match'
        : undefined,
  };
}

function hasErrors(errors: RegisterErrors): boolean {
  return Boolean(errors.email || errors.password || errors.confirmPassword);
}

/** Sign-up form: creates the account, then signs the user in automatically. */
export function RegisterForm({ onSuccess }: RegisterFormProps) {
  const { register } = useAuth();
  const [values, setValues] = useState<RegisterValues>(INITIAL_VALUES);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const errors = submitted ? validate(values) : {};

  const update =
    (field: keyof RegisterValues) =>
    (event: ChangeEvent<HTMLInputElement>): void => {
      const { value } = event.target;
      setValues((prev) => ({ ...prev, [field]: value }));
    };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setSubmitted(true);
    setApiError(null);
    if (hasErrors(validate(values))) return;

    setSubmitting(true);
    try {
      const fullName = values.fullName.trim();
      await register({
        email: values.email.trim(),
        password: values.password,
        full_name: fullName || null,
      });
      toast.success('Account created. Welcome to InvoiceFlow!');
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
        label="Full name"
        name="full_name"
        autoComplete="name"
        placeholder="Asha Rao (optional)"
        value={values.fullName}
        onChange={update('fullName')}
        disabled={submitting}
      />
      <AnimatedInput
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        placeholder="you@company.com"
        value={values.email}
        onChange={update('email')}
        error={errors.email}
        disabled={submitting}
        required
      />
      <AnimatedInput
        label="Password"
        type="password"
        name="password"
        autoComplete="new-password"
        placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
        value={values.password}
        onChange={update('password')}
        error={errors.password}
        hint={`Use ${MIN_PASSWORD_LENGTH} or more characters.`}
        disabled={submitting}
        required
      />
      <AnimatedInput
        label="Confirm password"
        type="password"
        name="confirm_password"
        autoComplete="new-password"
        placeholder="Repeat your password"
        value={values.confirmPassword}
        onChange={update('confirmPassword')}
        error={errors.confirmPassword}
        disabled={submitting}
        required
      />
      <GradientButton type="submit" fullWidth size="lg" loading={submitting} icon={<UserPlus />}>
        {submitting ? 'Creating account...' : 'Create account'}
      </GradientButton>
    </form>
  );
}
