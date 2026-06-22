import React from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
} from "@dnd-kit/core";

type Props = {
  children: React.ReactNode;
  onDragEnd?: (e: DragEndEvent) => void;
  onDragStart?: (e: DragStartEvent) => void;
  onDragOver?: (e: DragOverEvent) => void;
};

export const DndProvider: React.FC<Props> = ({ children, onDragEnd, onDragStart, onDragOver }) => {
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor));

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd} onDragStart={onDragStart} onDragOver={onDragOver}>
      {children}
    </DndContext>
  );
};

export default DndProvider;
