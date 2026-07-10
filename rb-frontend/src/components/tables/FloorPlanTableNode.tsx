import type { DragEvent } from 'react';
import { CalendarDays, Link2, UtensilsCrossed } from 'lucide-react';

import type { TableShape, TableStatus } from '@/types/table';
import {
  CHAIR_HEIGHT,
  CHAIR_WIDTH,
  FLOOR_PLAN_NODE_HEIGHT,
  FLOOR_PLAN_NODE_WIDTH,
  getOccupiedDurationLabel,
  getReferenceChairLayout,
  type ChairSeat,
} from '@/lib/tableChairLayout';
import { cn } from '@/lib/utils';

const CHAIR_FILL = '#fde68a';
const CHAIR_STROKE = '#f59e0b';
const CHAIR_BACK = '#fcd34d';

function ChairGraphic({ seat, dimmed }: { seat: ChairSeat; dimmed?: boolean }) {
  const halfW = CHAIR_WIDTH / 2;
  const halfH = CHAIR_HEIGHT / 2;
  const opacity = dimmed ? 0.4 : 1;

  return (
    <g transform={`translate(${seat.cx} ${seat.cy}) rotate(${seat.rotate})`} opacity={opacity}>
      {/* seat */}
      <rect
        x={-halfW}
        y={-halfH}
        width={CHAIR_WIDTH}
        height={CHAIR_HEIGHT}
        rx="3"
        fill={CHAIR_FILL}
        stroke={CHAIR_STROKE}
        strokeWidth="0.75"
      />
      {/* backrest */}
      <rect
        x={-halfW + 1}
        y={-halfH - 3}
        width={CHAIR_WIDTH - 2}
        height="3"
        rx="1.5"
        fill={CHAIR_BACK}
        stroke={CHAIR_STROKE}
        strokeWidth="0.5"
      />
    </g>
  );
}

type TableTheme = {
  fill: string;
  stroke: string;
  text: string;
  showGuestBadge: boolean;
  showDuration: boolean;
  showReserveBadge: boolean;
};

function getTableTheme(status: TableStatus, merged: boolean): TableTheme {
  if (merged) {
    return {
      fill: '#f5f3ff',
      stroke: '#c4b5fd',
      text: '#6d28d9',
      showGuestBadge: false,
      showDuration: false,
      showReserveBadge: false,
    };
  }
  switch (status) {
    case 'occupied':
      return {
        fill: '#ffedd5',
        stroke: '#fdba74',
        text: '#c2410c',
        showGuestBadge: true,
        showDuration: true,
        showReserveBadge: false,
      };
    case 'reserved':
      return {
        fill: '#f3e8ff',
        stroke: '#d8b4fe',
        text: '#7c3aed',
        showGuestBadge: false,
        showDuration: false,
        showReserveBadge: true,
      };
    case 'cleaning':
      return {
        fill: '#e0f2fe',
        stroke: '#7dd3fc',
        text: '#0369a1',
        showGuestBadge: false,
        showDuration: false,
        showReserveBadge: false,
      };
    case 'inactive':
      return {
        fill: '#f8fafc',
        stroke: '#cbd5e1',
        text: '#94a3b8',
        showGuestBadge: false,
        showDuration: false,
        showReserveBadge: false,
      };
    default:
      return {
        fill: '#f3e8ff',
        stroke: '#d8b4fe',
        text: '#7c3aed',
        showGuestBadge: false,
        showDuration: false,
        showReserveBadge: false,
      };
  }
}

type FloorPlanTableNodeProps = {
  tableNumber: string;
  shape: TableShape;
  capacity: number;
  status: TableStatus;
  merged?: boolean;
  isPrimary?: boolean;
  selected?: boolean;
  mergeSelected?: boolean;
  floorName?: string | null;
  groupLabel?: string | null;
  groupCapacity?: { min: number; max: number } | null;
  guestCount?: number | null;
  updatedAt?: string | null;
  className?: string;
  onClick?: () => void;
  draggable?: boolean;
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void;
};

const FloorPlanTableNode = ({
  tableNumber,
  shape,
  capacity,
  status,
  merged = false,
  isPrimary = false,
  selected = false,
  mergeSelected = false,
  floorName,
  groupLabel,
  groupCapacity,
  guestCount,
  updatedAt,
  className,
  onClick,
  draggable = false,
  onDragStart,
}: FloorPlanTableNodeProps) => {
  const theme = getTableTheme(status, merged);
  const seatCount = groupCapacity?.max ?? capacity;
  const chairs = getReferenceChairLayout(shape, seatCount);
  const durationLabel = theme.showDuration ? getOccupiedDurationLabel(updatedAt) : null;
  const displayGuests = guestCount && guestCount > 0 ? guestCount : null;
  const dimmed = status === 'inactive';

  const handleDragStart = (event: DragEvent<HTMLButtonElement>) => {
    if (!draggable) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onDragStart?.(event);
  };

  const tableBody =
    shape === 'round' ? (
      <circle cx="55" cy="50" r="26" fill={theme.fill} stroke={theme.stroke} strokeWidth="1.75" />
    ) : shape === 'rectangle' ? (
      <rect x="14" y="36" width="82" height="28" rx="12" fill={theme.fill} stroke={theme.stroke} strokeWidth="1.75" />
    ) : (
      <rect x="25" y="22" width="60" height="56" rx="16" fill={theme.fill} stroke={theme.stroke} strokeWidth="1.75" />
    );

  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={handleDragStart}
      onClick={onClick}
      className={cn(
        'relative block select-none transition-all duration-200 focus:outline-none',
        draggable ? 'cursor-grab active:cursor-grabbing hover:-translate-y-0.5' : 'cursor-pointer',
        selected && 'scale-[1.04]',
        className,
      )}
      style={{ width: FLOOR_PLAN_NODE_WIDTH, height: FLOOR_PLAN_NODE_HEIGHT }}
    >
      <svg viewBox="0 0 110 112" className="h-full w-full overflow-visible" aria-hidden>
        {tableBody}
        {chairs.map((chair, index) => (
          <ChairGraphic key={index} seat={chair} dimmed={dimmed} />
        ))}
        {(selected || mergeSelected) && (
          <rect
            x="8"
            y="8"
            width="94"
            height="96"
            rx="18"
            fill="none"
            stroke={mergeSelected ? '#7c3aed' : '#f97316'}
            strokeWidth="2"
            strokeDasharray={merged ? '4 3' : undefined}
          />
        )}
      </svg>

      <span
        className="pointer-events-none absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 text-lg font-bold leading-none"
        style={{ color: theme.text }}
      >
        {tableNumber}
      </span>

      {theme.showGuestBadge && displayGuests ? (
        <span className="pointer-events-none absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-orange-500 text-[10px] font-bold text-white shadow-sm">
          {displayGuests}
        </span>
      ) : null}

      {theme.showReserveBadge ? (
        <span className="pointer-events-none absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 text-white shadow-sm">
          <CalendarDays className="h-3 w-3" />
        </span>
      ) : null}

      {status === 'available' && !merged ? (
        <span className="pointer-events-none absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 text-white shadow-sm">
          <UtensilsCrossed className="h-3 w-3" />
        </span>
      ) : null}

      {durationLabel ? (
        <span className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 rounded-full bg-orange-500 px-2 py-0.5 text-[9px] font-bold text-white shadow-sm">
          {durationLabel}
        </span>
      ) : null}

      {merged && groupLabel ? (
        <span className="pointer-events-none absolute -top-1 left-1/2 flex max-w-full -translate-x-1/2 items-center gap-0.5 rounded-full bg-violet-600 px-1.5 py-0.5 text-[8px] font-bold text-white shadow">
          <Link2 className="h-2 w-2 shrink-0" />
          <span className="truncate">{groupLabel}</span>
        </span>
      ) : null}

      {merged && isPrimary ? (
        <span className="pointer-events-none absolute bottom-0 right-0 rounded bg-violet-600 px-1 py-0.5 text-[7px] font-bold uppercase text-white">
          Primary
        </span>
      ) : null}

      {floorName ? (
        <span className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 rounded bg-slate-700 px-1.5 py-0.5 text-[8px] font-medium text-white">
          {floorName}
        </span>
      ) : null}
    </button>
  );
};

export default FloorPlanTableNode;
