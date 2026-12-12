import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from '@/components/invoices/StatusBadge';

describe('StatusBadge', () => {
  it('renders the status label', () => {
    render(<StatusBadge status="paid" />);
    expect(screen.getByText('Paid')).toBeInTheDocument();
  });

  it('shows Overdue for a sent invoice past its due date', () => {
    render(<StatusBadge status="sent" isOverdue />);
    const badge = screen.getByText('Overdue');
    expect(badge).toHaveAttribute('data-status', 'overdue');
  });

  it('ignores isOverdue for non-sent invoices', () => {
    render(<StatusBadge status="paid" isOverdue />);
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
  });
});
