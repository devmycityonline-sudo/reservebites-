import { Link2Off } from 'lucide-react';
import { Link } from 'react-router-dom';

import OwnerOtpVerifyCard from '@/components/restaurant-register/OwnerOtpVerifyCard';
import { recoverApplicationViewToken, sendOwnerOtp } from '@/services/ownerRegisterService';

type ApplicationViewTokenRecoveryProps = {
  initialEmail?: string;
  restaurantName?: string;
  onRecovered: (viewToken: string) => void;
};

const ApplicationViewTokenRecovery = ({
  initialEmail = '',
  restaurantName,
  onRecovered,
}: ApplicationViewTokenRecoveryProps) => {
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-sm">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <Link2Off className="h-6 w-6" />
        </span>
        <h2 className="text-lg font-bold text-amber-950">This view link has expired</h2>
        <p className="mt-2 text-sm text-amber-900/90">
          {restaurantName ? (
            <>
              Your application link for <strong>{restaurantName}</strong> is no longer valid
            </>
          ) : (
            'Your application view link is no longer valid'
          )}
          {' '}
          — links are single-use and expire after 15 minutes for security.
        </p>
        <p className="mt-3 text-sm text-amber-800">
          Re-verify your email with a one-time code to open your application again.
        </p>
      </div>

      <OwnerOtpVerifyCard
        initialEmail={initialEmail}
        emailReadOnly={Boolean(initialEmail)}
        title="Verify your email"
        subtitle="Enter the email you used when registering"
        verifyButtonLabel="Verify & View Application"
        onSendOtp={async (email) => {
          await sendOwnerOtp(email);
        }}
        onVerifyOtp={async (email, otp) => {
          const { data } = await recoverApplicationViewToken(email, otp);
          onRecovered(data.view_token);
        }}
        footer={
          <p className="text-center text-sm text-muted-foreground">
            Prefer signing in?{' '}
            <Link to="/restaurant/login" className="font-semibold text-primary hover:underline">
              Partner login
            </Link>
          </p>
        }
      />
    </div>
  );
};

export default ApplicationViewTokenRecovery;
