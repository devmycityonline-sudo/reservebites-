import { DEFAULT_TABLE_SHAPE, TABLE_SHAPE_OPTIONS } from "@/constants/tableShapes";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TableShape } from "@/types/table";
import { cn } from "@/lib/utils";

type TableShapeSelectProps = {
  value: TableShape;
  onChange: (value: TableShape) => void;
  triggerClassName?: string;
  showHint?: boolean;
};

const TableShapeSelect = ({
  value,
  onChange,
  triggerClassName,
  showHint = true,
}: TableShapeSelectProps) => (
  <div>
    <Label>Shape</Label>
    <Select value={value} onValueChange={(next) => onChange(next as TableShape)}>
      <SelectTrigger className={cn("mt-1 rounded-xl", triggerClassName)}>
        <SelectValue placeholder="Select shape" />
      </SelectTrigger>
      <SelectContent>
        {TABLE_SHAPE_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
            {option.value === DEFAULT_TABLE_SHAPE ? " (default)" : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
    {showHint ? (
      <p className="mt-1 text-xs text-slate-500">
        Square is the default shape for all restaurants. Pick round or rectangle when needed.
      </p>
    ) : null}
  </div>
);

export default TableShapeSelect;
