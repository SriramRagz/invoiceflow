import { Ban, CheckCircle2, Download, Pencil, Send, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { MarkPaidDialog } from '@/components/invoices/MarkPaidDialog';
import { GradientButton } from '@/components/ui/GradientButton';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useCancelInvoice,
  useDeleteInvoice,
  useDownloadInvoicePdf,
  useMarkInvoicePaid,
  useSendInvoice,
} from '@/hooks/useInvoices';
import { formatINR } from '@/lib/format';
import { getApiErrorMessage } from '@/services/api';
import type { MarkPaidPayload } from '@/services/invoiceService';
import type { InvoiceDetail } from '@/types';

export interface InvoiceActionsProps {
  invoice: InvoiceDetail;
}

type OpenDialog = 'send' | 'delete' | 'cancel' | 'paid' | null;

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  pending: boolean;
}

/** Destructive confirmation that stays open (with spinner) until the request settles. */
function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm, pending }: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <GradientButton variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
            Keep invoice
          </GradientButton>
          <GradientButton variant="danger" onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </GradientButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Status-dependent actions for the invoice detail page. */
export function InvoiceActions({ invoice }: InvoiceActionsProps) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const sendInvoice = useSendInvoice();
  const markPaid = useMarkInvoicePaid();
  const cancelInvoice = useCancelInvoice();
  const deleteInvoice = useDeleteInvoice();
  const downloadPdf = useDownloadInvoicePdf();

  const clientEmail = invoice.client.email;
  const closeDialog = () => setDialog(null);

  const handleSend = async () => {
    try {
      const updated = await sendInvoice.mutateAsync(invoice.id);
      toast.success(`Invoice ${updated.invoice_number} sent to ${clientEmail ?? 'the client'}`);
      closeDialog();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleMarkPaid = async (payload: MarkPaidPayload) => {
    try {
      const updated = await markPaid.mutateAsync({ id: invoice.id, payload });
      toast.success(`Invoice ${updated.invoice_number} marked as paid`);
      closeDialog();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleCancel = async () => {
    try {
      const updated = await cancelInvoice.mutateAsync(invoice.id);
      toast.success(`Invoice ${updated.invoice_number} cancelled`);
      closeDialog();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    try {
      await deleteInvoice.mutateAsync({ id: invoice.id, client: invoice.client });
      toast.success(`Draft ${invoice.invoice_number} deleted`);
      closeDialog();
      navigate('/invoices', { replace: true });
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDownload = async () => {
    try {
      await downloadPdf.mutateAsync({ id: invoice.id, invoiceNumber: invoice.invoice_number });
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const isDraft = invoice.status === 'draft';
  const isSent = invoice.status === 'sent';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {isDraft && (
          <>
            <GradientButton
              icon={<Send />}
              onClick={() => setDialog('send')}
              disabled={!clientEmail}
              aria-describedby={!clientEmail ? 'send-disabled-hint' : undefined}
            >
              Send
            </GradientButton>
            <GradientButton variant="secondary" icon={<Pencil />} onClick={() => navigate(`/invoices/${invoice.id}/edit`)}>
              Edit
            </GradientButton>
          </>
        )}
        {isSent && (
          <GradientButton icon={<CheckCircle2 />} onClick={() => setDialog('paid')}>
            Mark paid
          </GradientButton>
        )}
        <GradientButton
          variant="secondary"
          icon={<Download />}
          onClick={() => void handleDownload()}
          loading={downloadPdf.isPending}
        >
          Download PDF
        </GradientButton>
        {(isDraft || isSent) && (
          <GradientButton variant="ghost" icon={<Ban />} onClick={() => setDialog('cancel')}>
            Cancel invoice
          </GradientButton>
        )}
        {isDraft && (
          <GradientButton
            variant="ghost"
            icon={<Trash2 />}
            onClick={() => setDialog('delete')}
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
          >
            Delete
          </GradientButton>
        )}
      </div>

      {isDraft && !clientEmail && (
        <p id="send-disabled-hint" className="text-xs text-amber-700">
          This client has no email address. Add one on the client&apos;s page to send the invoice, or download the PDF.
        </p>
      )}

      <Dialog open={dialog === 'send'} onOpenChange={(next) => !sendInvoice.isPending && setDialog(next ? 'send' : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send {invoice.invoice_number}?</DialogTitle>
            <DialogDescription>
              The invoice PDF for {formatINR(invoice.total)} will be emailed to{' '}
              <span className="font-semibold text-slate-900">{clientEmail}</span>. Once sent, it can no longer be
              edited.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <GradientButton variant="secondary" onClick={closeDialog} disabled={sendInvoice.isPending}>
              Not yet
            </GradientButton>
            <GradientButton icon={<Send />} onClick={() => void handleSend()} loading={sendInvoice.isPending}>
              Send invoice
            </GradientButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MarkPaidDialog
        open={dialog === 'paid'}
        onOpenChange={(next) => setDialog(next ? 'paid' : null)}
        invoice={invoice}
        onConfirm={handleMarkPaid}
        submitting={markPaid.isPending}
      />

      <ConfirmDialog
        open={dialog === 'cancel'}
        onOpenChange={(next) => setDialog(next ? 'cancel' : null)}
        title={`Cancel ${invoice.invoice_number}?`}
        description={
          isSent
            ? 'The client has already received this invoice. Cancelling marks it void; this cannot be undone.'
            : 'The draft will be kept for your records as cancelled. This cannot be undone.'
        }
        confirmLabel="Cancel invoice"
        onConfirm={() => void handleCancel()}
        pending={cancelInvoice.isPending}
      />

      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(next) => setDialog(next ? 'delete' : null)}
        title={`Delete draft ${invoice.invoice_number}?`}
        description="The draft and its line items will be permanently deleted. This cannot be undone."
        confirmLabel="Delete draft"
        onConfirm={() => void handleDelete()}
        pending={deleteInvoice.isPending}
      />
    </div>
  );
}
