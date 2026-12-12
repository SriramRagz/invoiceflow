import { AxiosError } from 'axios';
import { AlertCircle, Building2, FileText, MapPin, Save } from 'lucide-react';
import { useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useUpdateBusinessProfile } from '@/hooks/useBusinessProfile';
import { INDIAN_STATES, getStateByCode } from '@/lib/states';
import { cn } from '@/lib/utils';
import { getApiErrorMessage } from '@/services/api';
import type { BusinessProfileUpdate } from '@/services/settingsService';
import type { BusinessProfile } from '@/types';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PINCODE_REGEX = /^[1-9][0-9]{5}$/;
// Max 5 so numbers like ABCDE/26-27/0001 stay within GST's 16-character limit.
const PREFIX_REGEX = /^[A-Z0-9]{1,5}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GST_RATES = ['0', '5', '12', '18', '28'] as const;

interface FormValues {
  business_name: string;
  gstin: string;
  email: string;
  phone: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state_code: string;
  pincode: string;
  invoice_prefix: string;
  default_gst_rate: string;
  bank_details: string;
}

type FieldName = keyof FormValues;
type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_NAMES: readonly FieldName[] = [
  'business_name',
  'gstin',
  'email',
  'phone',
  'address_line1',
  'address_line2',
  'city',
  'state_code',
  'pincode',
  'invoice_prefix',
  'default_gst_rate',
  'bank_details',
];

function isFieldName(value: string): value is FieldName {
  return (FIELD_NAMES as readonly string[]).includes(value);
}

/** Normalise "18.00" / "18" into one of the allowed select values. */
function normaliseGstRate(rate: string | undefined): string {
  if (!rate) return '18';
  const whole = rate.split('.')[0];
  return (GST_RATES as readonly string[]).includes(whole) ? whole : '18';
}

function toFormValues(profile: BusinessProfile | null): FormValues {
  return {
    business_name: profile?.business_name ?? '',
    gstin: profile?.gstin ?? '',
    email: profile?.email ?? '',
    phone: profile?.phone ?? '',
    address_line1: profile?.address_line1 ?? '',
    address_line2: profile?.address_line2 ?? '',
    city: profile?.city ?? '',
    state_code: profile?.state_code ?? '',
    pincode: profile?.pincode ?? '',
    invoice_prefix: profile?.invoice_prefix ?? 'INV',
    default_gst_rate: normaliseGstRate(profile?.default_gst_rate),
    bank_details: profile?.bank_details ?? '',
  };
}

function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {};
  const gstin = values.gstin.trim();
  const email = values.email.trim();
  const pincode = values.pincode.trim();
  const prefix = values.invoice_prefix.trim();

  if (!values.business_name.trim()) errors.business_name = 'Business name is required';
  if (!values.address_line1.trim()) errors.address_line1 = 'Address is required';
  if (!values.city.trim()) errors.city = 'City is required';
  if (!values.state_code) errors.state_code = 'State is required';

  if (!pincode) errors.pincode = 'Pincode is required';
  else if (!PINCODE_REGEX.test(pincode)) errors.pincode = 'Enter a valid 6-digit pincode';

  if (gstin) {
    if (!GSTIN_REGEX.test(gstin)) {
      errors.gstin = 'Enter a valid 15-character GSTIN (e.g. 29ABCDE1234F1Z5)';
    } else if (values.state_code && gstin.slice(0, 2) !== values.state_code) {
      const state = getStateByCode(values.state_code);
      errors.gstin = `GSTIN must start with ${values.state_code}${state ? ` (${state.name})` : ''}`;
    }
  }

  if (email && !EMAIL_REGEX.test(email)) errors.email = 'Enter a valid email address';
  if (values.phone.trim().length > 20) errors.phone = 'Phone number is too long';

  if (!prefix) errors.invoice_prefix = 'Invoice prefix is required';
  else if (!PREFIX_REGEX.test(prefix)) {
    errors.invoice_prefix = 'Use up to 5 uppercase letters or digits';
  }

  if (!(GST_RATES as readonly string[]).includes(values.default_gst_rate)) {
    errors.default_gst_rate = 'Choose a valid GST rate';
  }
  return errors;
}

function toPayload(values: FormValues): BusinessProfileUpdate {
  const optional = (v: string): string | null => {
    const trimmed = v.trim();
    return trimmed ? trimmed : null;
  };
  return {
    business_name: values.business_name.trim(),
    gstin: optional(values.gstin),
    email: optional(values.email),
    phone: optional(values.phone),
    address_line1: values.address_line1.trim(),
    address_line2: optional(values.address_line2),
    city: values.city.trim(),
    state_code: values.state_code,
    state: getStateByCode(values.state_code)?.name,
    pincode: values.pincode.trim(),
    invoice_prefix: values.invoice_prefix.trim(),
    default_gst_rate: values.default_gst_rate,
    bank_details: optional(values.bank_details),
  };
}

/**
 * Turn a 422 message like "gstin: invalid format; pincode: must be 6 digits"
 * into per-field errors. Unknown fields are ignored (shown in the banner instead).
 */
function parseServerFieldErrors(err: unknown): FieldErrors {
  if (!(err instanceof AxiosError) || err.response?.status !== 422) return {};
  const message = getApiErrorMessage(err);
  const errors: FieldErrors = {};
  for (const part of message.split(';')) {
    const idx = part.indexOf(':');
    if (idx === -1) continue;
    const rawField = part.slice(0, idx).trim();
    const field = rawField.split('.').pop() ?? rawField;
    const text = part.slice(idx + 1).trim();
    if (isFieldName(field) && text) errors[field] = text;
    else if (field === 'state' && text) errors.state_code = text;
  }
  return errors;
}

interface SectionProps {
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
}

function Section({ title, description, icon, children }: SectionProps) {
  return (
    <GlassCard hoverable={false}>
      <div className="mb-5 flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 [&_svg]:size-4">
          {icon}
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500">{description}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</div>
    </GlassCard>
  );
}

interface FieldShellProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}

/** Label + error/hint wrapper for non-AnimatedInput controls (select, textarea). */
function FieldShell({ id, label, error, hint, className, children }: FieldShellProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id} className="text-slate-700">
        {label}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export interface BusinessProfileFormProps {
  /** Existing profile, or null during onboarding. */
  profile: BusinessProfile | null;
  /** Called after a successful save with the server's response. */
  onSaved: (profile: BusinessProfile) => void;
}

/**
 * Business profile form (Business / Address / Invoicing sections).
 * Remount with a new `key` to reset it to a freshly loaded profile.
 */
export function BusinessProfileForm({ profile, onSaved }: BusinessProfileFormProps) {
  const initialValues = useMemo(() => toFormValues(profile), [profile]);
  const [values, setValues] = useState<FormValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const updateProfile = useUpdateBusinessProfile();

  const isDirty = useMemo(
    () => FIELD_NAMES.some((name) => values[name] !== initialValues[name]),
    [values, initialValues],
  );
  const canSubmit = isDirty || profile === null;

  const setField = (name: FieldName, value: string) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name] && !(name === 'state_code' && prev.gstin)) return prev;
      const next = { ...prev };
      delete next[name];
      // Changing the state may fix a GSTIN/state mismatch.
      if (name === 'state_code') delete next.gstin;
      return next;
    });
  };

  const handleText =
    (name: FieldName, transform?: (v: string) => string) =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setField(name, transform ? transform(e.target.value) : e.target.value);
    };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);
    const clientErrors = validate(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    try {
      const saved = await updateProfile.mutateAsync(toPayload(values));
      onSaved(saved);
    } catch (err: unknown) {
      setErrors(parseServerFieldErrors(err));
      setServerError(getApiErrorMessage(err));
    }
  };

  const selectTriggerClass = (hasError: boolean) =>
    cn(
      'h-10 w-full rounded-xl bg-white/80 px-3.5 text-sm shadow-sm transition-colors hover:border-indigo-300 data-[size=default]:h-10',
      hasError ? 'border-rose-400' : 'border-slate-200',
    );

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      <Section title="Business" description="How your business appears to clients." icon={<Building2 />}>
        <AnimatedInput
          label="Business name *"
          value={values.business_name}
          onChange={handleText('business_name')}
          error={errors.business_name}
          maxLength={200}
          autoComplete="organization"
          containerClassName="md:col-span-2"
        />
        <AnimatedInput
          label="GSTIN"
          value={values.gstin}
          onChange={handleText('gstin', (v) => v.toUpperCase().replace(/\s/g, ''))}
          error={errors.gstin}
          hint="Optional. First 2 digits must match your state code."
          placeholder="29ABCDE1234F1Z5"
          maxLength={15}
          className="font-mono uppercase"
        />
        <AnimatedInput
          label="Email"
          type="email"
          value={values.email}
          onChange={handleText('email')}
          error={errors.email}
          placeholder="billing@yourbusiness.in"
          autoComplete="email"
          maxLength={255}
        />
        <AnimatedInput
          label="Phone"
          type="tel"
          value={values.phone}
          onChange={handleText('phone')}
          error={errors.phone}
          placeholder="+91 98765 43210"
          autoComplete="tel"
          maxLength={20}
        />
      </Section>

      <Section title="Address" description="Your registered address determines CGST/SGST vs IGST." icon={<MapPin />}>
        <AnimatedInput
          label="Address line 1 *"
          value={values.address_line1}
          onChange={handleText('address_line1')}
          error={errors.address_line1}
          autoComplete="address-line1"
          maxLength={255}
          containerClassName="md:col-span-2"
        />
        <AnimatedInput
          label="Address line 2"
          value={values.address_line2}
          onChange={handleText('address_line2')}
          error={errors.address_line2}
          autoComplete="address-line2"
          maxLength={255}
          containerClassName="md:col-span-2"
        />
        <AnimatedInput
          label="City *"
          value={values.city}
          onChange={handleText('city')}
          error={errors.city}
          autoComplete="address-level2"
          maxLength={100}
        />
        <FieldShell id="settings-state" label="State *" error={errors.state_code}>
          <Select
            value={values.state_code || undefined}
            onValueChange={(code) => setField('state_code', code)}
          >
            <SelectTrigger
              id="settings-state"
              aria-invalid={errors.state_code ? true : undefined}
              aria-describedby={errors.state_code ? 'settings-state-error' : undefined}
              className={selectTriggerClass(Boolean(errors.state_code))}
            >
              <SelectValue placeholder="Select a state" />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              {INDIAN_STATES.map((s) => (
                <SelectItem key={s.code} value={s.code}>
                  {s.name} ({s.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FieldShell>
        <AnimatedInput
          label="Pincode *"
          inputMode="numeric"
          value={values.pincode}
          onChange={handleText('pincode', (v) => v.replace(/\D/g, ''))}
          error={errors.pincode}
          placeholder="560001"
          autoComplete="postal-code"
          maxLength={6}
        />
      </Section>

      <Section title="Invoicing" description="Defaults used when you create new invoices." icon={<FileText />}>
        <AnimatedInput
          label="Invoice prefix *"
          value={values.invoice_prefix}
          onChange={handleText('invoice_prefix', (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          error={errors.invoice_prefix}
          hint={`Invoices will be numbered like ${values.invoice_prefix || 'INV'}-2026-27-0001`}
          maxLength={10}
          className="font-mono uppercase"
        />
        <FieldShell id="settings-gst-rate" label="Default GST rate" error={errors.default_gst_rate}>
          <Select value={values.default_gst_rate} onValueChange={(rate) => setField('default_gst_rate', rate)}>
            <SelectTrigger
              id="settings-gst-rate"
              aria-invalid={errors.default_gst_rate ? true : undefined}
              className={selectTriggerClass(Boolean(errors.default_gst_rate))}
            >
              <SelectValue placeholder="Select a rate" />
            </SelectTrigger>
            <SelectContent position="popper">
              {GST_RATES.map((rate) => (
                <SelectItem key={rate} value={rate}>
                  {rate}%
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FieldShell>
        <FieldShell
          id="settings-bank-details"
          label="Bank details"
          error={errors.bank_details}
          hint="Printed on invoices so clients know how to pay you."
          className="md:col-span-2"
        >
          <Textarea
            id="settings-bank-details"
            value={values.bank_details}
            onChange={handleText('bank_details')}
            aria-invalid={errors.bank_details ? true : undefined}
            placeholder={'Bank: HDFC Bank, A/C: 50100123456789, IFSC: HDFC0001234, UPI: yourname@okhdfc'}
            rows={4}
            className="min-h-24 rounded-xl border-slate-200 bg-white/80 px-3.5 shadow-sm focus-visible:border-indigo-500 focus-visible:ring-indigo-500/15"
          />
        </FieldShell>
      </Section>

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
        {!canSubmit && <p className="text-sm text-slate-500 sm:mr-auto">No unsaved changes</p>}
        <GradientButton
          type="submit"
          size="lg"
          loading={updateProfile.isPending}
          disabled={!canSubmit}
          icon={<Save />}
        >
          {profile ? 'Save changes' : 'Save and continue'}
        </GradientButton>
      </div>
    </form>
  );
}
