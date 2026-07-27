import { useLocation, useNavigate } from 'react-router-dom';

import { useActiveOrder } from '@/context/ActiveOrderContext';

const STATUS_LABEL: Record<string, string> = {
  pending: 'Waiting for restaurant',
  accepted: 'Order accepted',
  confirmed: 'Order confirmed',
  preparing: 'Being prepared',
  ready: 'Order ready',
  out_for_delivery: 'On the way',
  ready_for_pickup: 'Ready for pickup',
  picked_up: 'Picked up',
};

const DINE_IN_STATUS_LABEL: Record<string, string> = {
  pending: 'Waiting for restaurant',
  accepted: 'Kitchen accepted your order',
  confirmed: 'Kitchen accepted your order',
  preparing: 'Being prepared',
  ready: 'Ready to serve',
  ready_for_pickup: 'Ready to serve',
  picked_up: 'Served',
  completed: 'Enjoy your meal',
};

const STATUS_BG: Record<string, string> = {
  pending: 'bg-yellow-500',
  accepted: 'bg-blue-500',
  confirmed: 'bg-blue-500',
  preparing: 'bg-orange-500',
  ready: 'bg-green-600',
  out_for_delivery: 'bg-green-500',
  ready_for_pickup: 'bg-green-600',
  picked_up: 'bg-green-500',
};

const SERVICE_LABEL: Record<string, string> = {
  delivery: 'Delivery',
  takeaway: 'Takeaway',
  drive_through: 'Drive-through',
  dine_in: 'Dine-in',
};

const LiveOrderBar = () => {
  const { activeOrder } = useActiveOrder();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  if (!activeOrder) return null;

  if (
    pathname.startsWith('/order-tracking/') ||
    pathname.startsWith('/pickup-tracking/') ||
    pathname.startsWith('/restaurant/') ||
    pathname.startsWith('/table/') ||
    /^\/orders\/[^/]+/.test(pathname)
  ) {
    return null;
  }

  const isDineIn = activeOrder.service_type === 'dine_in';
  const labelMap = isDineIn ? DINE_IN_STATUS_LABEL : STATUS_LABEL;
  const label = labelMap[activeOrder.status] ?? STATUS_LABEL[activeOrder.status] ?? activeOrder.status.replace(/_/g, ' ');
  const bg = STATUS_BG[activeOrder.status] ?? 'bg-gray-700';
  const serviceLabel = SERVICE_LABEL[activeOrder.service_type] ?? 'Order';
  const subtitle = activeOrder.restaurant_name
    ? `${serviceLabel} · ${activeOrder.restaurant_name}`
    : serviceLabel;

  const isReady =
    activeOrder.status === 'ready' || activeOrder.status === 'ready_for_pickup';
  const showEta =
    !isReady &&
    activeOrder.estimated_minutes != null &&
    activeOrder.estimated_minutes > 0;

  const trackingPath =
    activeOrder.service_type === 'delivery'
      ? `/order-tracking/${activeOrder.order_number}`
      : `/pickup-tracking/${activeOrder.order_number}`;

  return (
    <div
      role="button"
      tabIndex={0}
      className={`fixed bottom-16 left-0 right-0 z-40 ${bg} text-white px-4 py-3 flex items-center justify-between shadow-2xl cursor-pointer active:opacity-90 transition-opacity md:hidden`}
      onClick={() => navigate(trackingPath)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate(trackingPath);
        }
      }}
    >
      <div className="flex flex-col leading-tight min-w-0 pr-3">
        <span className="text-[11px] font-medium opacity-80 truncate">
          {subtitle}
        </span>
        <span className="text-sm font-bold mt-0.5">{label}</span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {showEta ? (
          <div className="text-right leading-tight">
            <span className="text-2xl font-extrabold tabular-nums">
              {activeOrder.estimated_minutes}
            </span>
            <span className="text-xs ml-1 opacity-75">mins</span>
          </div>
        ) : isReady ? (
          <span className="text-xs font-semibold opacity-95 whitespace-nowrap">
            {isDineIn ? 'Serve soon' : 'Pick up now'}
          </span>
        ) : null}
        <span className="text-xs opacity-90 underline whitespace-nowrap">Track →</span>
      </div>
    </div>
  );
};

export default LiveOrderBar;
