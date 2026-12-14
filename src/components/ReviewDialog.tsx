import { useState } from "react";
import { formatUnits } from "viem";
import type { CSSProperties, ReactNode } from "react";
import { useRill } from "../context/RillContext";
import type { Review } from "../context/RillContext";
import { chain } from "../lib/config";
import { durationLabel, formatAmount } from "../lib/domain";
import { friendlyError } from "../lib/transactions";
import { CopyButton, Dialog, ErrorNotice, MorphLabel } from "./Primitives";

export function ReviewDialog({
  review,
  onClose,
  children,
}: {
  review: Review;
  onClose: () => void;
  children?: ReactNode;
}) {
  const { submit, busy, wallet } = useRill();
  const [error, setError] = useState("");
  const changed = wallet.version !== review.revision;
  const title =
    review.action === "cancel"
      ? "Cancel this stream?"
      : review.action === "withdraw"
        ? "Review withdrawal"
        : review.action === "withdrawMany"
          ? `Withdraw from ${review.streamIds?.length ?? 0} streams`
          : review.action === "transferRecipient"
            ? "Rotate stream recipient"
            : review.action === "deploy"
              ? "Deploy rillX"
              : review.action === "batch"
                ? `Review ${review.payouts!.length} payouts`
                : "Review your stream";
  return (
    <Dialog title={title} onClose={onClose}>
      {review.action === "create" ? (
        <>
          <p
            className="review-amount"
            style={
              {
                "--amount-chars": formatUnits(review.value ?? 0n, 18).length,
              } as CSSProperties
            }
          >
            {formatUnits(review.value ?? 0n, 18)} <span>QMS</span>
          </p>
          {review.label ? <p className="review-name">{review.label}</p> : null}
          <dl className="facts">
            <div>
              <dt>Recipient</dt>
              <dd>
                <CopyButton value={review.recipient!} />
              </dd>
            </div>
            <div>
              <dt>Unlock over</dt>
              <dd>{durationLabel(review.duration!)}</dd>
            </div>
            {review.startTime ? (
              <div>
                <dt>Scheduled start</dt>
                <dd>{new Date(review.startTime * 1000).toLocaleString()}</dd>
              </div>
            ) : null}
            {review.nonCancellable ? (
              <div>
                <dt>Cancellation</dt>
                <dd>Locked · Non-cancellable</dd>
              </div>
            ) : null}
          </dl>
          <p className="small muted">
            {review.startTime
              ? "Accrual begins at the scheduled start time."
              : "Starts when your transaction confirms."}
            {review.nonCancellable
              ? " Once funded, this stream cannot be cancelled."
              : ""}
          </p>
        </>
      ) : null}
      {review.action === "transferRecipient" ? (
        <>
          <dl className="facts">
            <div>
              <dt>Stream</dt>
              <dd>#{review.streamId?.toString()}</dd>
            </div>
            <div>
              <dt>New recipient</dt>
              <dd>
                <CopyButton value={review.newRecipient!} />
              </dd>
            </div>
          </dl>
          <p className="small muted">
            Only the new wallet will be able to withdraw remaining unlocked QMS.
            This action cannot be reversed from your current wallet.
          </p>
        </>
      ) : null}
      {review.action === "batch" ? (
        <>
          <p
            className="review-amount"
            style={
              {
                "--amount-chars": formatAmount(review.value ?? 0n).length,
              } as CSSProperties
            }
          >
            {formatAmount(review.value ?? 0n)} <span>QMS total</span>
          </p>
          <p className="small muted">
            One atomic transaction. Every recipient gets an independent stream.
          </p>
          <ol className="review-payouts">
            {review.payouts!.map((payout, index) => (
              <li key={index}>
                <div>
                  <strong>{payout.label || `Recipient ${index + 1}`}</strong>
                  <strong>{formatUnits(payout.amount, 18)} QMS</strong>
                </div>
                <span className="full-address">{payout.recipient}</span>
                <span className="small muted">
                  Unlocks over {durationLabel(Number(payout.duration))}
                </span>
              </li>
            ))}
          </ol>
          <p className="small muted">
            Exact total: {formatUnits(review.value ?? 0n, 18)} QMS. All streams
            start when this transaction confirms.
          </p>
        </>
      ) : null}
      {children}
      <dl className="facts">
        <div>
          <dt>Network</dt>
          <dd>{chain.name}</dd>
        </div>
        <div>
          <dt>Estimated maximum fee</dt>
          <dd>{formatAmount(review.fee, 8)} QMS</dd>
        </div>
      </dl>
      <p className="small muted">
        Your wallet pays the network fee separately. Unused gas is not charged.
      </p>
      {error || changed ? (
        <ErrorNotice
          message={
            changed
              ? "Your wallet changed. Close this review and review the action again."
              : error
          }
        />
      ) : null}
      <button
        className="primary full"
        disabled={busy || changed}
        onClick={async () => {
          setError("");
          try {
            await submit(review);
            onClose();
          } catch (error) {
            setError(friendlyError(error));
          }
        }}
      >
        <MorphLabel
          busy={busy}
          text={
            busy
              ? "Confirm in your wallet…"
              : review.action === "cancel"
                ? "Confirm cancellation"
                : review.action === "transferRecipient"
                  ? "Confirm recipient rotation"
                  : "Confirm in wallet"
          }
        />
      </button>
      <button className="text-button full" onClick={onClose}>
        Back
      </button>
    </Dialog>
  );
}
