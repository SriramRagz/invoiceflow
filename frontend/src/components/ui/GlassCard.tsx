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
export function GlassCard({ children, className, hoverable = true, ...props }: GlassCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      whileHover={hoverable ? { y: -4 } : undefined}
      className={cn(
        'rounded-2xl border border-white/60 bg-white/70 p-6 shadow-lg shadow-indigo-500/5 backdrop-blur-xl transition-shadow',
        hoverable && 'hover:shadow-xl hover:shadow-indigo-500/10',
        className,
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}
