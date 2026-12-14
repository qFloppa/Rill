import { useState } from "react";
import type { CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  Clock3,
  Link2,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useRill } from "../context/RillContext";
import type { Review } from "../context/RillContext";
import { useSnapshot } from "../hooks/useSnapshot";
import { useContacts } from "../hooks/useContacts";
import { summarizeStreams } from "../lib/workspace";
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
import { DashboardSkeleton } from "../components/Skeletons";
import { ReviewDialog } from "../components/ReviewDialog";
import { V2Notice } from "../components/WorkspaceFields";
import { RollingNumber } from "../components/RollingNumber";

export function Dashboard() {
  const { wallet, contract, prepare, busy } = useRill();
  const { data, error, refresh } = useSnapshot(contract, wallet.account, -1);
  const { contacts } = useContacts(wallet.account);
  const [forecastDays, setForecastDays] = useState<7 | 30>(7);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [claimError, setClaimError] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [review, setReview] = useState<Review>();

  const summary =
    data && wallet.account
      ? summarizeStreams(
          data.streams,
          wallet.account,
          data.timestamp,
          forecastDays,
        )
      : undefined;
  const labelFor = (address: string) =>
    contacts.find((item) => sameAddress(item.address, address))?.name ??
    shortAddress(address);

  const claimable =
    data && wallet.account
      ? data.streams
          .filter(
            (stream) =>
              sameAddress(stream.recipient, wallet.account) &&
              accounting(stream, data.timestamp).available > 0n,
          )
          .slice(0, 25)
      : [];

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

  const upcoming =
    data?.streams
      .filter(
        (stream) => !stream.cancelledAt && stream.endTime > data.timestamp,
      )
      .sort((a, b) => (a.endTime < b.endTime ? -1 : 1))
      .slice(0, 4) ?? [];
  const recent =
    data?.streams
      .slice()
      .sort((a, b) => (a.id > b.id ? -1 : 1))
      .slice(0, 4) ?? [];
  const peak =
    summary?.forecast.reduce(
      (max, day) =>
        day.incoming > max || day.outgoing > max
          ? day.incoming > day.outgoing
            ? day.incoming
            : day.outgoing
          : max,
      0n,
    ) ?? 0n;
  const height = (value: bigint) =>
    peak ? Number((value * 10000n) / peak) / 100 : 0;

  const availableText = summary ? formatAmount(summary.available, 3) : "";
  const incomingText = summary ? formatAmount(summary.incoming, 3) : "";
  const outgoingText = summary ? formatAmount(summary.outgoing) : "";
  const activeText = summary ? summary.active.toString().padStart(2, "0") : "";
  const claimAllText = formatAmount(summary?.available ?? 0n);

  return (
    <>
      <PageHeading
        title="Your payments, in motion."
        subtitle="A clear view of what’s earned, what’s committed, and what comes next."
      >
        <a className="primary" href="#/create">
          <Plus size={17} /> Create a stream
        </a>
      </PageHeading>
      {!contract ? (
        <ContractNotice />
      ) : error ? (
        <ErrorNotice message={error} retry={refresh} />
      ) : !data ? (
        <DashboardSkeleton />
      ) : null}
      {data?.version === 1 ? <V2Notice /> : null}
      {claimError ? <ErrorNotice message={claimError} /> : null}
      {summary ? (
        <>
          <div className="metrics-grid">
            <section className="metric metric-featured">
              <span>
                <ArrowDownLeft size={16} /> Available to withdraw
              </span>
              <p
                data-testid="available-total"
                style={
                  { "--amount-chars": availableText.length } as CSSProperties
                }
              >
                <RollingNumber value={availableText} flashOnChange />{" "}
                <small>QMS</small>
              </p>
              {data?.version === 3 && claimable.length > 1 ? (
                <button
                  className="text-button accent"
                  disabled={claiming || busy}
                  onClick={() => void claimAll()}
                >
                  {claiming
                    ? "Preparing batch claim…"
                    : `Withdraw all (${claimable.length} streams)`}{" "}
                  <ArrowUpRight size={14} />
                </button>
              ) : (
                <a href="#/streams?filter=Incoming">
                  View incoming streams <ArrowRight size={14} />
                </a>
              )}
            </section>
            <section className="metric">
              <span>Coming to you</span>
              <p
                style={
                  { "--amount-chars": incomingText.length } as CSSProperties
                }
              >
                <RollingNumber value={incomingText} flashOnChange />{" "}
                <small>QMS</small>
              </p>
              <small>Still scheduled · incoming</small>
            </section>
            <section className="metric">
              <span>Committed to others</span>
              <p
                data-testid="outgoing-total"
                style={
                  { "--amount-chars": outgoingText.length } as CSSProperties
                }
              >
                <RollingNumber value={outgoingText} flashOnChange />{" "}
                <small>QMS</small>
              </p>
              <small>Still scheduled · outgoing</small>
            </section>
            <section className="metric">
              <span>Active streams</span>
              <p style={{ "--amount-chars": activeText.length } as CSSProperties}>
                {activeText}
              </p>
              <small>{data!.streams.length} total payment records</small>
            </section>
          </div>
          <div className="dashboard-columns">
            <section className="workspace-panel forecast-panel">
              <div className="section-heading">
                <div>
                  <h2>
                    The next {forecastDays === 7 ? "seven" : "thirty"} days
                  </h2>
                  <p className="small muted">
                    QMS scheduled to unlock each day
                  </p>
                </div>
                <div className="period-toggle" role="group" aria-label="Forecast range">
                  {([7, 30] as const).map((days) => (
                    <button
                      key={days}
                      type="button"
                      aria-pressed={forecastDays === days}
                      onClick={() => setForecastDays(days)}
                    >
                      {forecastDays === days ? (
                        <motion.span
                          layoutId="forecast-period-pill"
                          className="period-pill"
                          transition={{ type: "spring", duration: 0.32, bounce: 0.14 }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="segmented-label">{days}D</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="chart-legend">
                <span>
                  <i className="incoming-dot" /> Incoming
                </span>
                <span>
                  <i className="outgoing-dot" /> Outgoing
                </span>
              </div>
              <div
                className={`forecast-chart ${forecastDays === 30 ? "forecast-30" : ""} ${hoveredDay !== null ? "has-hover" : ""}`}
                role="img"
                aria-label={
                  peak
                    ? `Scheduled incoming and outgoing QMS for the next ${forecastDays} days. Exact daily amounts are available below.`
                    : `No QMS is scheduled to unlock over the next ${forecastDays} days.`
                }
                onPointerLeave={() => setHoveredDay(null)}
              >
                <AnimatePresence>
                  {hoveredDay !== null && summary.forecast[hoveredDay] ? (() => {
                    const pct =
                      ((hoveredDay + 0.5) / summary.forecast.length) * 100;
                    return (
                    <motion.div
                      key="forecast-popover"
                      className="forecast-popover"
                      style={{ left: `${pct}%` }}
                      initial={{ opacity: 0, x: `${-pct}%`, y: 6, scale: 0.96 }}
                      animate={{
                        opacity: 1,
                        x: `${-pct}%`,
                        y: 0,
                        scale: 1,
                        transition: {
                          duration: 0.14,
                          ease: [0.23, 1, 0.32, 1],
                        },
                      }}
                      exit={{
                        opacity: 0,
                        x: `${-pct}%`,
                        y: 3,
                        scale: 0.96,
                        transition: { duration: 0.1, ease: "easeOut" },
                      }}
                      aria-hidden="true"
                    >
                      <div className="forecast-popover-title">
                        Day {hoveredDay + 1} ·{" "}
                        {new Date(
                          Number(
                            summary.forecast[hoveredDay].timestamp - 86400n,
                          ) * 1000,
                        ).toLocaleDateString(undefined, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}
                      </div>
                      <div className="forecast-popover-row">
                        <span>
                          <i className="incoming-dot" /> Incoming
                        </span>
                        <strong>
                          {formatAmount(
                            summary.forecast[hoveredDay].incoming,
                            3,
                          )}{" "}
                          QMS
                        </strong>
                      </div>
                      <div className="forecast-popover-row">
                        <span>
                          <i className="outgoing-dot" /> Outgoing
                        </span>
                        <strong>
                          {formatAmount(
                            summary.forecast[hoveredDay].outgoing,
                            3,
                          )}{" "}
                          QMS
                        </strong>
                      </div>
                    </motion.div>
                    );
                  })() : null}
                </AnimatePresence>
                {summary.forecast.map((day, index) => (
                  <div
                    className={`forecast-day ${hoveredDay === index ? "is-active" : ""}`}
                    key={`${forecastDays}-${index}`}
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") setHoveredDay(index);
                    }}
                  >
                    <div className="bar-pair">
                      <div
                        className="forecast-bar incoming-bar"
                        style={{
                          height: `${height(day.incoming)}%`,
                          animationDelay: `${Math.min(index * 14, 180)}ms`,
                        }}
                      />
                      <div
                        className="forecast-bar outgoing-bar"
                        style={{
                          height: `${height(day.outgoing)}%`,
                          animationDelay: `${Math.min(index * 14 + 25, 200)}ms`,
                        }}
                      />
                    </div>
                    {forecastDays === 7 || index % 5 === 0 ? (
                      <span>
                        {new Date(
                          Number(day.timestamp - 86400n) * 1000,
                        ).toLocaleDateString(
                          undefined,
                          forecastDays === 7
                            ? { weekday: "short" }
                            : { month: "short", day: "numeric" },
                        )}
                      </span>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
                {!peak ? (
                  <p className="chart-empty">
                    Your next payment starts the flow.
                  </p>
                ) : null}
              </div>
              <details className="forecast-details">
                <summary>View daily amounts</summary>
                <table>
                  <caption className="sr-only">
                    Release forecast in QMS, each period spans 24 hours from the
                    latest block
                  </caption>
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th>Incoming QMS</th>
                      <th>Outgoing QMS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.forecast.map((day, index) => (
                      <tr key={index}>
                        <td>Day {index + 1}</td>
                        <td>{formatAmount(day.incoming)}</td>
                        <td>{formatAmount(day.outgoing)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
              <p className="small muted chart-caption">
                Based on funded schedules. Self streams excluded. Withdrawals
                are claimed separately.
              </p>
            </section>
            <section className="workspace-panel ending-panel">
              <div className="section-heading">
                <h2>On the horizon</h2>
                <Clock3 size={18} />
              </div>
              <p className="small muted">Your next streams to finish</p>
              {upcoming.length ? (
                upcoming.map((stream) => (
                  <a
                    className="ending-row"
                    href={`#/streams/${stream.id}`}
                    key={stream.id.toString()}
                  >
                    <span className="ending-date">
                      {new Date(
                        Number(stream.endTime) * 1000,
                      ).toLocaleDateString(undefined, { month: "short" })}
                      <strong>
                        {new Date(Number(stream.endTime) * 1000).getDate()}
                      </strong>
                    </span>
                    <div>
                      <strong>{stream.label || `Stream #${stream.id}`}</strong>
                      <span>
                        {formatAmount(
                          accounting(stream, data!.timestamp).scheduled,
                          3,
                        )}{" "}
                        QMS remaining
                      </span>
                    </div>
                    <ArrowUpRight size={15} />
                  </a>
                ))
              ) : (
                <div className="panel-empty">
                  <Clock3 size={26} />
                  <p>
                    New streams will appear here with their scheduled end dates.
                  </p>
                </div>
              )}
              <a className="text-link" href="#/streams">
                All your streams <ArrowRight size={15} />
              </a>
            </section>
          </div>
          <section className="recent-section">
            <div className="section-heading">
              <h2>Recent streams</h2>
              <a className="text-link small" href="#/streams">
                View all <ArrowRight size={15} />
              </a>
            </div>
            {recent.length ? (
              recent.map((stream) => {
                const incoming = sameAddress(wallet.account, stream.recipient);
                const self = sameAddress(stream.sender, stream.recipient);
                const values = accounting(stream, data!.timestamp);
                return (
                  <a
                    className="dashboard-stream"
                    href={`#/streams/${stream.id}`}
                    key={stream.id.toString()}
                  >
                    <span
                      className={`stream-avatar ${incoming ? "incoming-avatar" : ""}`}
                    >
                      {incoming ? (
                        <ArrowDownLeft size={19} />
                      ) : (
                        <ArrowUpRight size={19} />
                      )}
                    </span>
                    <div className="dashboard-stream-name">
                      <strong>
                        {stream.label ||
                          (self
                            ? "You to you"
                            : labelFor(
                                incoming ? stream.sender : stream.recipient,
                              ))}
                      </strong>
                      <span>
                        {self
                          ? "Self stream"
                          : incoming
                            ? "Incoming"
                            : "Outgoing"}{" "}
                        · Stream #{stream.id.toString()}
                      </span>
                      <StreamRibbon
                        deposit={stream.deposit}
                        withdrawn={stream.withdrawn}
                        available={values.available}
                      />
                    </div>
                    <span className="status-chip">
                      {streamStatus(stream, data!.timestamp)}
                    </span>
                    <div className="dashboard-stream-value">
                      <strong>{formatAmount(stream.deposit, 3)} QMS</strong>
                      <span>Total funded</span>
                    </div>
                    <ArrowUpRight size={16} />
                  </a>
                );
              })
            ) : (
              <div className="first-payment-prompt">
                <div>
                  <h3>Start with your first minute.</h3>
                  <p>Stream 1 test QMS to yourself and watch it unlock.</p>
                </div>
                <a className="secondary" href="#/create?trial=1">
                  Try a 1-minute stream <ArrowUpRight size={16} />
                </a>
              </div>
            )}
          </section>
          <p className="small muted portfolio-note">
            All {data!.streams.length} streams · confirmed block{" "}
            {data!.blockNumber.toString()}
            {data!.finalizedBlock !== undefined ? (
              <span
                className="pq-pill"
                title="Blocks at or below this height are permanently finalized by QMS's post-quantum finality layer."
              >
                <ShieldCheck size={13} /> PQ-finalized #
                {data!.finalizedBlock.toString()}
              </span>
            ) : null}
            {data!.version ? ` · rillX V${data!.version}` : ""}
          </p>
        </>
      ) : null}
      <div className="workspace-actions">
        <a href="#/batch">
          <Users size={22} />
          <div>
            <strong>Pay your team</strong>
            <span>Multiple contributors. One transaction.</span>
          </div>
          <ArrowUpRight size={18} />
        </a>
        <a href="#/request">
          <Link2 size={22} />
          <div>
            <strong>Get paid with a link</strong>
            <span>Set the terms and share your request.</span>
          </div>
          <ArrowUpRight size={18} />
        </a>
      </div>
      <AnimatePresence>
        {review ? (
          <ReviewDialog
            key="dashboard-review"
            review={review}
            onClose={() => setReview(undefined)}
          >
            <p
              className="review-amount"
              style={{ "--amount-chars": claimAllText.length } as CSSProperties}
            >
              {claimAllText}{" "}
              <span>QMS across {claimable.length} streams</span>
            </p>
          </ReviewDialog>
        ) : null}
      </AnimatePresence>
    </>
  );
}
