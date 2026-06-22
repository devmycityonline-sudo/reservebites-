import React from "react";

type Props = {
  className?: string;
  'aria-label'?: string;
};

export const DragHandle: React.FC<Props> = ({ className, "aria-label": ariaLabel }) => {
  return (
    <div className={className} aria-label={ariaLabel ?? "Drag handle"} role="button">
      <span style={{ display: "inline-block", transform: "scale(1.1)", opacity: 0.8 }}>⋮⋮</span>
    </div>
  );
};

export default DragHandle;
