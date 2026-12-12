import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ClientForm } from '@/components/clients/ClientForm';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { useCreateClient } from '@/hooks/useClients';
import { getApiErrorMessage } from '@/services/api';
import type { ClientInput } from '@/services/clientService';

export default function ClientCreatePage() {
  const navigate = useNavigate();
  const createClient = useCreateClient();

  const handleSubmit = (input: ClientInput) => {
    createClient.mutate(input, {
      onSuccess: (client) => {
        toast.success(`${client.name} added`);
        navigate(`/clients/${client.id}`, { replace: true });
      },
      onError: (err) => {
        toast.error(getApiErrorMessage(err));
      },
    });
  };

  return (
    <PageWrapper title="New client" description="Add someone you bill. State is used to work out CGST/SGST vs IGST.">
      <ClientForm
        submitLabel="Create client"
        submitting={createClient.isPending}
        serverError={createClient.isError ? getApiErrorMessage(createClient.error) : null}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/clients')}
      />
    </PageWrapper>
  );
}
