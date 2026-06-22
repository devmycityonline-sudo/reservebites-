import React from "react";
import { useDroppable } from "@dnd-kit/core";

type DropZoneProps = {
  id: string;
  children?: React.ReactNode;
  className?: string;
};

export const DropZone: React.FC<DropZoneProps> = ({ id, children, className }) => {
  const { isOver, setNodeRef } = useDroppable({ id });

  return (
    <div ref={setNodeRef} data-is-over={isOver} className={className}>
      {children}
      {isOver ? (
        <div className="pointer-events-none absolute inset-0 border-2 border-dashed border-orange-300 rounded-md" />
      ) : null}
    </div>
  );
};

export default DropZone;
