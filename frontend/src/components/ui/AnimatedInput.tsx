import { motion, type HTMLMotionProps } from 'framer-motion';
import { forwardRef, useId } from 'react';
import { cn } from '@/lib/utils';

export interface AnimatedInputProps extends HTMLMotionProps<'input'> {
  label?: string;
  error?: string;
  hint?: string;
  containerClassName?: string;
}

/** Labelled text input with focus animation and inline error/hint text. */
export const AnimatedInput = forwardRef<HTMLInputElement, AnimatedInputProps>(
  ({ label, error, hint, id, className, containerClassName, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

    return (
      <div className={cn('space-y-1.5', containerClassName)}>
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
            {label}
          </label>
        )}
        <motion.input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          whileFocus={{ scale: 1.005 }}
          transition={{ duration: 0.15 }}
          className={cn(
            'h-10 w-full rounded-xl border bg-white/80 px-3.5 text-sm text-slate-900 shadow-sm transition-colors outline-none placeholder:text-slate-400 focus:ring-4 disabled:cursor-not-allowed disabled:opacity-60',
            error
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
              : 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/15',
            className,
          )}
          {...props}
        />
        {error ? (
          <p id={`${inputId}-error`} className="text-sm text-rose-600">
            {error}
          </p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="text-xs text-slate-500">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);

AnimatedInput.displayName = 'AnimatedInput';
