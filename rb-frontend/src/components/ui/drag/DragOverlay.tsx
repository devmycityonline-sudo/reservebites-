import React from "react";
import { DragOverlay as KitDragOverlay } from "@dnd-kit/core";

type Props = {
  children: React.ReactNode;
  adjustScale?: number;
};

export const DragOverlay: React.FC<Props> = ({ children }) => {
  return <KitDragOverlay>{children}</KitDragOverlay>;
};

export default DragOverlay;
