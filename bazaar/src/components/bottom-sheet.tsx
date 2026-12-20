import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Snap heights in px for the current viewport: collapsed, short, half, tall. */
export function snapHeights(viewport = typeof window === "undefined" ? 800 : window.innerHeight) {
  const h = viewport;
  return [78, Math.min(280, h * 0.34), h * 0.52, h * 0.72];
}

export function BottomSheet({
  snap, onSnap, onHeight, header, children,
}: {
  snap: number; onSnap: (n: number) => void; onHeight: (px: number) => void; header: ReactNode; children: ReactNode;
}) {
  // Start from the SSR viewport so the first client render matches the markup.
  const [heights, setHeights] = useState(() => snapHeights(800));
  const [live, setLive] = useState<number | null>(null);
  const drag = useRef<{ y: number; h: number; t: number } | null>(null);

  useEffect(() => {
    const on = () => setHeights(snapHeights());
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const height = live ?? heights[snap];
  useEffect(() => onHeight(height), [height]); // eslint-disable-line react-hooks/exhaustive-deps

  function down(e: React.PointerEvent) {
    drag.current = { y: e.clientY, h: heights[snap], t: performance.now() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    if (!drag.current) return;
    const next = drag.current.h + (drag.current.y - e.clientY);
    setLive(Math.max(heights[0], Math.min(heights[3], next)));
  }
  function up(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dy = d.y - e.clientY;
    const v = dy / Math.max(1, performance.now() - d.t);
    const target = (live ?? d.h) + v * 220;
    let best = 0;
    heights.forEach((h, i) => {
      if (Math.abs(h - target) < Math.abs(heights[best] - target)) best = i;
    });
    setLive(null);
    onSnap(best);
  }

  return (
    <section
      style={{ height }}
      className={cn(
        "glass fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 flex flex-col rounded-t-[28px] shadow-lift",
        live === null && "transition-[height] duration-300 ease-out",
        "lg:inset-x-auto lg:bottom-4 lg:left-4 lg:top-[132px] lg:!h-auto lg:w-[400px] lg:rounded-[28px]",
      )}
    >
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="shrink-0 cursor-grab touch-none select-none px-4 pb-2 pt-2 active:cursor-grabbing"
      >
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-line-strong lg:hidden" />
        {header}
      </div>
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(16px,env(safe-area-inset-bottom))]">{children}</div>
    </section>
  );
}
