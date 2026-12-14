import { useState } from "react";
import type { CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight, Search } from "lucide-react";
import { useRill } from "../context/RillContext";
import type { Review } from "../context/RillContext";
import { useSnapshot } from "../hooks/useSnapshot";
import { useContacts } from "../hooks/useContacts";
import {
  accounting,
  formatAmount,
  sameAddress,
  shortAddress,
  streamStatus,
} from "../lib/domain";
import { friendlyError } from "../lib/transactions";
import {
  ContractNotice,
  ErrorNotice,
  PageHeading,
  StreamRibbon,
} from "../components/Primitives";
import { StreamsSkeleton } from "../components/Skeletons";
import { ReviewDialog } from "../components/ReviewDialog";

type SortMode = "newest" | "ending" | "available" | "deposit";
const STATUS_FILTERS = [
  "All statuses",
  "Streaming",
  "Scheduled",
  "Fully unlocked",
  "Ready to withdraw",
  "Completed",
  "Cancelled",
] as const;

export function Streams({ initialFilter = "All" }: { initialFilter?: string }) {
  const { wallet, contract, setWalletOpen, prepare, busy } = useRill();
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState(
    ["Incoming", "Outgoing"].includes(initialFilter) ? initialFilter : "All",
  );
  const [statusFilter, setStatusFilter] = useState<string>("All statuses");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("newest");
  const [claimError, setClaimError] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [review, setReview] = useState<Review>();

  const { data, error, refresh } = useSnapshot(contract, wallet.account, -1);
  const { contacts } = useContacts(wallet.account);

  const contactName = (addr: string) =>
    contacts.find((contact) => sameAddress(contact.address, addr))?.name ?? "";

  const normalizedQuery = query.trim().toLowerCase();
  const filtered =
    data?.streams
      .filter((stream) => {
        if (
          filter !== "All" &&
          !sameAddress(
            wallet.account,
            filter === "Incoming" ? stream.recipient : stream.sender,
          )
        )
          return false;
        const status = streamStatus(stream, data.timestamp);
        const available = accounting(stream, data.timestamp).available;
        if (statusFilter === "Ready to withdraw") {
          if (!sameAddress(stream.recipient, wallet.account) || available === 0n)
            return false;
        } else if (statusFilter !== "All statuses" && status !== statusFilter) {
          return false;
        }
        if (normalizedQuery) {
          const haystack = [
            stream.id.toString(),
            `#${stream.id}`,
            stream.label ?? "",
            stream.sender,
            stream.recipient,
            contactName(stream.sender),
            contactName(stream.recipient),
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(normalizedQuery)) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => {
        if (sort === "ending") {
          const aDone = a.cancelledAt || a.endTime <= data.timestamp;
          const bDone = b.cancelledAt || b.endTime <= data.timestamp;
          if (aDone !== bDone) return aDone ? 1 : -1;
          return a.endTime < b.endTime ? -1 : a.endTime > b.endTime ? 1 : 0;
        }
        if (sort === "available") {
          const aAvail = accounting(a, data.timestamp).available;
          const bAvail = accounting(b, data.timestamp).available;
          return aAvail > bAvail ? -1 : aAvail < bAvail ? 1 : 0;
        }
        if (sort === "deposit") {
          return a.deposit > b.deposit ? -1 : a.deposit < b.deposit ? 1 : 0;
        }
        return a.id > b.id ? -1 : 1;
      }) ?? [];

  const claimable =
    data && wallet.account
      ? filtered
          .filter(
            (stream) =>
              sameAddress(stream.recipient, wallet.account) &&
              accounting(stream, data.timestamp).available > 0n,
          )
          .slice(0, 25)
      : [];
  const claimableTotal =
    data
      ? claimable.reduce(
          (sum, stream) => sum + accounting(stream, data.timestamp).available,
          0n,
        )
      : 0n;

  async function claimAll() {
    if (!claimable.length) return;
    setClaimError("");
    setClaiming(true);
    try {
      setReview(
        await prepare({
          action: "withdrawMany",
          streamIds: claimable.map((stream) => stream.id),
        }),
      );
    } catch (issue) {
      setClaimError(friendlyError(issue));
    } finally {
      setClaiming(false);
    }
  }

  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / 20) - 1),
  );
  return (
    <>
      <PageHeading
        title="Your streams"
        subtitle="Payments moving at their own pace."
      >
        <div className="heading-actions">
          {data?.version === 3 && claimable.length > 1 ? (
            <button
              className="secondary"
              disabled={claiming || busy}
              onClick={() => void claimAll()}
            >
              {claiming
                ? "Preparing…"
                : `Withdraw all (${claimable.length})`}
            </button>
          ) : null}
          <a className="primary" href="#/create">
            Create a stream <ArrowUpRight size={17} />
          </a>
        </div>
      </PageHeading>
      {claimError ? <ErrorNotice message={claimError} /> : null}
      {!wallet.account ? (
        <div className="empty-state">
          <h2>A place for your payments.</h2>
          <p className="muted">
            Connect your wallet to see incoming and outgoing streams.
          </p>
          <button className="primary" onClick={() => setWalletOpen(true)}>
            Connect wallet
          </button>
        </div>
      ) : !contract ? (
        <ContractNotice />
      ) : error ? (
        <ErrorNotice message={error} retry={refresh} />
      ) : !data ? (
        <StreamsSkeleton />
      ) : data.count === 0n ? (
        <div className="empty-state">
          <h2>Your first minute starts here.</h2>
          <p className="muted">
            Try a real payment. Stream 1 test QMS to yourself over 60 seconds.
          </p>
          <a className="primary" href="#/create?trial=1">
            Try a 1-minute stream <ArrowUpRight size={17} />
          </a>
        </div>
      ) : (
        <>
          <div className="streams-toolbar">
            <div className="filter-tabs" aria-label="Filter streams">
              {["All", "Incoming", "Outgoing"].map((item) => (
                <button
                  aria-pressed={filter === item}
                  key={item}
                  onClick={() => {
                    setFilter(item);
                    setPage(0);
                  }}
                >
                  {item}
                  {filter === item ? (
                    <motion.span
                      layoutId="streams-filter-indicator"
                      className="tab-indicator"
                      transition={{ type: "spring", duration: 0.32, bounce: 0.14 }}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              ))}
            </div>
            <div className="streams-controls">
              <label className="search-input">
                <Search size={15} />
                <input
                  type="search"
                  value={query}
                  placeholder="Search name, contact, address, or #id"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(0);
                  }}
                />
              </label>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(0);
                }}
              >
                {STATUS_FILTERS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <select
                aria-label="Sort streams"
                value={sort}
                onChange={(event) => setSort(event.target.value as SortMode)}
              >
                <option value="newest">Newest first</option>
                <option value="ending">Ending soonest</option>
                <option value="available">Highest available</option>
                <option value="deposit">Largest deposit</option>
              </select>
            </div>
          </div>
          {!filtered.length ? (
            <div className="empty-state">
              <h2>No matching streams</h2>
              <p className="muted">
                Try clearing your search or status filter.
              </p>
              <button
                className="secondary"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("All statuses");
                  setFilter("All");
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <>
              <div className="streams-table">
                {filtered
                  .slice(currentPage * 20, (currentPage + 1) * 20)
                  .map((stream) => {
                    const incoming = sameAddress(
                      stream.recipient,
                      wallet.account,
                    );
                    const self = sameAddress(stream.sender, stream.recipient);
                    const values = accounting(stream, data.timestamp);
                    const showScheduled = !incoming && !self;
                    return (
                      <a
                        className="stream-row"
                        href={`#/streams/${stream.id}`}
                        key={stream.id.toString()}
                      >
                        <span className="stream-row-icon">
                          {incoming ? (
                            <ArrowDownLeft size={20} />
                          ) : (
                            <ArrowUpRight size={20} />
                          )}
                        </span>
                        <div>
                          <strong>
                            {stream.label ||
                              contactName(
                                incoming ? stream.sender : stream.recipient,
                              ) ||
                              (self
                                ? "You to you"
                                : shortAddress(
                                    incoming ? stream.sender : stream.recipient,
                                  ))}
                          </strong>
                          <span className="small muted">
                            Stream #{stream.id.toString()} ·{" "}
                            {self
                              ? "Self stream"
                              : incoming
                                ? "Incoming"
                                : "Outgoing"}
                            {stream.nonCancellable ? " · Locked" : ""}
                          </span>
                          <StreamRibbon
                            deposit={stream.deposit}
                            withdrawn={stream.withdrawn}
                            available={values.available}
                          />
                        </div>
                        <span className="stream-row-status">
                          {streamStatus(stream, data.timestamp)}
                        </span>
                        <div className="stream-row-money">
                          <strong>
                            {formatAmount(
                              showScheduled
                                ? values.scheduled
                                : values.available,
                            )}{" "}
                            QMS
                          </strong>
                          <span className="small muted">
                            {showScheduled
                              ? "Still scheduled"
                              : "Available to withdraw"}
                          </span>
                        </div>
                        <ArrowUpRight size={18} />
                      </a>
                    );
                  })}
              </div>
              <div className="pagination">
                <button
                  className="secondary"
                  disabled={currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Previous
                </button>
                <span className="small muted">
                  Page {currentPage + 1} · {filtered.length} streams
                </span>
                <button
                  className="secondary"
                  disabled={(currentPage + 1) * 20 >= filtered.length}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next
                </button>
              </div>
            </>
          )}
          <p className="small muted">
            Filters cover all your streams. Self streams appear once.
          </p>
        </>
      )}
      <AnimatePresence>
        {review ? (
          <ReviewDialog
            key="streams-review"
            review={review}
            onClose={() => setReview(undefined)}
          >
            <p
              className="review-amount"
              style={
                {
                  "--amount-chars": formatAmount(claimableTotal).length,
                } as CSSProperties
              }
            >
              {formatAmount(claimableTotal)}{" "}
              <span>QMS across {claimable.length} streams</span>
            </p>
          </ReviewDialog>
        ) : null}
      </AnimatePresence>
    </>
  );
}
