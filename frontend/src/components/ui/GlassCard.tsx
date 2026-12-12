import { motion, type HTMLMotionProps } from 'framer-motion';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface GlassCardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: ReactNode;
  className?: string;
  /** Lift on hover (default true). Disable for large containers such as forms. */
  hoverable?: boolean;
}

/** Frosted-glass card with fade-in and hover elevation. */
export function GlassCard({ children, className, hoverable = false, ...props }: GlassCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      whileHover={hoverable ? { y: -2 } : undefined}
      className={cn(
        'rounded-xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.06)] transition-shadow',
        hoverable && 'hover:shadow-[0_4px_16px_rgba(15,23,42,0.08)]',
        className,
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}
