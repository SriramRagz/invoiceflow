import { useMutation } from '@tanstack/react-query';
import { Mail, Save, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { Badge } from '@/components/ui/badge';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { useAuth } from '@/context/AuthContext';
import { formatDate } from '@/lib/format';
import { getApiErrorMessage } from '@/services/api';
import { authService } from '@/services/authService';
import type { User } from '@/types';

const MAX_NAME_LENGTH = 255;

function providerLabel(provider: string | null): string {
  if (provider === 'google') return 'Google';
  if (!provider) return 'Email & password';
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}

function Avatar({ user }: { user: User }) {
  const initial = (user.full_name || user.email).charAt(0).toUpperCase();
  if (user.avatar_url) {
    return (
      <img
        src={user.avatar_url}
        alt={user.full_name ?? user.email}
        referrerPolicy="no-referrer"
        className="size-20 rounded-full object-cover shadow-md ring-4 ring-white"
      />
    );
  }
  return (
    <span className="flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-2xl font-semibold text-white shadow-md ring-4 ring-white">
      {initial}
    </span>
  );
}

function ProfileForm({ user }: { user: User }) {
  const { refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user.full_name ?? '');

  const trimmed = fullName.trim();
  const error = trimmed.length > MAX_NAME_LENGTH ? `Name must be at most ${MAX_NAME_LENGTH} characters` : undefined;
  const unchanged = trimmed === (user.full_name ?? '');

  const mutation = useMutation({
    mutationFn: (name: string | null) => authService.updateMe({ full_name: name }),
    onSuccess: async () => {
      toast.success('Profile updated');
      try {
        await refreshUser();
      } catch (err: unknown) {
        toast.error(getApiErrorMessage(err));
      }
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err));
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (error || unchanged) return;
    mutation.mutate(trimmed || null);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <AnimatedInput
        label="Full name"
        name="full_name"
        autoComplete="name"
        placeholder="Your name"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        error={error}
        disabled={mutation.isPending}
      />
      <AnimatedInput
        label="Email"
        type="email"
        value={user.email}
        disabled
        readOnly
        hint="Email cannot be changed."
      />
      {mutation.isError && (
        <p role="alert" className="text-sm text-rose-600">
          {getApiErrorMessage(mutation.error)}
        </p>
      )}
      <div className="flex justify-end">
        <GradientButton type="submit" loading={mutation.isPending} disabled={unchanged || Boolean(error)} icon={<Save />}>
          Save changes
        </GradientButton>
      </div>
    </form>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();

  return (
    <PageWrapper title="Profile" description="Your account details.">
      {user && (
        <div className="grid gap-6 lg:grid-cols-3">
          <GlassCard hoverable={false} className="flex flex-col items-center gap-3 text-center lg:col-span-1">
            <Avatar user={user} />
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-slate-900">{user.full_name ?? 'Unnamed user'}</p>
              <p className="flex items-center justify-center gap-1.5 truncate text-sm text-slate-500">
                <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                {user.email}
              </p>
            </div>
            <Badge variant="secondary" className="gap-1">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {providerLabel(user.oauth_provider)}
            </Badge>
            <p className="text-xs text-slate-400">Member since {formatDate(user.created_at)}</p>
          </GlassCard>

          <GlassCard hoverable={false} className="lg:col-span-2">
            <h2 className="text-lg font-semibold text-slate-900">Personal information</h2>
            <p className="mt-1 mb-5 text-sm text-slate-500">Update the name shown across InvoiceFlow.</p>
            <ProfileForm key={user.full_name ?? ''} user={user} />
          </GlassCard>
        </div>
      )}
    </PageWrapper>
  );
}
