import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface PageWrapperProps {
  children?: ReactNode;
  /** Optional page heading rendered above the content. */
  title?: string;
  description?: string;
  /** Right-aligned header content, e.g. a "New invoice" button. */
  actions?: ReactNode;
  className?: string;
}

/** Fades every page in and renders a consistent page header. */
export function PageWrapper({ children, title, description, actions, className }: PageWrapperProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className={cn('w-full', className)}
    >
      {(title || actions) && (
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {title && <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[1.75rem]">{title}</h1>}
            {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </motion.div>
  );
}
