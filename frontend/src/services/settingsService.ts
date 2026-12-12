import { AxiosError } from 'axios';
import api from '@/services/api';
import type { BusinessProfile } from '@/types';

/** Body for `PUT /settings` (upsert). Optional fields may be sent as null to clear them. */
export interface BusinessProfileUpdate {
  business_name: string;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  address_line1: string;
  address_line2?: string | null;
  city: string;
  state_code: string;
  state?: string;
  pincode: string;
  invoice_prefix?: string;
  /** Decimal as string, e.g. "18". */
  default_gst_rate?: string;
  bank_details?: string | null;
}

export const settingsService = {
  /**
   * Fetch the current user's business profile.
   * Resolves to `null` when the profile has not been set up yet (404).
   */
  async getBusinessProfile(): Promise<BusinessProfile | null> {
    try {
      const { data } = await api.get<BusinessProfile>('/settings');
      return data;
    } catch (err: unknown) {
      if (err instanceof AxiosError && err.response?.status === 404) {
        return null;
      }
      throw err;
    }
  },

  /** Create or update the current user's business profile. */
  async updateBusinessProfile(payload: BusinessProfileUpdate): Promise<BusinessProfile> {
    const { data } = await api.put<BusinessProfile>('/settings', payload);
    return data;
  },
};
