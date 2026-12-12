import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { GradientButton } from '@/components/ui/GradientButton';
import { useDeleteClient } from '@/hooks/useClients';
import { getApiErrorMessage } from '@/services/api';

export interface DeleteClientDialogProps {
  clientId: number;
  clientName: string;
}

/** Delete button + confirm dialog. On 409 the server message is toasted and the client is kept. */
export function DeleteClientDialog({ clientId, clientName }: DeleteClientDialogProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const deleteClient = useDeleteClient();

  const handleDelete = () => {
    deleteClient.mutate(clientId, {
      onSuccess: () => {
        setOpen(false);
        toast.success(`${clientName} deleted`);
        navigate('/clients', { replace: true });
      },
      onError: (err) => {
        setOpen(false);
        toast.error(getApiErrorMessage(err));
      },
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !deleteClient.isPending && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <GradientButton variant="danger" icon={<Trash2 />}>
          Delete
        </GradientButton>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {clientName}?</AlertDialogTitle>
          <AlertDialogDescription>
            The client will be hidden and can no longer be invoiced. Existing invoices are kept. Clients with
            unpaid invoices cannot be deleted.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <GradientButton variant="secondary" disabled={deleteClient.isPending} onClick={() => setOpen(false)}>
            Cancel
          </GradientButton>
          <GradientButton variant="danger" loading={deleteClient.isPending} onClick={handleDelete}>
            Delete client
          </GradientButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
