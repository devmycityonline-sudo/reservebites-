import type { DragEvent } from "react";

import type { TableShape, TableStatus } from "@/types/table";
import {
  CHAIR_HEIGHT,
  CHAIR_WIDTH,
  FLOOR_PLAN_NODE_HEIGHT,
  FLOOR_PLAN_NODE_WIDTH,
  getReferenceChairLayout,
  type ChairSeat,
} from "@/lib/tableChairLayout";
import { cn } from "@/lib/utils";

const CHAIR_FILL = "#e2e8f0";
const CHAIR_STROKE = "#94a3b8";
const CHAIR_BACK = "#cbd5e1";

/** Floor-plan fills: available / occupied / reserved (+ cleaning & inactive quieter). */
function getStatusTheme(status: TableStatus): { fill: string; stroke: string; text: string } {
  switch (status) {
    case "occupied":
      return { fill: "#fecaca", stroke: "#ef4444", text: "#991b1b" };
    case "reserved":
      return { fill: "#fde68a", stroke: "#f59e0b", text: "#92400e" };
    case "cleaning":
      return { fill: "#e2e8f0", stroke: "#94a3b8", text: "#475569" };
    case "inactive":
      return { fill: "#f8fafc", stroke: "#cbd5e1", text: "#94a3b8" };
    default:
      return { fill: "#bbf7d0", stroke: "#22c55e", text: "#166534" };
  }
}

function ChairGraphic({ seat, dimmed }: { seat: ChairSeat; dimmed?: boolean }) {
  const halfW = CHAIR_WIDTH / 2;
  const halfH = CHAIR_HEIGHT / 2;
  const opacity = dimmed ? 0.35 : 0.85;

  return (
    <g transform={`translate(${seat.cx} ${seat.cy}) rotate(${seat.rotate})`} opacity={opacity}>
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

type FloorPlanTableNodeProps = {
  tableNumber: string;
  shape: TableShape;
  capacity: number;
  status: TableStatus;
  merged?: boolean;
  isPrimary?: boolean;
  selected?: boolean;
  mergeSelected?: boolean;
  /** Soften member tables inside a merged group (group outline carries the label). */
  mergeMember?: boolean;
  floorName?: string | null;
  groupLabel?: string | null;
  groupCapacity?: { min: number; max: number } | null;
  guestCount?: number | null;
  updatedAt?: string | null;
  title?: string;
  className?: string;
  onClick?: () => void;
  draggable?: boolean;
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd?: (event: DragEvent<HTMLButtonElement>) => void;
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
  mergeMember = false,
  floorName,
  groupCapacity,
  title,
  className,
  onClick,
  draggable = false,
  onDragStart,
  onDragEnd,
}: FloorPlanTableNodeProps) => {
  const theme = getStatusTheme(status);
  // Primary shows combined group max; secondary members show a "Merged" hint only.
  const showCombinedSeats = Boolean(isPrimary && groupCapacity?.max != null);
  const showMergedMemberLabel = Boolean(merged && !isPrimary);
  const seatCount = showCombinedSeats ? groupCapacity!.max : capacity;
  const chairs = getReferenceChairLayout(shape, Math.min(seatCount, 12));
  const dimmed = status === "inactive" || mergeMember || showMergedMemberLabel;

  const handleDragStart = (event: DragEvent<HTMLButtonElement>) => {
    if (!draggable) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onDragStart?.(event);
  };

  const handleDragEnd = (event: DragEvent<HTMLButtonElement>) => {
    if (!draggable) return;
    onDragEnd?.(event);
  };

  const stroke = merged ? "#7c3aed" : theme.stroke;
  const strokeWidth = merged ? 2.5 : 1.75;

  const tableBody =
    shape === "round" ? (
      <circle cx="55" cy="50" r="26" fill={theme.fill} stroke={stroke} strokeWidth={strokeWidth} />
    ) : shape === "rectangle" ? (
      <rect
        x="14"
        y="36"
        width="82"
        height="28"
        rx="12"
        fill={theme.fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    ) : (
      <rect
        x="25"
        y="22"
        width="60"
        height="56"
        rx="16"
        fill={theme.fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    );

  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onClick={onClick}
      title={title}
      className={cn(
        "relative block select-none transition-all duration-200 focus:outline-none",
        draggable ? "cursor-grab active:cursor-grabbing hover:-translate-y-0.5" : "cursor-pointer",
        selected && "scale-[1.04]",
        mergeMember && "opacity-80",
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
            stroke={mergeSelected ? "#7c3aed" : "#ea580c"}
            strokeWidth="2"
          />
        )}
      </svg>

      <span
        className="pointer-events-none absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 text-base font-bold leading-none"
        style={{ color: theme.text }}
      >
        {tableNumber}
      </span>

      <span
        className="pointer-events-none absolute left-1/2 top-[58%] -translate-x-1/2 text-[10px] font-semibold tabular-nums"
        style={{ color: theme.text, opacity: 0.85 }}
      >
        {showMergedMemberLabel ? "Merged" : `${seatCount} seats`}
      </span>

      {floorName ? (
        <span className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 rounded bg-slate-700/90 px-1.5 py-0.5 text-[8px] font-medium text-white">
          {floorName}
        </span>
      ) : null}
    </button>
  );
};

export default FloorPlanTableNode;
