import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { authService } from '@/services/authService';
import { cn } from '@/lib/utils';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4.5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.6H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.4l4.01-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.97 11.97 0 0 0 12 0 12 12 0 0 0 1.27 6.6l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77z"
      />
    </svg>
  );
}

export interface GoogleLoginButtonProps {
  label?: string;
  className?: string;
}

/**
 * Starts the Google OAuth flow with a full-page navigation to the backend.
 * Disabled (with a hint) when the backend reports Google is not configured.
 */
export function GoogleLoginButton({ label = 'Continue with Google', className }: GoogleLoginButtonProps) {
  const [redirecting, setRedirecting] = useState(false);
  const { data, isPending, isError } = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: authService.getProviders,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const enabled = data?.google === true;
  const disabled = isPending || !enabled || redirecting;
  const hint = isError
    ? 'Could not check Google sign-in availability'
    : !isPending && !enabled
      ? 'Google sign-in not configured'
      : null;

  const handleClick = (): void => {
    if (disabled) return;
    setRedirecting(true);
    window.location.assign(authService.googleLoginUrl());
  };

  return (
    <div className={cn('space-y-1.5', className)}>
      <motion.button
        type="button"
        onClick={handleClick}
        disabled={disabled}
        title={hint ?? undefined}
        aria-describedby={hint ? 'google-login-hint' : undefined}
        whileHover={disabled ? undefined : { scale: 1.02, y: -1 }}
        whileTap={disabled ? undefined : { scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-colors outline-none hover:border-indigo-200 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending || redirecting ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <GoogleIcon />
        )}
        {label}
      </motion.button>
      {hint && (
        <p id="google-login-hint" className="text-center text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}
