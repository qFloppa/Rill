import { useRef, useState } from "react";
import type { CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";

export type TickState = "withdrawn" | "available" | "scheduled";

export interface ChronographTooltipData {
  time: string;
  amount: string;
  state: TickState;
}

const STATE_LABEL: Record<TickState, string> = {
  withdrawn: "Withdrawn",
  available: "Available",
  scheduled: "Scheduled",
};

export function ChronographTicks({
  ticks,
  className,
  live = false,
  cascade = false,
  ariaLabel,
  ariaHidden,
  inspect,
}: {
  ticks: TickState[];
  className: string;
  live?: boolean;
  cascade?: boolean;
  ariaLabel?: string;
  ariaHidden?: boolean;
  inspect?: (index: number, state: TickState) => ChronographTooltipData;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  const count = ticks.length;
  let withdrawnCount = 0;
  let unlockedCount = 0;
  for (let i = 0; i < count; i++) {
    if (ticks[i] === "withdrawn") {
      withdrawnCount = i + 1;
      unlockedCount = i + 1;
    } else if (ticks[i] === "available") {
      unlockedCount = i + 1;
    }
  }

  const hasFrontier = live && unlockedCount > 0 && unlockedCount < count;
  const frontierIndex = hasFrontier ? unlockedCount - 1 : -1;
  const availableCount = Math.max(0, unlockedCount - withdrawnCount);
  const withdrawnPct = (withdrawnCount / count) * 100;
  const availablePct = (availableCount / count) * 100;
  const frontierPct = (unlockedCount / count) * 100;

  const tooltip =
    hovered !== null && inspect ? inspect(hovered, ticks[hovered]) : null;
  const tooltipPct =
    hovered !== null ? ((hovered + 0.5) / count) * 100 : 50;

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!inspect || event.pointerType === "touch") return;
    const rect = rail.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = (event.clientX - rect.left) / rect.width;
    const index = Math.min(count - 1, Math.max(0, Math.floor(ratio * count)));
    setHovered(index);
  }

  return (
    <div
      className={`chronograph ${live ? "is-live" : ""} ${cascade ? "is-cascade" : ""}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setHovered(null)}
    >
      <AnimatePresence>
        {tooltip ? (
          <motion.div
            key="chronograph-tooltip"
            className="chronograph-tooltip"
            style={{ left: `${tooltipPct}%` }}
            initial={{ opacity: 0, x: `${-tooltipPct}%`, y: 5, scale: 0.95 }}
            animate={{
              opacity: 1,
              x: `${-tooltipPct}%`,
              y: 0,
              scale: 1,
              transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] },
            }}
            exit={{
              opacity: 0,
              x: `${-tooltipPct}%`,
              y: 3,
              scale: 0.96,
              transition: { duration: 0.1, ease: "easeOut" },
            }}
            aria-hidden="true"
          >
            <span className="chronograph-tooltip-time">{tooltip.time}</span>
            <span className="chronograph-tooltip-amount">{tooltip.amount}</span>
            <span className={`chronograph-tooltip-state state-${tooltip.state}`}>
              <i />
              {STATE_LABEL[tooltip.state]}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div
        ref={rail}
        className={className}
        aria-label={ariaLabel}
        aria-hidden={ariaHidden}
      >
        {ticks.map((state, index) => {
          const isHovered = hovered === index;
          const isNeighbor =
            hovered !== null && Math.abs(hovered - index) === 1;
          const isFrontier = index === frontierIndex;
          return (
            <i
              key={index}
              className={`${state}${isFrontier ? " is-frontier" : ""}${isHovered ? " is-hovered" : ""}${isNeighbor ? " is-neighbor" : ""}`}
              style={
                cascade ? ({ "--i": index } as CSSProperties) : undefined
              }
            />
          );
        })}

        {live && availableCount > 0 ? (
          <span
            className="chronograph-sheen"
            style={{
              left: `${withdrawnPct}%`,
              width: `${availablePct}%`,
            }}
            aria-hidden="true"
          />
        ) : null}

        {hasFrontier ? (
          <span
            className="chronograph-frontier"
            style={{ left: `${frontierPct}%` }}
            aria-hidden="true"
          />
        ) : null}
      </div>
    </div>
  );
}
