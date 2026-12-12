import { motion, type Variants } from 'framer-motion';
import { Children, isValidElement, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface AnimatedListProps {
  children: ReactNode;
  className?: string;
  itemClassName?: string;
  /** Delay between items in seconds (default 0.06). */
  stagger?: number;
}

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' } },
};

/** Renders children with a staggered fade-in. Give children stable `key`s. */
export function AnimatedList({ children, className, itemClassName, stagger = 0.06 }: AnimatedListProps) {
  const containerVariants: Variants = {
    hidden: {},
    visible: { transition: { staggerChildren: stagger } },
  };

  return (
    <motion.div initial="hidden" animate="visible" variants={containerVariants} className={className}>
      {Children.toArray(children).map((child, index) => (
        <motion.div
          key={isValidElement(child) && child.key !== null ? child.key : index}
          variants={itemVariants}
          className={cn(itemClassName)}
        >
          {child}
        </motion.div>
      ))}
    </motion.div>
  );
}
