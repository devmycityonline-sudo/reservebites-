import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { deliveryAgentApi } from '@/services/customerApi';
import type { DeliveryAgentProfile, DeliveryOrder } from '@/types/customer';

export function useDeliveryAgentPanelData() {
  const [profile, setProfile] = useState<DeliveryAgentProfile | null>(null);
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [profileRes, ordersRes] = await Promise.all([
        deliveryAgentApi.getProfile(),
        deliveryAgentApi.myOrders(),
      ]);
      setProfile(profileRes.data);
      setOrders(ordersRes.data);
    } catch {
      toast.error('Failed to load delivery data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { profile, orders, loading, reload };
}
