import { useLocation } from 'react-router-dom';

import { useActiveOrder } from '@/context/ActiveOrderContext';
import { cn } from '@/lib/utils';

import BottomNav from './BottomNav';
import Header from './Header';
import LiveOrderBar from './LiveOrderBar';
import SiteFooter from './SiteFooter';

const AppLayout = ({ children }: { children: React.ReactNode }) => {
  const { activeOrder } = useActiveOrder();
  const { pathname } = useLocation();

  const onTrackingPage =
    pathname.startsWith('/order-tracking/') || pathname.startsWith('/pickup-tracking/');
  const onOrderDetail = /^\/orders\/[^/]+/.test(pathname);
  const onRestaurantDetail = pathname.startsWith('/restaurant/');
  // Match LiveOrderBar visibility so we don't reserve empty space when it's hidden.
  const showLiveBar =
    Boolean(activeOrder) && !onTrackingPage && !onOrderDetail && !onRestaurantDetail;

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main
        className={cn(
          'flex-1 md:pb-0',
          showLiveBar ? 'pb-32' : 'pb-24',
        )}
      >
        {children}
      </main>
      <SiteFooter />
      <LiveOrderBar />
      <BottomNav />
    </div>
  );
};

export default AppLayout;
