import { CheckCircle2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GradientButton } from '@/components/ui/GradientButton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatINR, todayISO } from '@/lib/format';
import type { MarkPaidPayload } from '@/services/invoiceService';
import type { Invoice } from '@/types';

export interface MarkPaidDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: Pick<Invoice, 'invoice_number' | 'total'>;
  /** Should resolve on success; errors are surfaced by the caller. */
  onConfirm: (payload: MarkPaidPayload) => Promise<void>;
  submitting: boolean;
}

const MAX_REFERENCE = 255;

/** Convert a local "YYYY-MM-DD" to an ISO datetime at local noon (avoids timezone day shifts). */
function dateToPaidAt(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).toISOString();
}

interface MarkPaidFormProps {
  invoice: MarkPaidDialogProps['invoice'];
  onConfirm: MarkPaidDialogProps['onConfirm'];
  onCancel: () => void;
  submitting: boolean;
}

function MarkPaidForm({ invoice, onConfirm, onCancel, submitting }: MarkPaidFormProps) {
  const [paidDate, setPaidDate] = useState(todayISO());
  const [reference, setReference] = useState('');
  const [dateError, setDateError] = useState<string | undefined>();
  const today = todayISO();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!paidDate) {
      setDateError('Payment date is required');
      return;
    }
    if (paidDate > today) {
      setDateError('Payment date cannot be in the future');
      return;
    }
    setDateError(undefined);
    const ref = reference.trim();
    await onConfirm({ paid_at: dateToPaidAt(paidDate), ...(ref ? { payment_reference: ref } : {}) });
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
      <AnimatedInput
        label="Payment date"
        type="date"
        value={paidDate}
        max={today}
        onChange={(e) => setPaidDate(e.target.value)}
        error={dateError}
        disabled={submitting}
        required
      />
      <AnimatedInput
        label="Payment reference (optional)"
        placeholder="e.g. UPI ref 412345678901"
        value={reference}
        onChange={(e) => setReference(e.target.value)}
        maxLength={MAX_REFERENCE}
        disabled={submitting}
        hint={`Amount received: ${formatINR(invoice.total)}`}
      />
      <DialogFooter>
        <GradientButton variant="secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </GradientButton>
        <GradientButton type="submit" loading={submitting} icon={<CheckCircle2 />}>
          Mark as paid
        </GradientButton>
      </DialogFooter>
    </form>
  );
}

/** Dialog collecting payment date + reference for a sent invoice. */
export function MarkPaidDialog({ open, onOpenChange, invoice, onConfirm, submitting }: MarkPaidDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark {invoice.invoice_number} as paid</DialogTitle>
          <DialogDescription>Record when the payment arrived and any reference for your books.</DialogDescription>
        </DialogHeader>
        {/* Remounted on each open so fields reset to defaults. */}
        {open && (
          <MarkPaidForm
            invoice={invoice}
            onConfirm={onConfirm}
            onCancel={() => onOpenChange(false)}
            submitting={submitting}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
