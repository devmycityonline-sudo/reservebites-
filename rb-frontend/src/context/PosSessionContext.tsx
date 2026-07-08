import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';


import type { PosCartItem } from '@/lib/posMenu';
import { parseDeliveryCustomerFromOrder, type PosOrderDetail } from '@/lib/posSession';
import type { TakeawayOrder } from '@/types/order';
import type {
  PosDeliveryCustomer,
  PosBill,
  PosOrderType,
  PosPaymentMethod,
  PosSessionPhase,
  PosVehicleInfo,
} from '@/types/pos';
import type { Table } from '@/types/table';

type PosSessionContextValue = {
  orderType: PosOrderType;
  setOrderType: (type: PosOrderType) => void;
  phase: PosSessionPhase;
  selectedTable: Table | null;
  guestCount: number;
  setGuestCount: (n: number) => void;
  cart: PosCartItem[];
  setCart: React.Dispatch<React.SetStateAction<PosCartItem[]>>;
  activeOrder: TakeawayOrder | null;
  activeBill: PosBill | null;
  sessionStartedAt: Date | null;
  selectTable: (table: Table | null, guestCount?: number) => void;
  setSelectedTable: (table: Table | null) => void;
  resumeTableOrder: (
    table: Table,
    order: TakeawayOrder,
    bill: PosBill | null,
    phase: PosSessionPhase,
  ) => void;
  restorePosOrder: (
    detail: PosOrderDetail,
    options: { table?: Table | null; phase: PosSessionPhase },
  ) => void;
  startTakeawaySession: () => void;
  deliveryCustomer: PosDeliveryCustomer;
  setDeliveryCustomer: React.Dispatch<React.SetStateAction<PosDeliveryCustomer>>;
  vehicleInfo: PosVehicleInfo;
  setVehicleInfo: React.Dispatch<React.SetStateAction<PosVehicleInfo>>;
  resetSession: () => void;
  setActiveOrder: (order: TakeawayOrder | null) => void;
  setActiveBill: (bill: PosBill | null) => void;
  advancePhase: (phase: PosSessionPhase) => void;
  canAddItems: boolean;
  canSendKitchen: boolean;
  canGenerateBill: boolean;
  canPay: boolean;
  canClose: boolean;
  showMenu: boolean;
  showTableFloor: boolean;
  showDriveThroughQueue: boolean;
};

const PosSessionContext = createContext<PosSessionContextValue | null>(null);

export function PosSessionProvider({ children }: { children: ReactNode }) {
  const [orderType, setOrderTypeRaw] = useState<PosOrderType>('dine_in');
  const [phase, setPhase] = useState<PosSessionPhase>('idle');
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [guestCount, setGuestCount] = useState(2);
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [activeOrder, setActiveOrder] = useState<TakeawayOrder | null>(null);
  const [activeBill, setActiveBill] = useState<PosBill | null>(null);
  const [sessionStartedAt, setSessionStartedAt] = useState<Date | null>(null);
  const [deliveryCustomer, setDeliveryCustomer] = useState<PosDeliveryCustomer>({
    name: '',
    phone: '',
    address: '',
    city: '',
  });
  const [vehicleInfo, setVehicleInfo] = useState<PosVehicleInfo>({
    number: '',
    color: '',
    type: 'sedan',
  });

  const resetSession = useCallback(() => {
    setPhase('idle');
    setSelectedTable(null);
    setCart([]);
    setActiveOrder(null);
    setActiveBill(null);
    setSessionStartedAt(null);
    setGuestCount(2);
    setDeliveryCustomer({ name: '', phone: '', address: '', city: '' });
    setVehicleInfo({ number: '', color: '', type: 'sedan' });
  }, []);

  const setOrderType = useCallback(
    (type: PosOrderType) => {
      setOrderTypeRaw(type);
      resetSession();
    },
    [resetSession],
  );

  const selectTable = useCallback((table: Table | null, guestCountOverride?: number) => {
    setSelectedTable(table);
    setCart([]);
    setActiveOrder(null);
    setActiveBill(null);
    if (table) {
      const nextGuestCount = Math.min(
        Math.max(guestCountOverride ?? 1, 1),
        Math.max(table.capacity, 1),
      );
      setGuestCount(nextGuestCount);
      setPhase('draft');
      setSessionStartedAt(new Date());
    } else {
      setPhase('idle');
      setSessionStartedAt(null);
    }
  }, []);

  const resumeTableOrder = useCallback(
    (
      table: Table,
      order: TakeawayOrder,
      bill: PosBill | null,
      nextPhase: PosSessionPhase,
    ) => {
      setSelectedTable(table);
      setCart([]);
      setActiveOrder(order);
      setActiveBill(bill);
      setGuestCount(Math.min(
        Math.max(order.number_of_guests ?? 1, 1),
        Math.max(table.capacity, 1),
      ));
      setPhase(nextPhase);
      setSessionStartedAt(new Date(order.created_at));
    },
    [],
  );

  const restorePosOrder = useCallback(
    (
      detail: PosOrderDetail,
      options: { table?: Table | null; phase: PosSessionPhase },
    ) => {
      setOrderTypeRaw(detail.service_type as PosOrderType);
      setSelectedTable(options.table ?? null);
      setCart([]);
      setActiveOrder(detail);
      setActiveBill(detail.active_bill ?? null);
      setGuestCount(Math.max(detail.number_of_guests ?? 1, 1));
      setPhase(options.phase);
      setSessionStartedAt(new Date(detail.created_at));

      if (detail.service_type === 'delivery') {
        setDeliveryCustomer(parseDeliveryCustomerFromOrder(detail));
        setVehicleInfo({ number: '', color: '', type: 'sedan' });
      } else if (detail.service_type === 'drive_through') {
        setDeliveryCustomer({ name: '', phone: '', address: '', city: '' });
        setVehicleInfo({
          number: detail.customer_vehicle_number || '',
          color: detail.customer_vehicle_color || '',
          type: detail.customer_vehicle_type || 'sedan',
        });
      } else {
        setDeliveryCustomer({ name: '', phone: '', address: '', city: '' });
        setVehicleInfo({ number: '', color: '', type: 'sedan' });
      }
    },
    [],
  );

  const startTakeawaySession = useCallback(() => {
    setSelectedTable(null);
    setCart([]);
    setActiveOrder(null);
    setActiveBill(null);
    setDeliveryCustomer({ name: '', phone: '', address: '', city: '' });
    setVehicleInfo({ number: '', color: '', type: 'sedan' });
    setPhase('draft');
    setSessionStartedAt(new Date());
  }, []);

  const advancePhase = useCallback((next: PosSessionPhase) => {
    setPhase(next);
  }, []);

  const showTableFloor = orderType === 'dine_in' && phase === 'idle';
  const showDriveThroughQueue = orderType === 'drive_through' && phase === 'idle';
  const showMenu =
    !showTableFloor &&
    !showDriveThroughQueue &&
    (orderType !== 'dine_in' || selectedTable !== null || phase !== 'idle');

  const canAddItems = phase === 'draft' || phase === 'kitchen';
  const canSendKitchen = phase === 'draft' && cart.length > 0;
  const canGenerateBill = phase === 'kitchen' && Boolean(activeOrder) && !activeBill;
  const canPay = phase === 'billing' && Boolean(activeOrder) && Boolean(activeBill);
  const canClose = phase === 'paid';

  const value = useMemo(
    () => ({
      orderType,
      setOrderType,
      phase,
      selectedTable,
      guestCount,
      setGuestCount,
      cart,
      setCart,
      activeOrder,
      activeBill,
      sessionStartedAt,
      selectTable,
      setSelectedTable,
      resumeTableOrder,
      restorePosOrder,
      startTakeawaySession,
      resetSession,
      setActiveOrder,
      setActiveBill,
      advancePhase,
      deliveryCustomer,
      setDeliveryCustomer,
      vehicleInfo,
      setVehicleInfo,
      canAddItems,
      canSendKitchen,
      canGenerateBill,
      canPay,
      canClose,
      showMenu,
      showTableFloor,
      showDriveThroughQueue,
    }),
    [
      orderType,
      setOrderType,
      phase,
      selectedTable,
      guestCount,
      cart,
      activeOrder,
      activeBill,
      sessionStartedAt,
      selectTable,
      setSelectedTable,
      resumeTableOrder,
      restorePosOrder,
      startTakeawaySession,
      resetSession,
      advancePhase,
      deliveryCustomer,
      vehicleInfo,
      canAddItems,
      canSendKitchen,
      canGenerateBill,
      canPay,
      canClose,
      showMenu,
      showTableFloor,
      showDriveThroughQueue,
    ],
  );

  return <PosSessionContext.Provider value={value}>{children}</PosSessionContext.Provider>;
}

export function usePosSession() {
  const ctx = useContext(PosSessionContext);
  if (!ctx) throw new Error('usePosSession must be used within PosSessionProvider');
  return ctx;
}

export type { PosPaymentMethod };
