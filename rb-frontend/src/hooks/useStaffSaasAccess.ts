import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  readStaffSaasAccessSnapshot,
  saveStaffSaasAccessSnapshot,
  type StaffSaasAccessSnapshot,
} from '@/lib/staffSaasAccess';
import { isStaffAuthenticated } from '@/lib/staffAuth';
import { getStaffSaasAccess } from '@/services/staffDashboardApi';

export function useStaffSaasAccess() {
  const cached = readStaffSaasAccessSnapshot();

  const query = useQuery({
    queryKey: ['staff-saas-access'],
    queryFn: getStaffSaasAccess,
    enabled: isStaffAuthenticated(),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    initialData: cached ?? undefined,
    initialDataUpdatedAt: cached ? Date.now() : undefined,
  });

  useEffect(() => {
    if (query.data) {
      saveStaffSaasAccessSnapshot({
        live_ops_allowed: query.data.live_ops_allowed,
        access: query.data.access,
        features: query.data.features ?? query.data.access?.features,
      });
    }
  }, [query.data]);

  const snapshot: StaffSaasAccessSnapshot | null = query.data ?? cached;
  const liveOpsAllowed = snapshot?.live_ops_allowed ?? false;
  const isLoading = query.isLoading && !cached;

  return {
    snapshot,
    access: snapshot?.access ?? null,
    features: snapshot?.features ?? snapshot?.access?.features,
    liveOpsAllowed,
    isLoading,
    isError: query.isError,
    refresh: query.refetch,
  };
}
