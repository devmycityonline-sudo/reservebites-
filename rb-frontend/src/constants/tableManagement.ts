import type { TableShape, TableStatus } from '@/types/table';

export const STATUS_LABELS: Record<TableStatus, string> = {
  available: 'Available',
  reserved: 'Reserved',
  occupied: 'Occupied',
  cleaning: 'Cleaning',
  inactive: 'Inactive',
};

export const STATUS_TONE: Record<TableStatus, 'green' | 'red' | 'amber' | 'slate'> = {
  available: 'green',
  reserved: 'amber',
  occupied: 'red',
  cleaning: 'amber',
  inactive: 'slate',
};

export const STATUS_CARD_CLASS: Record<TableStatus, string> = {
  available: 'border-emerald-300 bg-emerald-50',
  reserved: 'border-amber-300 bg-amber-50',
  occupied: 'border-red-300 bg-red-50',
  cleaning: 'border-sky-300 bg-sky-50',
  inactive: 'border-slate-300 bg-slate-100 opacity-70 border-dashed',
};

export const SHAPE_CLASS: Record<TableShape, string> = {
  square: 'min-w-[4.5rem] rounded-2xl',
  round: 'min-w-[4.5rem] rounded-full aspect-square',
  rectangle: 'min-w-[6.5rem] rounded-xl',
};

export const TABLE_CARD_WIDTH = 110;
export const TABLE_CARD_HEIGHT = 112;
export const MERGE_GROUP_PADDING = 12;

export function getNextStatus(current: TableStatus): TableStatus | null {
  return (
    {
      reserved: "occupied",
      occupied: "cleaning",
      cleaning: "available",
    } as const
  )[current] ?? null;
}

export function tablePartyCapacity(table: {
  capacity: number;
  min_capacity: number;
  merged_group_capacity: number | null;
  merged_group_min_capacity: number | null;
  merge_group_id: string | null;
}) {
  if (table.merge_group_id && table.merged_group_capacity != null) {
    return {
      min: table.merged_group_min_capacity ?? table.min_capacity,
      max: table.merged_group_capacity,
    };
  }
  return { min: table.min_capacity, max: table.capacity };
}

export function tableMatchesPartySize(
  table: {
    capacity: number;
    min_capacity: number;
    merged_group_capacity: number | null;
    merged_group_min_capacity: number | null;
    merge_group_id: string | null;
    status: TableStatus;
  },
  partySize: number,
) {
  const { min, max } = tablePartyCapacity(table);
  return table.status === 'available' && min <= partySize && max >= partySize;
}
