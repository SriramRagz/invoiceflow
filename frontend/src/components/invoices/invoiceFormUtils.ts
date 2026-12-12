import { isValidDecimalInput, parsePaise, fromPaise } from '@/lib/money';
import { todayISO } from '@/lib/format';
import type { InvoiceCreate, InvoiceDetail } from '@/types';

export const GST_RATES = ['0', '5', '12', '18', '28'] as const;
export type GstRateOption = (typeof GST_RATES)[number];

const FALLBACK_GST_RATE: GstRateOption = '18';
export const DEFAULT_DUE_DAYS = 15;

/** Column limits from the backend model. */
const MAX_DESCRIPTION = 500;
const MAX_HSN = 8;
const MAX_NOTES = 5000;
/** Numeric(10,2) → 8 integer digits; Numeric(12,2) → 10 integer digits. */
const MAX_QUANTITY_PAISE = 10n ** 10n - 1n;
const MAX_RATE_PAISE = 10n ** 12n - 1n;

export interface LineItemDraft {
  /** Stable React key; never sent to the API. */
  key: string;
  description: string;
  hsn_sac: string;
  quantity: string;
  rate: string;
  gst_rate: GstRateOption;
}

export interface InvoiceFormValues {
  client_id: number | null;
  issue_date: string;
  due_date: string;
  notes: string;
  items: LineItemDraft[];
}

export type LineItemErrors = Partial<Record<'description' | 'hsn_sac' | 'quantity' | 'rate', string>>;

export interface InvoiceFormErrors {
  client_id?: string;
  issue_date?: string;
  due_date?: string;
  notes?: string;
  items?: string;
  /** Keyed by LineItemDraft.key. */
  lines: Record<string, LineItemErrors>;
}

let keyCounter = 0;
export function newLineKey(): string {
  keyCounter += 1;
  return `line-${Date.now().toString(36)}-${keyCounter}`;
}

/** Map an API gst_rate ("18.00", "18") to a select option; falls back to 18. */
export function normalizeGstRate(value: string | null | undefined): GstRateOption {
  if (!value) return FALLBACK_GST_RATE;
  const paise = parsePaise(value);
  if (paise === null || paise % 100n !== 0n) return FALLBACK_GST_RATE;
  const whole = (paise / 100n).toString();
  return (GST_RATES as readonly string[]).includes(whole) ? (whole as GstRateOption) : FALLBACK_GST_RATE;
}

/** Add `days` to an ISO date ("YYYY-MM-DD") in local time. */
export function addDaysISO(iso: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const base = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date();
  base.setDate(base.getDate() + days);
  const mm = String(base.getMonth() + 1).padStart(2, '0');
  const dd = String(base.getDate()).padStart(2, '0');
  return `${base.getFullYear()}-${mm}-${dd}`;
}

/** Strip trailing ".00" for friendlier editing ("2.00" → "2", "2.50" stays). */
function friendlyDecimal(value: string): string {
  return value.endsWith('.00') ? value.slice(0, -3) : value;
}

export function emptyLine(gstRate: GstRateOption): LineItemDraft {
  return { key: newLineKey(), description: '', hsn_sac: '', quantity: '1', rate: '', gst_rate: gstRate };
}

export function defaultFormValues(clientId: number | null, gstRate: GstRateOption): InvoiceFormValues {
  const today = todayISO();
  return {
    client_id: clientId,
    issue_date: today,
    due_date: addDaysISO(today, DEFAULT_DUE_DAYS),
    notes: '',
    items: [emptyLine(gstRate)],
  };
}

export function valuesFromInvoice(invoice: InvoiceDetail): InvoiceFormValues {
  const items = [...invoice.items]
    .sort((a, b) => a.position - b.position)
    .map<LineItemDraft>((item) => ({
      key: newLineKey(),
      description: item.description,
      hsn_sac: item.hsn_sac ?? '',
      quantity: friendlyDecimal(item.quantity),
      rate: friendlyDecimal(item.rate),
      gst_rate: normalizeGstRate(item.gst_rate),
    }));
  return {
    client_id: invoice.client.id,
    issue_date: invoice.issue_date,
    due_date: invoice.due_date,
    notes: invoice.notes ?? '',
    items: items.length > 0 ? items : [emptyLine(FALLBACK_GST_RATE)],
  };
}

function validateDecimal(
  value: string,
  label: string,
  opts: { allowZero: boolean; max: bigint },
): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return `${label} is required`;
  if (!isValidDecimalInput(trimmed)) return `${label} must be a number with up to 2 decimals`;
  const paise = parsePaise(trimmed);
  if (paise === null) return `${label} is invalid`;
  if (!opts.allowZero && paise <= 0n) return `${label} must be greater than 0`;
  if (paise > opts.max) return `${label} is too large`;
  return undefined;
}

export function validateInvoiceForm(values: InvoiceFormValues): InvoiceFormErrors {
  const errors: InvoiceFormErrors = { lines: {} };
  if (values.client_id === null) errors.client_id = 'Select a client';
  if (!values.issue_date) errors.issue_date = 'Issue date is required';
  if (!values.due_date) errors.due_date = 'Due date is required';
  else if (values.issue_date && values.due_date < values.issue_date) {
    errors.due_date = 'Due date must be on or after the issue date';
  }
  if (values.notes.length > MAX_NOTES) errors.notes = `Notes must be at most ${MAX_NOTES} characters`;
  if (values.items.length === 0) errors.items = 'Add at least one line item';

  for (const item of values.items) {
    const lineErrors: LineItemErrors = {};
    const description = item.description.trim();
    if (!description) lineErrors.description = 'Description is required';
    else if (description.length > MAX_DESCRIPTION) {
      lineErrors.description = `At most ${MAX_DESCRIPTION} characters`;
    }
    if (item.hsn_sac.trim().length > MAX_HSN) lineErrors.hsn_sac = `At most ${MAX_HSN} characters`;
    const qty = validateDecimal(item.quantity, 'Quantity', { allowZero: false, max: MAX_QUANTITY_PAISE });
    if (qty) lineErrors.quantity = qty;
    const rate = validateDecimal(item.rate, 'Rate', { allowZero: true, max: MAX_RATE_PAISE });
    if (rate) lineErrors.rate = rate;
    if (Object.keys(lineErrors).length > 0) errors.lines[item.key] = lineErrors;
  }
  return errors;
}

export function hasErrors(errors: InvoiceFormErrors): boolean {
  return (
    Boolean(errors.client_id || errors.issue_date || errors.due_date || errors.notes || errors.items) ||
    Object.keys(errors.lines).length > 0
  );
}

/** Build the API payload; amounts are normalised to 2dp strings (no float math). */
export function toInvoicePayload(values: InvoiceFormValues): InvoiceCreate {
  if (values.client_id === null) throw new Error('Select a client');
  const notes = values.notes.trim();
  return {
    client_id: values.client_id,
    issue_date: values.issue_date,
    due_date: values.due_date,
    ...(notes ? { notes } : {}),
    items: values.items.map((item, index) => ({
      description: item.description.trim(),
      hsn_sac: item.hsn_sac.trim() || null,
      quantity: fromPaise(parsePaise(item.quantity) ?? 0n),
      rate: fromPaise(parsePaise(item.rate) ?? 0n),
      gst_rate: item.gst_rate,
      position: index,
    })),
  };
}
