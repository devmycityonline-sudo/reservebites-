import React, { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type TableItem = { id: string; x: number; y: number; seats: number; status?: "free" | "busy" };

const layouts: Record<string, TableItem[]> = {
  Ground: [
    { id: "T1", x: 15, y: 20, seats: 2, status: "free" },
    { id: "T2", x: 50, y: 20, seats: 4, status: "free" },
    { id: "T3", x: 85, y: 20, seats: 3, status: "busy" },
    { id: "T4", x: 15, y: 60, seats: 4, status: "free" },
    { id: "T5", x: 50, y: 60, seats: 6, status: "busy" },
    { id: "T6", x: 85, y: 60, seats: 2, status: "free" },
  ],
  First: [
    { id: "T7",  x: 15, y: 20, seats: 2, status: "free" },
    { id: "T8",  x: 50, y: 20, seats: 4, status: "free" },
    { id: "T9",  x: 85, y: 20, seats: 4, status: "free" },
    { id: "T10", x: 15, y: 60, seats: 6, status: "busy" },
    { id: "T11", x: 50, y: 60, seats: 2, status: "free" },
    { id: "T12", x: 85, y: 60, seats: 2, status: "free" },
  ],
  Second: [
    { id: "T13", x: 25, y: 25, seats: 4, status: "free" },
    { id: "T14", x: 65, y: 25, seats: 4, status: "free" },
    { id: "T15", x: 25, y: 65, seats: 6, status: "free" },
    { id: "T16", x: 65, y: 65, seats: 2, status: "busy" },
  ],
};

export default function FloorPlan({
  floor = "Ground",
  selected = [],
  onToggle = () => {},
  onReplaceSelection = () => {},
}: {
  floor?: string;
  selected: string[];
  onToggle?: (id: string) => void;
  onReplaceSelection?: (ids: string[]) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [rect, setRect] = useState<null | { x: number; y: number; w: number; h: number }>(null);
  const [activeFloor, setActiveFloor] = useState<string>(floor);
  const tables = layouts[activeFloor] ?? layouts.Ground;

  const toClient = useCallback((clientX: number, clientY: number) => {
    const r = containerRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return {
      x: ((clientX - r.left) / r.width) * 100,
      y: ((clientY - r.top) / r.height) * 100,
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onPointerDown = (e: PointerEvent) => {
      dragging.current = true;
      start.current = { x: e.clientX, y: e.clientY };
      (e.target as Element).setPointerCapture?.((e as any).pointerId);
      setRect({ x: 0, y: 0, w: 0, h: 0 });
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging.current || !start.current) return;
      const a = toClient(start.current.x, start.current.y);
      const b = toClient(e.clientX, e.clientY);
      setRect({
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        w: Math.abs(a.x - b.x),
        h: Math.abs(a.y - b.y),
      });
    };
    const onPointerUp = () => {
      dragging.current = false;
      if (!rect) return;
      const ids = tables
        .filter((t) => t.x >= rect.x && t.x <= rect.x + rect.w && t.y >= rect.y && t.y <= rect.y + rect.h)
        .map((t) => t.id);
      if (ids.length) onReplaceSelection(ids);
      setRect(null);
    };
    el.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [tables, onReplaceSelection, rect, toClient]);

  const W = 18;   // table width in SVG units
  const H = 13;   // table height in SVG units
  const BADGE_R = 5; // badge circle radius

  return (
<div className="w-full">

  {/* Header */}
  <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">

    {/* Floor Tabs */}
    <div className="flex flex-wrap gap-2 rounded-2xl border border-[#e7eef8] bg-white/80 p-2 backdrop-blur-xl shadow-[0_10px_30px_rgba(15,23,42,0.04)]">

      {Object.keys(layouts).map((f) => (
        <button
          key={f}
          type="button"
          onClick={() => {
            setActiveFloor(f);
            onReplaceSelection([]);
          }}
          className={cn(
            "relative overflow-hidden rounded-xl px-4 py-2 text-sm font-medium transition-all duration-300",
            f === activeFloor
              ? "bg-gradient-to-r from-[#1f8ef1] to-[#5ab2ff] text-white shadow-[0_10px_25px_rgba(31,142,241,0.35)]"
              : "bg-white text-slate-500 hover:bg-[#f4f8ff] hover:text-[#1f8ef1]"
          )}
        >
          {f}
        </button>
      ))}
    </div>

    {/* Tip */}
    <div className="flex items-center gap-2 rounded-full border border-[#e8eef8] bg-white px-4 py-2 text-xs text-slate-500 shadow-sm">
      <span className="h-2 w-2 rounded-full bg-[#1f8ef1] animate-pulse" />
      Drag to multi-select · Click to toggle
    </div>
  </div>

  {/* Legend */}
  <div className="mb-5 flex flex-wrap gap-3">

    {[
      {
        label: "Available",
        color: "bg-white border-[#dce5f2]",
      },
      {
        label: "Selected",
        color: "bg-[#eff7ff] border-[#1f8ef1]",
      },
      {
        label: "Occupied",
        color: "bg-[#fff1f1] border-[#ff8a8a]",
      },
    ].map((item, i) => (
      <div
        key={i}
        className="flex items-center gap-2 rounded-full border border-[#edf2f7] bg-white px-3 py-1.5 text-xs font-medium text-slate-500 shadow-sm"
      >
        <span className={cn("h-3 w-3 rounded-full border", item.color)} />
        {item.label}
      </div>
    ))}
  </div>

  {/* Canvas */}
  <div
    ref={containerRef}
    className="relative overflow-hidden rounded-[28px] border border-[#e6edf7] bg-[linear-gradient(180deg,#fbfdff_0%,#f5f9ff_100%)] shadow-[0_25px_60px_rgba(15,23,42,0.06)]"
    style={{ height: 420 }}
  >

    {/* Ambient Glow */}
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -left-20 top-0 h-72 w-72 rounded-full bg-[#8cc8ff]/10 blur-3xl" />
      <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-[#5ab2ff]/10 blur-3xl" />
    </div>

    {/* Subtle Grid */}
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full opacity-[0.04]"
    >
      {Array.from({ length: 20 }, (_, i) => (
        <line
          key={`v${i}`}
          x1={i * 5}
          y1={0}
          x2={i * 5}
          y2={100}
          stroke="#1f8ef1"
          strokeWidth={0.2}
        />
      ))}

      {Array.from({ length: 20 }, (_, i) => (
        <line
          key={`h${i}`}
          x1={0}
          y1={i * 5}
          x2={100}
          y2={i * 5}
          stroke="#1f8ef1"
          strokeWidth={0.2}
        />
      ))}
    </svg>

    {/* SVG Tables */}
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
    >

      <defs>
        <filter id="softShadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow
            dx="0"
            dy="2"
            stdDeviation="2"
            floodColor="#0f172a15"
          />
        </filter>
      </defs>

      {tables.map((t) => {
        const isSelected = selected.includes(t.id);
        const isBusy = t.status === "busy";

        return (
          <g
            key={t.id}
            transform={`translate(${t.x}, ${t.y})`}
            onClick={(e) => {
              e.stopPropagation();
              if (!isBusy) onToggle(t.id);
            }}
            className="transition-all duration-300"
            style={{
              cursor: isBusy ? "not-allowed" : "pointer",
            }}
          >

            {/* Table Glow */}
            {!isBusy && (
              <circle
                cx={0}
                cy={0}
                r={10}
                fill={isSelected ? "#1f8ef120" : "#5ab2ff10"}
              />
            )}

            {/* Main Table */}
            <rect
              x={-7}
              y={-5}
              width={14}
              height={10}
              rx={3}
              fill={
                isBusy
                  ? "#fff5f5"
                  : isSelected
                  ? "#eff7ff"
                  : "#ffffff"
              }
              stroke={
                isBusy
                  ? "#ff9d9d"
                  : isSelected
                  ? "#1f8ef1"
                  : "#d8e2ef"
              }
              strokeWidth={isSelected ? 0.9 : 0.5}
              filter="url(#softShadow)"
            />

            {/* Table Inner Shine */}
            <rect
              x={-6.2}
              y={-4.2}
              width={12.4}
              height={3}
              rx={2}
              fill="rgba(255,255,255,0.7)"
            />

            {/* Table ID */}
            <text
              x={0}
              y={0.8}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={2.7}
              fontWeight="700"
              fill={
                isBusy
                  ? "#dc2626"
                  : isSelected
                  ? "#1f8ef1"
                  : "#334155"
              }
              style={{
                userSelect: "none",
                letterSpacing: "0.2px",
              }}
            >
              {t.id}
            </text>

            {/* Seat Badge */}
            <g transform="translate(5.2,-4)">
              <circle
                r={2.2}
                fill={
                  isBusy
                    ? "#ff8a8a"
                    : isSelected
                    ? "#1f8ef1"
                    : "#5ab2ff"
                }
              />

              <text
                x={0}
                y={0.1}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={1.8}
                fontWeight="800"
                fill="#fff"
                style={{ userSelect: "none" }}
              >
                {t.seats}
              </text>
            </g>

            {/* Busy Cross */}
            {isBusy && (
              <>
                <line
                  x1={-5}
                  y1={-3}
                  x2={5}
                  y2={3}
                  stroke="#ff8a8a"
                  strokeWidth={0.5}
                />
                <line
                  x1={5}
                  y1={-3}
                  x2={-5}
                  y2={3}
                  stroke="#ff8a8a"
                  strokeWidth={0.5}
                />
              </>
            )}
          </g>
        );
      })}

      {/* Selection Rectangle */}
      {rect && (
        <rect
          x={rect.x}
          y={rect.y}
          width={rect.w}
          height={rect.h}
          fill="#1f8ef115"
          stroke="#1f8ef1"
          strokeWidth={0.4}
          strokeDasharray="1.5 1"
          rx={1}
        />
      )}
    </svg>
  </div>
</div>
  );
}