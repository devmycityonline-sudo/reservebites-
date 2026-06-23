import type { TableShape } from "@/types/table";

/** Platform default — used for every restaurant unless the owner picks another shape. */
export const DEFAULT_TABLE_SHAPE: TableShape = "square";

export type TableShapeOption = {
  value: TableShape;
  label: string;
  description: string;
};

/** Shared shape options for all restaurants (must match backend Table.Shape choices). */
export const TABLE_SHAPE_OPTIONS: TableShapeOption[] = [
  {
    value: "square",
    label: "Square",
    description: "Standard 4-top — recommended default",
  },
  {
    value: "round",
    label: "Round",
    description: "Round table for casual seating",
  },
  {
    value: "rectangle",
    label: "Rectangle",
    description: "Long table for larger groups",
  },
];

export const TABLE_SHAPE_LABELS: Record<TableShape, string> = TABLE_SHAPE_OPTIONS.reduce(
  (labels, option) => {
    labels[option.value] = option.label;
    return labels;
  },
  {} as Record<TableShape, string>,
);
