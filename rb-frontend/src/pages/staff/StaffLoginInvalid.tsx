import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';

import { Button } from '@/components/ui/button';

const StaffLoginInvalid = () => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-6 dark:bg-gray-950">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold text-gray-900 dark:text-white">Invalid login link</h1>
        <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
          Your login link appears to be incorrect. Please ask your restaurant manager to share the
          correct staff login URL.
        </p>
        <Button asChild className="mt-6 w-full rounded-lg bg-indigo-600 hover:bg-indigo-700">
          <Link to="/">Go to ReserveBites</Link>
        </Button>
      </div>
    </div>
  );
};

export default StaffLoginInvalid;
