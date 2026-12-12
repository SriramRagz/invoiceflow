import { AlertCircle } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ClientForm } from '@/components/clients/ClientForm';
import { ClientNotFound } from '@/components/clients/ClientNotFound';
import { isNotFoundError, parseClientId } from '@/components/clients/clientErrors';
import { clientToFormValues } from '@/components/clients/clientValidation';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Skeleton } from '@/components/ui/skeleton';
import { useClient, useUpdateClient } from '@/hooks/useClients';
import { getApiErrorMessage } from '@/services/api';
import type { ClientInput } from '@/services/clientService';

export default function ClientEditPage() {
  const { id: rawId } = useParams<{ id: string }>();
  const id = parseClientId(rawId);
  const navigate = useNavigate();
  const clientQuery = useClient(id);
  const updateClient = useUpdateClient();

  if (id === undefined || (clientQuery.isError && isNotFoundError(clientQuery.error))) {
    return (
      <PageWrapper>
        <ClientNotFound />
      </PageWrapper>
    );
  }

  const handleSubmit = (input: ClientInput) => {
    updateClient.mutate(
      { id, input },
      {
        onSuccess: (client) => {
          toast.success(`${client.name} updated`);
          navigate(`/clients/${id}`, { replace: true });
        },
        onError: (err) => {
          toast.error(getApiErrorMessage(err));
        },
      },
    );
  };

  const renderBody = () => {
    if (clientQuery.isPending) {
      return (
        <GlassCard hoverable={false} className="max-w-3xl space-y-4" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid gap-4 sm:grid-cols-2">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ))}
        </GlassCard>
      );
    }
    if (clientQuery.isError) {
      return (
        <GlassCard hoverable={false} className="flex max-w-3xl flex-col items-center gap-3 py-10 text-center">
          <AlertCircle className="size-6 text-rose-500" aria-hidden="true" />
          <p className="text-sm text-slate-600">{getApiErrorMessage(clientQuery.error)}</p>
          <GradientButton variant="secondary" onClick={() => void clientQuery.refetch()}>
            Try again
          </GradientButton>
        </GlassCard>
      );
    }
    return (
      <ClientForm
        // Remount when a different client loads so initial values apply.
        key={clientQuery.data.id}
        initialValues={clientToFormValues(clientQuery.data)}
        submitLabel="Save changes"
        submitting={updateClient.isPending}
        serverError={updateClient.isError ? getApiErrorMessage(updateClient.error) : null}
        onSubmit={handleSubmit}
        onCancel={() => navigate(`/clients/${id}`)}
      />
    );
  };

  return (
    <PageWrapper
      title={clientQuery.data ? `Edit ${clientQuery.data.name}` : 'Edit client'}
      description="Update contact, address and tax details."
    >
      {renderBody()}
    </PageWrapper>
  );
}
