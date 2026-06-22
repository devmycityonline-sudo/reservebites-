import { useNavigate, useParams } from 'react-router-dom';
import { MapPin } from 'lucide-react';

import RequireAuth from '@/components/auth/RequireAuth';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';

const SelectBranchContent = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const branches = user?.branches ?? [];
  const restaurantName = user?.restaurant?.name ?? 'Restaurant';

  const handleSelect = (branchCode: string) => {
    navigate(`/restaurant/${slug}/branch/${branchCode}/dashboard`);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-4xl px-4 py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Select Branch</h1>
          <p className="mt-1 text-sm text-gray-500">
            Choose a branch to manage for <span className="font-medium text-[#FF4500]">{restaurantName}</span>
          </p>
        </div>

        {branches.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
            <p className="text-sm text-gray-500">No branches available for this restaurant.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {branches.map((branch) => (
              <div
                key={branch.id}
                className="rounded-xl border border-gray-200 bg-white p-5 transition hover:border-[#FF4500]/30 hover:shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-orange-50 p-2">
                    <MapPin className="h-5 w-5 text-[#FF4500]" />
                  </div>
                  <div className="flex-1">
                    <h2 className="font-semibold text-gray-900">{branch.name}</h2>
                    <p className="text-sm text-gray-500">{branch.branch_code}</p>
                  </div>
                </div>
                <Button
                  className="mt-4 w-full bg-[#FF4500] text-white hover:bg-[#e63e00]"
                  onClick={() => handleSelect(branch.branch_code)}
                >
                  Manage →
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const SelectBranch = () => (
  <RequireAuth redirectTo="/restaurant/login">
    <SelectBranchContent />
  </RequireAuth>
);

export default SelectBranch;
