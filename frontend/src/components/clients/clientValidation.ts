import { getStateByCode } from '@/lib/states';
import type { ClientInput } from '@/services/clientService';
import type { Client } from '@/types';

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PINCODE_REGEX = /^[1-9][0-9]{5}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ClientFormValues {
  name: string;
  company: string;
  email: string;
  phone: string;
  gstin: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state_code: string;
  pincode: string;
}

export type ClientFormErrors = Partial<Record<keyof ClientFormValues, string>>;

export const EMPTY_CLIENT_FORM: ClientFormValues = {
  name: '',
  company: '',
  email: '',
  phone: '',
  gstin: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state_code: '',
  pincode: '',
};

/** Map an API client to form values (nulls become empty strings). */
export function clientToFormValues(client: Client): ClientFormValues {
  return {
    name: client.name,
    company: client.company ?? '',
    email: client.email ?? '',
    phone: client.phone ?? '',
    gstin: client.gstin ?? '',
    address_line1: client.address_line1 ?? '',
    address_line2: client.address_line2 ?? '',
    city: client.city ?? '',
    state_code: client.state_code,
    pincode: client.pincode ?? '',
  };
}

/** Validate form values; returns an empty object when valid. */
export function validateClientForm(values: ClientFormValues): ClientFormErrors {
  const errors: ClientFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Name is required.';
  else if (name.length > 200) errors.name = 'Name must be 200 characters or fewer.';

  const email = values.email.trim();
  if (email && !EMAIL_REGEX.test(email)) errors.email = 'Enter a valid email address.';

  const phone = values.phone.trim();
  if (phone && !/^[0-9+\-\s()]{6,20}$/.test(phone)) errors.phone = 'Enter a valid phone number.';

  if (!values.state_code) errors.state_code = 'State is required.';

  const gstin = values.gstin.trim().toUpperCase();
  if (gstin) {
    if (!GSTIN_REGEX.test(gstin)) {
      errors.gstin = 'Enter a valid 15-character GSTIN (e.g. 29ABCDE1234F1Z5).';
    } else if (values.state_code && gstin.slice(0, 2) !== values.state_code) {
      errors.gstin = `GSTIN must start with the selected state's code (${values.state_code}).`;
    }
  }

  const pincode = values.pincode.trim();
  if (pincode && !PINCODE_REGEX.test(pincode)) errors.pincode = 'Enter a valid 6-digit pincode.';

  return errors;
}

function optional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Convert form values into the API payload. */
export function formValuesToInput(values: ClientFormValues): ClientInput {
  const gstin = values.gstin.trim().toUpperCase();
  return {
    name: values.name.trim(),
    company: optional(values.company),
    email: optional(values.email),
    phone: optional(values.phone),
    gstin: gstin ? gstin : null,
    address_line1: optional(values.address_line1),
    address_line2: optional(values.address_line2),
    city: optional(values.city),
    state_code: values.state_code,
    state: getStateByCode(values.state_code)?.name ?? null,
    pincode: optional(values.pincode),
  };
}
