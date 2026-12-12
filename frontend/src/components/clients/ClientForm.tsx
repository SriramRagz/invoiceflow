import { AlertCircle } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { INDIAN_STATES } from '@/lib/states';
import { cn } from '@/lib/utils';
import type { ClientInput } from '@/services/clientService';
import {
  EMPTY_CLIENT_FORM,
  formValuesToInput,
  validateClientForm,
  type ClientFormErrors,
  type ClientFormValues,
} from './clientValidation';

export interface ClientFormProps {
  initialValues?: ClientFormValues;
  submitLabel: string;
  submitting: boolean;
  /** Server error message from the last failed submit, if any. */
  serverError?: string | null;
  onSubmit: (input: ClientInput) => void;
  onCancel?: () => void;
}

type TextField = Exclude<keyof ClientFormValues, 'state_code'>;

/** Create/edit form for a client with inline GSTIN, pincode and state validation. */
export function ClientForm({
  initialValues = EMPTY_CLIENT_FORM,
  submitLabel,
  submitting,
  serverError,
  onSubmit,
  onCancel,
}: ClientFormProps) {
  const [values, setValues] = useState<ClientFormValues>(initialValues);
  const [errors, setErrors] = useState<ClientFormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const stateSelectId = useId();

  const update = (next: ClientFormValues) => {
    setValues(next);
    // After the first submit attempt, re-validate live so errors clear as the user fixes them.
    if (submitted) setErrors(validateClientForm(next));
  };

  const handleText = (field: TextField) => (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    update({ ...values, [field]: field === 'gstin' ? raw.toUpperCase() : raw });
  };

  const handleState = (code: string) => {
    update({ ...values, state_code: code });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    const nextErrors = validateClientForm(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    onSubmit(formValuesToInput(values));
  };

  return (
    <GlassCard hoverable={false} className="max-w-3xl">
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        <section className="space-y-4">
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">Contact</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <AnimatedInput
              label="Name *"
              value={values.name}
              onChange={handleText('name')}
              error={errors.name}
              autoComplete="name"
              maxLength={200}
              required
            />
            <AnimatedInput
              label="Company"
              value={values.company}
              onChange={handleText('company')}
              error={errors.company}
              autoComplete="organization"
            />
            <AnimatedInput
              label="Email"
              type="email"
              value={values.email}
              onChange={handleText('email')}
              error={errors.email}
              autoComplete="email"
              hint="Required to email invoices to this client."
            />
            <AnimatedInput
              label="Phone"
              type="tel"
              value={values.phone}
              onChange={handleText('phone')}
              error={errors.phone}
              autoComplete="tel"
            />
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">Address &amp; tax</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <AnimatedInput
              label="Address line 1"
              value={values.address_line1}
              onChange={handleText('address_line1')}
              error={errors.address_line1}
              autoComplete="address-line1"
              containerClassName="sm:col-span-2"
            />
            <AnimatedInput
              label="Address line 2"
              value={values.address_line2}
              onChange={handleText('address_line2')}
              error={errors.address_line2}
              autoComplete="address-line2"
              containerClassName="sm:col-span-2"
            />
            <AnimatedInput
              label="City"
              value={values.city}
              onChange={handleText('city')}
              error={errors.city}
              autoComplete="address-level2"
            />
            <div className="space-y-1.5">
              <label htmlFor={stateSelectId} className="block text-sm font-medium text-slate-700">
                State *
              </label>
              <Select value={values.state_code} onValueChange={handleState}>
                <SelectTrigger
                  id={stateSelectId}
                  aria-invalid={errors.state_code ? true : undefined}
                  aria-describedby={errors.state_code ? `${stateSelectId}-error` : undefined}
                  className={cn(
                    'h-10 w-full rounded-xl bg-white/80 px-3.5 shadow-sm data-[size=default]:h-10',
                    errors.state_code ? 'border-rose-400' : 'border-slate-200',
                  )}
                >
                  <SelectValue placeholder="Select a state" />
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-72">
                  {INDIAN_STATES.map((s) => (
                    <SelectItem key={s.code} value={s.code}>
                      {s.code} · {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.state_code && (
                <p id={`${stateSelectId}-error`} className="text-sm text-rose-600">
                  {errors.state_code}
                </p>
              )}
            </div>
            <AnimatedInput
              label="Pincode"
              inputMode="numeric"
              value={values.pincode}
              onChange={handleText('pincode')}
              error={errors.pincode}
              autoComplete="postal-code"
              maxLength={6}
            />
            <AnimatedInput
              label="GSTIN"
              value={values.gstin}
              onChange={handleText('gstin')}
              error={errors.gstin}
              maxLength={15}
              placeholder="29ABCDE1234F1Z5"
              hint="Optional. First two digits must match the state code."
              className="font-mono uppercase"
            />
          </div>
        </section>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onCancel && (
            <GradientButton variant="secondary" onClick={onCancel} disabled={submitting}>
              Cancel
            </GradientButton>
          )}
          <GradientButton type="submit" loading={submitting}>
            {submitLabel}
          </GradientButton>
        </div>
      </form>
    </GlassCard>
  );
}
