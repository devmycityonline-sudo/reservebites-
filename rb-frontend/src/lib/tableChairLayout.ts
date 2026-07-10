import type { TableShape } from '@/types/table';

export const FLOOR_PLAN_NODE_WIDTH = 110;
export const FLOOR_PLAN_NODE_HEIGHT = 112;

export type ChairSeat = {
  cx: number;
  cy: number;
  rotate: number;
};

export const CHAIR_WIDTH = 14;
export const CHAIR_HEIGHT = 8;

/** Square table geometry inside the 110x112 viewBox. */
const SQUARE = {
  cx: 55,
  cy: 50,
  left: 25,
  right: 85,
  top: 22,
  bottom: 78,
  gap: 8,
  spread: 13,
};

function distributeSquareChairs(count: number): ChairSeat[] {
  const { cx, cy, gap, spread } = SQUARE;
  const topY = SQUARE.top - gap;
  const bottomY = SQUARE.bottom + gap;
  const leftX = SQUARE.left - gap;
  const rightX = SQUARE.right + gap;

  switch (count) {
    case 1:
      return [{ cx, cy: topY, rotate: 0 }];
    case 2:
      return [
        { cx, cy: topY, rotate: 0 },
        { cx, cy: bottomY, rotate: 180 },
      ];
    case 3:
      return [
        { cx, cy: topY, rotate: 0 },
        { cx: leftX, cy, rotate: -90 },
        { cx: rightX, cy, rotate: 90 },
      ];
    case 4:
      return [
        { cx, cy: topY, rotate: 0 },
        { cx: rightX, cy, rotate: 90 },
        { cx, cy: bottomY, rotate: 180 },
        { cx: leftX, cy, rotate: -90 },
      ];
    case 5:
      return [
        { cx: cx - spread, cy: topY, rotate: 0 },
        { cx: cx + spread, cy: topY, rotate: 0 },
        { cx: rightX, cy, rotate: 90 },
        { cx, cy: bottomY, rotate: 180 },
        { cx: leftX, cy, rotate: -90 },
      ];
    case 6:
      return [
        { cx: cx - spread, cy: topY, rotate: 0 },
        { cx: cx + spread, cy: topY, rotate: 0 },
        { cx: rightX, cy, rotate: 90 },
        { cx: leftX, cy, rotate: -90 },
        { cx: cx - spread, cy: bottomY, rotate: 180 },
        { cx: cx + spread, cy: bottomY, rotate: 180 },
      ];
    case 7:
      return [
        { cx: cx - spread * 1.15, cy: topY, rotate: 0 },
        { cx, cy: topY, rotate: 0 },
        { cx: cx + spread * 1.15, cy: topY, rotate: 0 },
        { cx: rightX, cy, rotate: 90 },
        { cx: leftX, cy, rotate: -90 },
        { cx: cx - spread, cy: bottomY, rotate: 180 },
        { cx: cx + spread, cy: bottomY, rotate: 180 },
      ];
    case 8:
      return [
        { cx: cx - spread * 1.2, cy: topY, rotate: 0 },
        { cx: cx - spread * 0.35, cy: topY, rotate: 0 },
        { cx: cx + spread * 0.35, cy: topY, rotate: 0 },
        { cx: cx + spread * 1.2, cy: topY, rotate: 0 },
        { cx: rightX, cy, rotate: 90 },
        { cx: leftX, cy, rotate: -90 },
        { cx: cx - spread, cy: bottomY, rotate: 180 },
        { cx: cx + spread, cy: bottomY, rotate: 180 },
      ];
    default:
      return distributeSquareChairs(4);
  }
}

function distributeRoundChairs(count: number): ChairSeat[] {
  const cx = 55;
  const cy = 50;
  const radius = 34;
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    return {
      cx: cx + Math.cos(angle) * radius,
      cy: cy + Math.sin(angle) * radius,
      rotate: (angle * 180) / Math.PI + 90,
    };
  });
}

function distributeRectangleChairs(count: number): ChairSeat[] {
  const top = Math.ceil(count / 2);
  const bottom = count - top;
  const left = 18;
  const right = 92;
  const topY = 16;
  const bottomY = 88;
  const chairs: ChairSeat[] = [];

  for (let index = 0; index < top; index += 1) {
    chairs.push({
      cx: left + ((index + 1) * (right - left)) / (top + 1),
      cy: topY,
      rotate: 0,
    });
  }
  for (let index = 0; index < bottom; index += 1) {
    chairs.push({
      cx: left + ((index + 1) * (right - left)) / (bottom + 1),
      cy: bottomY,
      rotate: 180,
    });
  }
  return chairs;
}

export function getReferenceChairLayout(shape: TableShape, capacity: number): ChairSeat[] {
  const count = Math.min(Math.max(capacity, 1), 8);
  if (shape === 'round') return distributeRoundChairs(count);
  if (shape === 'rectangle') return distributeRectangleChairs(count);
  return distributeSquareChairs(count);
}

export function nextFloorPlanPosition(existingCount: number, index = 0) {
  const cols = 5;
  const slot = existingCount + index;
  return {
    position_x: 16 + (slot % cols) * (FLOOR_PLAN_NODE_WIDTH + 22),
    position_y: 16 + Math.floor(slot / cols) * (FLOOR_PLAN_NODE_HEIGHT + 26),
  };
}

export function getOccupiedDurationLabel(updatedAt?: string | null): string | null {
  if (!updatedAt) return null;
  const started = new Date(updatedAt).getTime();
  if (Number.isNaN(started)) return null;
  const minutes = Math.max(1, Math.round((Date.now() - started) / 60_000));
  return `~${minutes}m`;
}
