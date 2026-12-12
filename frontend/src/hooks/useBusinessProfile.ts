import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { settingsService, type BusinessProfileUpdate } from '@/services/settingsService';
import type { BusinessProfile } from '@/types';

/** Shared query key; RequireBusinessProfile uses the same key. */
export const BUSINESS_PROFILE_QUERY_KEY = ['settings'] as const;

/** Current user's business profile; `data` is `null` when not set up yet (404). */
export function useBusinessProfile() {
  return useQuery<BusinessProfile | null>({
    queryKey: BUSINESS_PROFILE_QUERY_KEY,
    queryFn: () => settingsService.getBusinessProfile(),
  });
}

/** Upsert the business profile and refresh the cached copy. */
export function useUpdateBusinessProfile() {
  const queryClient = useQueryClient();
  return useMutation<BusinessProfile, unknown, BusinessProfileUpdate>({
    mutationFn: (payload) => settingsService.updateBusinessProfile(payload),
    onSuccess: (data) => {
      queryClient.setQueryData<BusinessProfile | null>(BUSINESS_PROFILE_QUERY_KEY, data);
      void queryClient.invalidateQueries({ queryKey: BUSINESS_PROFILE_QUERY_KEY });
    },
  });
}
