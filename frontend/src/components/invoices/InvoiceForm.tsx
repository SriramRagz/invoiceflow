import axios from 'axios';
import { AlertTriangle, Save } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ClientPicker } from '@/components/invoices/ClientPicker';
import { LineItemsEditor } from '@/components/invoices/LineItemsEditor';
import { TotalsPreview } from '@/components/invoices/TotalsPreview';
import {
  hasErrors,
  normalizeGstRate,
  toInvoicePayload,
  validateInvoiceForm,
  type InvoiceFormErrors,
  type InvoiceFormValues,
} from '@/components/invoices/invoiceFormUtils';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Textarea } from '@/components/ui/textarea';
import { useInvoiceClient } from '@/hooks/useInvoices';
import { computePreviewTotals } from '@/lib/money';
import { getApiErrorMessage } from '@/services/api';
import type { BusinessProfile, Client, InvoiceCreate } from '@/types';

export interface InvoiceFormProps {
  initialValues: InvoiceFormValues;
  /** null when the business profile isn't set up yet. */
  profile: BusinessProfile | null;
  /** Should throw on API failure; the form shows the error. */
  onSubmit: (payload: InvoiceCreate) => Promise<void>;
  submitLabel: string;
  submitting: boolean;
  onCancel: () => void;
}

const EMPTY_ERRORS: InvoiceFormErrors = { lines: {} };

function isProfileMissingError(err: unknown): boolean {
  return (
    axios.isAxiosError(err) &&
    err.response?.status === 400 &&
    /business profile/i.test(getApiErrorMessage(err))
  );
}

/** Shared create/edit invoice form with live (cosmetic) GST preview. */
export function InvoiceForm({ initialValues, profile, onSubmit, submitLabel, submitting, onCancel }: InvoiceFormProps) {
  const [values, setValues] = useState<InvoiceFormValues>(initialValues);
  const [errors, setErrors] = useState<InvoiceFormErrors>(EMPTY_ERRORS);
  const [submitted, setSubmitted] = useState(false);
  const [pickedClient, setPickedClient] = useState<Client | null>(null);
  const [profileMissing, setProfileMissing] = useState(profile === null);

  const needsFetch = values.client_id !== null && pickedClient?.id !== values.client_id;
  const { data: fetchedClient } = useInvoiceClient(values.client_id ?? undefined, needsFetch);
  const selectedClient: Client | null =
    pickedClient && pickedClient.id === values.client_id
      ? pickedClient
      : fetchedClient && fetchedClient.id === values.client_id
        ? fetchedClient
        : null;

  const intraState: boolean | null =
    selectedClient && profile ? selectedClient.state_code === profile.state_code : null;

  // No GSTIN on the profile: the server issues a Bill of Supply with no GST.
  const billOfSupply = profile ? !profile.gstin : false;

  const totals = useMemo(
    () =>
      computePreviewTotals(
        billOfSupply ? values.items.map((item) => ({ ...item, gst_rate: '0' })) : values.items,
        intraState === true,
      ),
    [values.items, intraState, billOfSupply],
  );

  const defaultGstRate = normalizeGstRate(profile?.default_gst_rate);

  const update = (patch: Partial<InvoiceFormValues>) => {
    const next = { ...values, ...patch };
    setValues(next);
    // Re-validate live once the user has tried to submit.
    if (submitted) setErrors(validateInvoiceForm(next));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    const validation = validateInvoiceForm(values);
    setErrors(validation);
    if (hasErrors(validation)) {
      toast.error('Please fix the highlighted fields.');
      return;
    }
    try {
      await onSubmit(toInvoicePayload(values));
    } catch (err: unknown) {
      if (isProfileMissingError(err)) setProfileMissing(true);
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {profileMissing && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              Set up your business profile before creating invoices.{' '}
              <Link to="/settings" className="font-semibold underline underline-offset-2 hover:text-amber-700">
                Go to settings
              </Link>
            </p>
          </div>
        )}

        <GlassCard hoverable={false} className="space-y-5">
          <ClientPicker
            value={values.client_id}
            selectedClient={selectedClient}
            onChange={(client) => {
              setPickedClient(client);
              update({ client_id: client.id });
            }}
            error={errors.client_id}
            disabled={submitting}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <AnimatedInput
              label="Issue date"
              type="date"
              value={values.issue_date}
              onChange={(e) => update({ issue_date: e.target.value })}
              error={errors.issue_date}
              disabled={submitting}
              required
            />
            <AnimatedInput
              label="Due date"
              type="date"
              value={values.due_date}
              min={values.issue_date || undefined}
              onChange={(e) => update({ due_date: e.target.value })}
              error={errors.due_date}
              disabled={submitting}
              required
            />
          </div>
        </GlassCard>

        <GlassCard hoverable={false}>
          <LineItemsEditor
            items={values.items}
            onChange={(items) => update({ items })}
            errors={errors.lines}
            lineAmounts={totals.lineAmounts}
            defaultGstRate={defaultGstRate}
            disabled={submitting}
            listError={errors.items}
          />
        </GlassCard>

        <GlassCard hoverable={false} className="space-y-1.5">
          <label htmlFor="invoice-notes" className="block text-sm font-medium text-slate-700">
            Notes <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <Textarea
            id="invoice-notes"
            value={values.notes}
            onChange={(e) => update({ notes: e.target.value })}
            placeholder="Payment terms, bank details, thank-you note…"
            rows={3}
            maxLength={5000}
            disabled={submitting}
            aria-invalid={errors.notes ? true : undefined}
            className="rounded-xl bg-white/80"
          />
          {errors.notes && <p className="text-sm text-rose-600">{errors.notes}</p>}
        </GlassCard>
      </div>

      <div className="lg:col-span-1">
        <GlassCard hoverable={false} className="space-y-5 lg:sticky lg:top-6">
          <h2 className="text-sm font-semibold text-slate-900">Summary</h2>
          <TotalsPreview totals={totals} intraState={intraState} billOfSupply={billOfSupply} />
          <div className="flex flex-col gap-2">
            <GradientButton type="submit" loading={submitting} icon={<Save />} fullWidth>
              {submitLabel}
            </GradientButton>
            <GradientButton variant="ghost" onClick={onCancel} disabled={submitting} fullWidth>
              Cancel
            </GradientButton>
          </div>
        </GlassCard>
      </div>
    </form>
  );
}
