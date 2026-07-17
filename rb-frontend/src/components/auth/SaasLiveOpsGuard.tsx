import type { ReactNode } from 'react';

import { useQuery } from '@tanstack/react-query';



import SaasLiveOpsDenied from '@/components/auth/SaasLiveOpsDenied';

import { useStaffSaasAccess } from '@/hooks/useStaffSaasAccess';

import { useBranchContext } from '@/hooks/useBranchContext';

import { liveOpsAllowed } from '@/lib/saasBillingUtils';

import { isStaffAuthenticated } from '@/lib/staffAuth';

import { saasBillingApi } from '@/services/saasBillingApi';



type SaasLiveOpsGuardProps = {

  children: ReactNode;

};



const SaasLiveOpsGuard = ({ children }: SaasLiveOpsGuardProps) => {

  const { restaurantId } = useBranchContext();

  const staffAuthed = isStaffAuthenticated();

  const staffSaas = useStaffSaasAccess();



  const ownerQuery = useQuery({

    queryKey: ['saas-subscription', restaurantId],

    queryFn: () => saasBillingApi.getSubscription(restaurantId!),

    enabled: !!restaurantId && !staffAuthed,

    staleTime: 60_000,

  });



  if (!restaurantId) {

    return <>{children}</>;

  }



  if (staffAuthed) {

    if (staffSaas.isLoading) {

      return (

        <div className="flex min-h-screen items-center justify-center bg-white">

          <p className="text-sm text-gray-500">Loading...</p>

        </div>

      );

    }



    if (staffSaas.isError || !staffSaas.liveOpsAllowed) {

      return (

        <SaasLiveOpsDenied

          audience="staff"

          backPath="/restaurant-staff"

          backLabel="Back to staff dashboard"

        />

      );

    }



    return <>{children}</>;

  }



  const { data, isLoading, isError } = ownerQuery;



  if (isLoading) {

    return (

      <div className="flex min-h-screen items-center justify-center bg-white">

        <p className="text-sm text-gray-500">Loading...</p>

      </div>

    );

  }



  if (isError || !data) {

    return (

      <SaasLiveOpsDenied

        audience="owner"

        backPath="/restaurant-panel"

        backLabel="Back to dashboard"

      />

    );

  }



  if (liveOpsAllowed(data)) {

    return <>{children}</>;

  }



  return (

    <SaasLiveOpsDenied

      audience="owner"

      backPath="/restaurant-panel"

      backLabel="Back to dashboard"

    />

  );

};



export default SaasLiveOpsGuard;

