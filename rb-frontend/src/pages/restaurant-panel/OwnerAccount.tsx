import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Loader2, UserCircle2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import OwnerPanelLayout from '@/components/panel/OwnerPanelLayout';
import SubscriptionOverviewSection from '@/components/restaurant-panel/SubscriptionOverviewSection';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/AuthContext';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { patchStoredOwnerUser } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { ownerMeApi } from '@/services/ownerMeApi';

type AccountTab = 'profile' | 'subscription';

const OwnerAccount = () => {
  const owner = useOwnerPanelContext();
  const restaurantId = owner?.restaurantId ?? null;
  const { setUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') === 'subscription' ? 'subscription' : 'profile') as AccountTab;

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const profileQuery = useQuery({
    queryKey: ['owner-me'],
    queryFn: () => ownerMeApi.get(),
    enabled: tab === 'profile',
  });

  useEffect(() => {
    if (!profileQuery.data) return;
    setFullName(profileQuery.data.full_name);
    setPhone(profileQuery.data.phone);
    setEmail(profileQuery.data.email);
  }, [profileQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      ownerMeApi.update({
        full_name: fullName.trim(),
        phone: phone.trim(),
      }),
    onSuccess: (data) => {
      const updated = patchStoredOwnerUser({
        full_name: data.full_name,
        phone: data.phone,
      });
      if (updated) setUser(updated);
      toast.success('Profile updated');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save profile'),
  });

  const setTab = (next: AccountTab) => {
    setParams(next === 'profile' ? {} : { tab: next });
  };

  return (
    <OwnerPanelLayout>
      <div className="space-y-6 pb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Account</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Account settings</h1>
          <p className="mt-1 text-sm text-slate-500">Your personal details and subscription.</p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              { id: 'profile' as const, label: 'Profile' },
              { id: 'subscription' as const, label: 'Subscription' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn(
                'rounded-lg px-4 py-2 text-sm font-medium transition',
                tab === item.id ? 'bg-orange-500 text-white' : 'text-slate-600 hover:text-slate-900',
              )}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'profile' ? (
          <section className="max-w-xl rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50">
                <UserCircle2 className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Your profile</h2>
                <p className="text-xs text-slate-500">Name and contact for your owner account.</p>
              </div>
            </div>
            {profileQuery.isLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <Label htmlFor="owner-full-name">Full name</Label>
                  <Input
                    id="owner-full-name"
                    className="mt-1.5 rounded-xl"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="owner-email">Email</Label>
                  <Input
                    id="owner-email"
                    className="mt-1.5 rounded-xl bg-slate-50"
                    value={email}
                    readOnly
                    disabled
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    Email is tied to your login and cannot be changed here.
                  </p>
                </div>
                <div>
                  <Label htmlFor="owner-phone">Phone</Label>
                  <Input
                    id="owner-phone"
                    className="mt-1.5 rounded-xl"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91…"
                  />
                </div>
                <Button
                  className="rounded-xl bg-orange-500 hover:bg-orange-600"
                  disabled={saveMutation.isPending || !fullName.trim()}
                  onClick={() => saveMutation.mutate()}
                >
                  {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Save profile
                </Button>
              </div>
            )}
          </section>
        ) : restaurantId ? (
          <SubscriptionOverviewSection restaurantId={restaurantId} />
        ) : (
          <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500">
            Select a restaurant to view subscription details.
          </div>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerAccount;
