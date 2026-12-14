import { accounting, formatAmount, formatRemaining } from "../lib/domain";
import type { Stream } from "../lib/domain";
import { ChronographTicks } from "./ChronographTicks";
import type { TickState } from "./ChronographTicks";

export function Timeline({
  stream,
  timestamp,
}: {
  stream: Stream;
  timestamp: bigint;
}) {
  const values = accounting(stream, timestamp);
  const duration = stream.endTime - stream.startTime;
  const startsIn =
    timestamp < stream.startTime ? Number(stream.startTime - timestamp) : 0;
  const remaining =
    timestamp < stream.endTime ? Number(stream.endTime - timestamp) : 0;
  const isStreaming = !stream.cancelledAt && startsIn === 0 && remaining > 0;
  const ticks: TickState[] = Array.from({ length: 60 }, (_, i) => {
    const share = (stream.deposit * BigInt(i + 1)) / 60n;
    return share <= stream.withdrawn
      ? "withdrawn"
      : share <= values.unlocked
        ? "available"
        : "scheduled";
  });
  function timeLabel(value: bigint) {
    const seconds = Number(value);
    if (duration >= 172800n) {
      const days = Math.round((seconds / 86400) * 10) / 10;
      return days === 0 ? "Day 0" : `Day ${days}`;
    }
    return seconds >= 3600
      ? `${Math.floor(seconds / 3600)}h`
      : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }
  return (
    <section className="stream-timeline">
      <div className="row-between">
        <h2>
          {duration === 60n ? "The minute, so far" : "The stream, so far"}
        </h2>
        <span className="small accent">
          {stream.cancelledAt
            ? "Accrual stopped"
            : startsIn
              ? `Starts in ${formatRemaining(startsIn)}`
              : remaining
                ? `${formatRemaining(remaining)} left`
                : "Fully unlocked"}
        </span>
      </div>
      <ChronographTicks
        ticks={ticks}
        className="timeline-bars"
        live={isStreaming}
        cascade
        ariaLabel="Confirmed payment timeline"
        inspect={(index, state) => {
          const share = (stream.deposit * BigInt(index + 1)) / 60n;
          const elapsedAtTick = (duration * BigInt(index + 1)) / 60n;
          return {
            time: timeLabel(elapsedAtTick),
            amount: `${formatAmount(share)} QMS`,
            state,
          };
        }}
      />
      <div className="timeline-scale">
        {[0n, 1n, 2n, 3n, 4n].map((index) => (
          <span key={index.toString()}>
            {timeLabel((duration * index) / 4n)}
          </span>
        ))}
      </div>
      <dl className="stream-balances">
        <div>
          <dt>Unlocked</dt>
          <dd>{formatAmount(values.unlocked)} QMS</dd>
        </div>
        <div>
          <dt>Withdrawn</dt>
          <dd>{formatAmount(stream.withdrawn)} QMS</dd>
        </div>
        <div>
          <dt>Still scheduled</dt>
          <dd>{formatAmount(values.scheduled)} QMS</dd>
        </div>
        {stream.refunded > 0n ? (
          <div>
            <dt>Returned to sender</dt>
            <dd>{formatAmount(stream.refunded)} QMS</dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
