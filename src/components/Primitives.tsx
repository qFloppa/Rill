import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { ArrowUpRight, Check, Copy, X } from "lucide-react";
import { explorerUrl } from "../lib/config";
import { shortAddress } from "../lib/domain";

const DIALOG_EASE = [0.23, 1, 0.32, 1] as const;

export function Dialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();
  const isPresent = useIsPresent();

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => {
      if (!panel.current?.contains(document.activeElement)) {
        panel.current?.focus();
      }
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      previous?.focus();
    };
  }, []);

  return createPortal(
    <motion.div
      className="dialog-backdrop"
      aria-hidden={!isPresent || undefined}
      inert={!isPresent || undefined}
      style={!isPresent ? { pointerEvents: "none" } : undefined}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.18, ease: "easeOut" } }}
      exit={{ opacity: 0, transition: { duration: 0.14, ease: "easeOut" } }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={panel}
        className="dialog-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
          transition: { duration: 0.21, ease: DIALOG_EASE },
        }}
        exit={{
          opacity: 0,
          scale: 0.98,
          y: 4,
          transition: { duration: 0.14, ease: "easeOut" },
        }}
      >
        <button
          type="button"
          className="icon-button dialog-close"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <X size={19} />
        </button>
        <h2 id={titleId}>{title}</h2>
        {children}
      </motion.div>
    </motion.div>,
    document.body,
  );
}

export function CopyButton({
  value,
  label,
  compact = false,
}: {
  value: string;
  label?: string;
  compact?: boolean;
}) {
  const [state, setState] = useState("");
  const timer = useRef<number>(undefined);

  useEffect(
    () => () => {
      if (timer.current !== undefined) window.clearTimeout(timer.current);
    },
    [],
  );

  const copied = state === "Copied";

  return (
    <button
      type="button"
      className={`copy-button ${compact ? "compact" : ""} ${copied ? "copied" : ""}`}
      title={value}
      aria-label={label ? `${label}: ${value}` : `Copy ${value}`}
      onClick={async () => {
        if (timer.current !== undefined) window.clearTimeout(timer.current);
        try {
          await navigator.clipboard.writeText(value);
          setState("Copied");
          timer.current = window.setTimeout(() => setState(""), 1800);
        } catch {
          setState("Select and copy the address below");
        }
      }}
    >
      {label ?? shortAddress(value)}
      <span className="copy-button-icon" aria-hidden="true">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={copied ? "check" : "copy"}
            style={{ display: "inline-flex" }}
            initial={{ opacity: 0, scale: 0.84, filter: "blur(2px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.84, filter: "blur(2px)" }}
            transition={{ duration: 0.16, ease: DIALOG_EASE }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </motion.span>
        </AnimatePresence>
      </span>
      <span
        className={copied ? "sr-only" : "copy-status"}
        role="status"
      >
        {state}
      </span>
    </button>
  );
}

export function ReceiptLink({ hash }: { hash: string }) {
  const url = explorerUrl("tx", hash);
  return url ? (
    <a className="text-link" href={url} target="_blank" rel="noreferrer">
      View transaction <ArrowUpRight size={15} />
    </a>
  ) : (
    <CopyButton value={hash} label="Copy transaction hash" />
  );
}

export function ErrorNotice({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div className="notice error" role="alert">
      <span>{message}</span>
      {retry ? <button onClick={retry}>Try again</button> : null}
    </div>
  );
}

export function ContractNotice() {
  return (
    <div className="notice">
      rillX needs a deployed stream contract on this network.{" "}
      <a href="#/setup">
        Set up rillX <ArrowUpRight size={14} />
      </a>
    </div>
  );
}

export function PageHeading({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function MorphLabel({
  text,
  busy = false,
}: {
  text: string;
  busy?: boolean;
}) {
  return (
    <span className="morph-label">
      {busy ? <span className="button-spinner" aria-hidden="true" /> : null}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          style={{ display: "inline-block" }}
          initial={{ opacity: 0, filter: "blur(2px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, filter: "blur(2px)" }}
          transition={{ duration: 0.16, ease: DIALOG_EASE }}
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function StreamRibbon({
  deposit,
  withdrawn,
  available,
}: {
  deposit: bigint;
  withdrawn: bigint;
  available: bigint;
}) {
  if (deposit <= 0n) return null;
  const withdrawnPct = Math.min(
    100,
    Number((withdrawn * 1000n) / deposit) / 10,
  );
  const availablePct = Math.min(
    100 - withdrawnPct,
    Number((available * 1000n) / deposit) / 10,
  );
  return (
    <span className="stream-ribbon" aria-hidden="true">
      <span
        className="stream-ribbon-withdrawn"
        style={{ width: `${withdrawnPct}%` }}
      />
      <span
        className="stream-ribbon-available"
        style={{ width: `${availablePct}%` }}
      />
    </span>
  );
}
