import { CheckCircle2 } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

const RestaurantRegisterSuccess = () => {
  const location = useLocation();
  const email = (location.state as { email?: string } | null)?.email || 'your email';

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto mb-4 h-16 w-16 text-green-500" />
        <h1 className="text-2xl font-bold text-gray-900">Application submitted!</h1>
        <p className="mt-3 text-gray-600">
          We&apos;ll review your details and notify you at <strong>{email}</strong> within 24–48 hours.
        </p>
        <Link to="/" className="mt-6 inline-block font-semibold text-[#FF4500] hover:underline">
          Back to home
        </Link>
      </div>
    </div>
  );
};

export default RestaurantRegisterSuccess;
