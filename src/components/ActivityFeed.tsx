import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  FileDown,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import type { Address } from "viem";
import { readEvents } from "../lib/chain";
import type { ActivityEvent } from "../lib/chain";
import { formatAmount, shortAddress } from "../lib/domain";
import { downloadTextFile } from "../lib/workspace";
import { explorerUrl } from "../lib/config";
import { ErrorNotice } from "./Primitives";

const EVENT_FILTERS = [
  { id: "all", label: "All" },
  { id: "created", label: "Funded" },
  { id: "withdrawal", label: "Withdrawals" },
  { id: "cancelled", label: "Cancelled" },
  { id: "transferred", label: "Rotated" },
] as const;

export function ActivityFeed({
  contract,
  block,
  finalizedBlock,
  wallet,
  streamId,
}: {
  contract: Address;
  block: bigint;
  finalizedBlock?: bigint;
  wallet?: Address;
  streamId?: bigint;
}) {
  const key = `${contract}:${wallet}:${streamId}`;
  const [result, setResult] = useState<{
    key: string;
    events: ActivityEvent[];
    from: bigint;
  }>();
  const [older, setOlder] = useState<bigint>();
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setResult(undefined);
    setOlder(undefined);
  }, [key]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    // Keep watching the newest range after the visitor loads historical pages.
    const ranges = older === undefined ? [block] : [block, older];
    void Promise.all(
      ranges.map((to) => readEvents(contract, to, wallet, streamId)),
    )
      .then((pages) => {
        if (active)
          setResult((previous) => {
            const merged = new Map<string, ActivityEvent>();
            if (previous?.key === key)
              for (const item of previous.events)
                if (
                  item.blockNumber <= block &&
                  !pages.some(
                    (page, index) =>
                      item.blockNumber >= page.fromBlock &&
                      item.blockNumber <= ranges[index],
                  )
                )
                  merged.set(`${item.hash}:${item.index}`, item);
            // Replace queried ranges so orphaned events cannot linger after a reorg.
            for (const page of pages)
              for (const item of page.events)
                merged.set(`${item.hash}:${item.index}`, item);
            const fromBlock = pages.reduce(
              (first, page) =>
                page.fromBlock < first ? page.fromBlock : first,
              block,
            );
            return {
              key,
              events: [...merged.values()].sort((a, b) =>
                a.blockNumber === b.blockNumber
                  ? b.index - a.index
                  : a.blockNumber > b.blockNumber
                    ? -1
                    : 1,
              ),
              from:
                previous?.key === key && previous.from < fromBlock
                  ? previous.from
                  : fromBlock,
            };
          });
      })
      .catch(() => {
        if (active)
          setError("Activity could not be loaded. Try loading it again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [key, contract, block, wallet, streamId, older, retry]);
  const allEvents = result?.key === key ? result.events : [];
  const events =
    typeFilter === "all"
      ? allEvents
      : allEvents.filter((event) => event.eventType === typeFilter);

  function exportCsv() {
    const header = "block,event,stream_id,amount_qms,tx_hash,pq_finalized";
    const lines = events.map((event) =>
      [
        event.blockNumber.toString(),
        event.name,
        event.streamId.toString(),
        formatAmount(event.amount, 18),
        event.hash,
        finalizedBlock !== undefined && event.blockNumber <= finalizedBlock
          ? "yes"
          : "no",
      ].join(","),
    );
    downloadTextFile(
      streamId ? `rill-stream-${streamId}-activity.csv` : "rill-activity.csv",
      [header, ...lines].join("\n"),
    );
  }

  return (
    <section className="activity-section">
      <div className="row-between">
        <h2>Activity</h2>
        <div className="heading-actions">
          {events.length ? (
            <button
              type="button"
              className="text-button"
              onClick={exportCsv}
            >
              <FileDown size={14} /> Export CSV
            </button>
          ) : null}
          <span className="small muted">
            {streamId ? "This stream" : "Your wallet"}
          </span>
        </div>
      </div>
      {allEvents.length > 0 ? (
        <div className="filter-tabs activity-filters" aria-label="Filter activity">
          {EVENT_FILTERS.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={typeFilter === item.id}
              onClick={() => setTypeFilter(item.id)}
            >
              {item.label}
              {typeFilter === item.id ? (
                <motion.span
                  layoutId="activity-filter-indicator"
                  className="tab-indicator"
                  transition={{ type: "spring", duration: 0.32, bounce: 0.14 }}
                  aria-hidden="true"
                />
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
      {error ? (
        <ErrorNotice
          message={error}
          retry={() => setRetry((value) => value + 1)}
        />
      ) : null}
      {events.map((event) => {
        const url = explorerUrl("tx", event.hash);
        const pqFinalized =
          finalizedBlock !== undefined && event.blockNumber <= finalizedBlock;
        return (
          <div className="activity-row" key={`${event.hash}:${event.index}`}>
            <span className="activity-icon">
              {event.eventType === "withdrawal" ? (
                <ArrowDownLeft size={17} />
              ) : event.eventType === "transferred" ? (
                <KeyRound size={16} />
              ) : (
                <ArrowUpRight size={17} />
              )}
            </span>
            <div>
              <a href={`#/streams/${event.streamId}`}>{event.name}</a>
              <span className="mobile-block small muted">
                {!streamId ? `Stream #${event.streamId.toString()} · ` : ""}
                Block {event.blockNumber.toString()}
                {pqFinalized ? " · PQ-finalized" : ""}
              </span>
            </div>
            <span className="activity-amount">
              {event.eventType === "transferred" && event.detail
                ? `→ ${shortAddress(event.detail)}`
                : `${formatAmount(event.amount)} QMS`}
            </span>
            {url ? (
              <a
                className="small muted"
                href={url}
                title={event.hash}
                target="_blank"
                rel="noreferrer"
              >
                {pqFinalized ? (
                  <ShieldCheck
                    size={13}
                    className="pq-icon"
                    aria-label="PQ-finalized"
                  />
                ) : null}{" "}
                Block {event.blockNumber.toString()} <ArrowUpRight size={12} />
              </a>
            ) : (
              <span className="small muted activity-block" title={event.hash}>
                {pqFinalized ? (
                  <ShieldCheck
                    size={13}
                    className="pq-icon"
                    aria-label="PQ-finalized"
                  />
                ) : null}{" "}
                Block {event.blockNumber.toString()}
              </span>
            )}
          </div>
        );
      })}
      {!events.length ? (
        <p className="muted">
          {loading
            ? "Reading onchain activity…"
            : allEvents.length
              ? "No matching events in this filter."
              : "No activity in this block range."}
        </p>
      ) : null}
      {result?.from ? (
        <button
          className="text-button accent"
          disabled={loading}
          onClick={() => setOlder(result.from - 1n)}
        >
          Load earlier activity
        </button>
      ) : null}
    </section>
  );
}
