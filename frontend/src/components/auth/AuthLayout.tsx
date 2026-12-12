import { Receipt } from 'lucide-react';
import type { ReactNode } from 'react';
import { MeshBackground } from '@/components/layout/MeshBackground';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GlassCard } from '@/components/ui/GlassCard';

export interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/** Shared shell for the public auth pages: mesh background, logo, glass card. */
export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <MeshBackground />
      <PageWrapper className="max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
            <Receipt className="size-6" aria-hidden="true" />
          </span>
          <span className="text-xl font-semibold tracking-tight text-slate-900">InvoiceFlow</span>
        </div>
        <GlassCard hoverable={false} className="p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </GlassCard>
        {footer && <div className="mt-6 text-center text-sm text-slate-600">{footer}</div>}
      </PageWrapper>
    </div>
  );
}

/** Inline error banner used by the auth forms. */
export function AuthErrorAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
      {message}
    </div>
  );
}

/** "or" separator between password and Google sign-in. */
export function AuthDivider() {
  return (
    <div className="my-6 flex items-center gap-3 text-xs tracking-wide text-slate-400 uppercase">
      <span className="h-px flex-1 bg-slate-200" />
      or
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}
