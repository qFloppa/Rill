import { useState } from "react";
import type { CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ArrowUpRight, Check, Lock, Wallet } from "lucide-react";
import { isAddress } from "viem";
import type { Address } from "viem";
import { useRill } from "../context/RillContext";
import type { Review } from "../context/RillContext";
import { useSnapshot } from "../hooks/useSnapshot";
import { chain } from "../lib/config";
import {
  durationLabel,
  formatAmount,
  formatRate,
  parseAmount,
  sameAddress,
  shortAddress,
  validateStream,
} from "../lib/domain";
import { friendlyError } from "../lib/transactions";
import {
  ContractNotice,
  ErrorNotice,
  MorphLabel,
  PageHeading,
} from "../components/Primitives";
import { ReviewDialog } from "../components/ReviewDialog";
import {
  ContactPicker,
  CustomDurationInput,
  V2Notice,
} from "../components/WorkspaceFields";
import {
  parsePaymentRequest,
  templates,
  validateLabel,
} from "../lib/workspace";

const RATE_UNITS = [
  { label: "sec", seconds: 1 },
  { label: "hour", seconds: 3600 },
  { label: "day", seconds: 86400 },
] as const;

export function Create({
  trial,
  search = "",
}: {
  trial: boolean;
  search?: string;
}) {
  const [prefill] = useState(() => {
    const params = new URLSearchParams(search);
    try {
      const request = parsePaymentRequest(params);
      if (request) return { request, error: "", renew: undefined };
    } catch (issue) {
      return {
        request: undefined,
        error: (issue as Error).message,
        renew: undefined,
      };
    }
    const rawRecipient = params.get("recipient") ?? "";
    const renew =
      params.get("renew") === "1" || isAddress(rawRecipient)
        ? {
            recipient: isAddress(rawRecipient) ? rawRecipient : "",
            amount: params.get("amount") ?? "",
            duration: Number(params.get("duration") ?? 0) || undefined,
            label: params.get("name") ?? "",
          }
        : undefined;
    return { request: undefined, error: "", renew };
  });
  const request = prefill.request;
  const renew = prefill.renew;
  const { wallet, contract, setWalletOpen, setFaucetOpen, prepare } = useRill();
  const { data, error: chainError } = useSnapshot(contract, wallet.account);
  const [self, setSelf] = useState(trial && !request && !renew?.recipient);
  const [recipient, setRecipient] = useState(
    request?.recipient ?? renew?.recipient ?? "",
  );
  const [label, setLabel] = useState(request?.label ?? renew?.label ?? "");
  const [amount, setAmount] = useState(
    request?.amount ?? renew?.amount ?? (trial ? "1.00" : ""),
  );
  const initialDuration = request?.duration ?? renew?.duration ?? 60;
  const [duration, setDuration] = useState(initialDuration);
  const [custom, setCustom] = useState(
    ![60, 3600, 86400].includes(initialDuration),
  );
  const [rateUnitIndex, setRateUnitIndex] = useState(
    initialDuration >= 86400 ? 2 : initialDuration >= 3600 ? 1 : 0,
  );
  const [scheduled, setScheduled] = useState(false);
  const [startInput, setStartInput] = useState("");
  const [nonCancellable, setNonCancellable] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [review, setReview] = useState<Review>();
  const address = self ? (wallet.account ?? "") : recipient.trim();
  const isV3 = data?.version === 3;
  const requestError =
    prefill.error ||
    (request && request.chainId !== chain.id
      ? "This request is for a different network. Ask for a link on the current Rill network."
      : "");
  let value = 0n;
  try {
    value = parseAmount(amount);
  } catch {
    /* An empty or invalid form is not a payment. */
  }
  const rateUnit = RATE_UNITS[rateUnitIndex];

  async function reviewStream() {
    setError("");
    if (requestError) {
      setError(requestError);
      return;
    }
    if (!wallet.account) {
      setWalletOpen(true);
      return;
    }
    const validation = validateStream(address, amount, duration);
    let parsedStart: number | undefined;
    if (scheduled && isV3) {
      const ms = Date.parse(startInput);
      const sec = Math.floor(ms / 1000);
      const nowSec = Math.floor(Date.now() / 1000);
      if (!Number.isFinite(ms) || sec <= nowSec + 30) {
        validation.startTime =
          "Choose a start time at least 1 minute in the future.";
      } else if (sec > nowSec + 31536000) {
        validation.startTime =
          "Scheduled start time must be within 365 days.";
      } else {
        parsedStart = sec;
      }
    }
    setErrors(validation);
    if (Object.keys(validation).length) return;
    setLoading(true);
    try {
      setReview(
        await prepare({
          action: "create",
          recipient: address as Address,
          duration,
          value: parseAmount(amount),
          label: validateLabel(label),
          ...(parsedStart ? { startTime: parsedStart } : {}),
          ...(isV3 && nonCancellable ? { nonCancellable: true } : {}),
        }),
      );
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Create a stream"
        subtitle="Set the payment. Let time take care of the rest."
      />
      {requestError ? (
        <ErrorNotice message={requestError} />
      ) : request ? (
        <div className="notice request-notice">
          <span>
            Payment request · Review the recipient and terms before funding.
            This link is an unsigned proposal, and you can edit the terms below.
          </span>
        </div>
      ) : null}
      {!request && !trial ? (
        <div className="template-row">
          <span className="small muted">START WITH</span>
          {templates.map((template) => (
            <button
              className="template-button"
              type="button"
              key={template.duration}
              onClick={() => {
                setDuration(template.duration);
                setCustom(![60, 3600, 86400].includes(template.duration));
                setRateUnitIndex(template.duration >= 86400 ? 2 : 0);
                if (template.duration === 60) {
                  setSelf(true);
                  setAmount("1.00");
                } else {
                  setSelf(false);
                  if ((data?.version ?? 0) >= 2) setLabel(template.label);
                }
              }}
            >
              {template.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="create-layout">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void reviewStream();
          }}
          noValidate
        >
          <div className="field">
            <div className="row-between">
              <label htmlFor="recipient">Recipient</label>
              <button
                type="button"
                className="text-button accent"
                onClick={() => {
                  setSelf(true);
                  if (!wallet.account) setWalletOpen(true);
                }}
              >
                Use my wallet
              </button>
            </div>
            <div className="recipient-input">
              {self ? <Wallet size={18} /> : null}
              <input
                id="recipient"
                value={
                  self
                    ? wallet.account
                      ? "Your connected wallet"
                      : ""
                    : recipient
                }
                placeholder={self ? "Connect your wallet" : "0x…"}
                onChange={(event) => {
                  setSelf(false);
                  setRecipient(event.target.value);
                }}
                aria-invalid={!!errors.recipient}
                aria-describedby="recipient-help recipient-error"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <p id="recipient-help" className="small muted">
              You can send a stream to yourself to try it out.
            </p>
            <ContactPicker
              onSelect={(value) => {
                setSelf(false);
                setRecipient(value);
              }}
            />
            {errors.recipient ? (
              <p id="recipient-error" className="field-error" role="alert">
                {errors.recipient}
              </p>
            ) : null}
          </div>
          {!trial || request ? (
            <div className="field">
              <label htmlFor="stream-name">Stream name</label>
              <input
                id="stream-name"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="November design retainer"
              />
              <p className="small muted">
                Optional. Names are public on chain.
              </p>
            </div>
          ) : null}
          <div className="field">
            <div className="row-between">
              <label htmlFor="amount">Total payment</label>
              <span className="small muted">
                Balance:{" "}
                {data?.balance === undefined
                  ? "—"
                  : formatAmount(data.balance, 3)}{" "}
                QMS
              </span>
            </div>
            <div className="amount-input">
              <input
                id="amount"
                placeholder="0.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                inputMode="decimal"
                aria-invalid={!!errors.amount}
                aria-describedby={errors.amount ? "amount-error" : undefined}
              />
              <span>QMS</span>
            </div>
            {errors.amount ? (
              <p id="amount-error" className="field-error" role="alert">
                {errors.amount}
              </p>
            ) : null}
          </div>
          <fieldset className="duration-field">
            <legend>Unlock over</legend>
            <div className="duration-options">
              {(
                [
                  [60, "1 minute"],
                  [3600, "1 hour"],
                  [86400, "1 day"],
                ] as const
              ).map(([seconds, label]) => {
                const selected = !custom && duration === seconds;
                return (
                  <button
                    type="button"
                    aria-pressed={selected}
                    key={seconds}
                    onClick={() => {
                      setCustom(false);
                      setDuration(seconds);
                    }}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="create-duration-pill"
                        className="duration-pill"
                        transition={{ type: "spring", duration: 0.32, bounce: 0.14 }}
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="segmented-label">{label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={custom}
                onClick={() => setCustom(true)}
              >
                {custom ? (
                  <motion.span
                    layoutId="create-duration-pill"
                    className="duration-pill"
                    transition={{ type: "spring", duration: 0.32, bounce: 0.14 }}
                    aria-hidden="true"
                  />
                ) : null}
                <span className="segmented-label">Custom</span>
              </button>
            </div>
            {custom ? (
              <CustomDurationInput value={duration} onChange={setDuration} />
            ) : null}
            <p className="small muted">
              {scheduled && isV3
                ? "Starts at the scheduled date and time below."
                : "Starts when your transaction confirms."}
            </p>
            {errors.duration ? (
              <p className="field-error" role="alert">
                {errors.duration}
              </p>
            ) : null}
          </fieldset>
          {isV3 && !trial ? (
            <div className="v3-options">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={scheduled}
                  onChange={(event) => setScheduled(event.target.checked)}
                />
                <span>Schedule a future start time</span>
              </label>
              {scheduled ? (
                <div className="field">
                  <label htmlFor="start-time">Start date &amp; time</label>
                  <input
                    id="start-time"
                    type="datetime-local"
                    value={startInput}
                    onChange={(event) => setStartInput(event.target.value)}
                  />
                  {errors.startTime ? (
                    <p className="field-error" role="alert">
                      {errors.startTime}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={nonCancellable}
                  onChange={(event) => setNonCancellable(event.target.checked)}
                />
                <span>
                  <Lock size={14} /> Lock stream (non-cancellable grant /
                  vesting)
                </span>
              </label>
            </div>
          ) : null}
          <div className="cancel-terms">
            <p>
              {nonCancellable && isV3 ? <Lock size={18} /> : <Check size={18} />}
              {nonCancellable && isV3
                ? "This stream is locked and cannot be cancelled."
                : "You can cancel at any time."}
            </p>
            <p className="muted small">
              {nonCancellable && isV3
                ? "The full funded amount is guaranteed to unlock for the recipient."
                : "The recipient keeps the amount already unlocked. The rest returns to you."}
            </p>
          </div>
          {wallet.account && !contract ? <ContractNotice /> : null}
          {chainError ? <ErrorNotice message={chainError} /> : null}
          {data?.version === 1 && label ? <V2Notice /> : null}
          {error ? <ErrorNotice message={error} /> : null}
          <button
            type="submit"
            className="primary"
            disabled={loading || !!requestError}
          >
            <MorphLabel
              busy={loading}
              text={
                loading
                  ? "Estimating network fee…"
                  : wallet.account
                    ? "Review stream"
                    : "Connect wallet to review"
              }
            />
            {!loading ? <ArrowUpRight size={17} /> : null}
          </button>
          <p className="small muted review-caption">
            You will review the network fee before signing.
          </p>
          {wallet.account &&
          ((data?.balance !== undefined && data.balance <= value) ||
            /not enough/i.test(error)) ? (
            <button
              className="text-button accent"
              type="button"
              onClick={() => setFaucetOpen(true)}
            >
              Get test QMS
            </button>
          ) : null}
        </form>
        <aside className="payment-preview">
          <h2>Your payment</h2>
          <p className="small muted">Preview · not started</p>
          <div className="row-between payment-route">
            <span>You</span>
            <span
              className={`route-track ${value > 0n ? "is-active" : ""}`}
              aria-hidden="true"
            />
            <ArrowRight size={18} />
            <span>
              {self || sameAddress(address, wallet.account)
                ? "You"
                : address
                  ? shortAddress(address)
                  : "Recipient"}
            </span>
          </div>
          <p className="small muted">Total payment</p>
          <p
            className="payment-amount"
            style={
              {
                "--amount-chars": formatAmount(value).length,
              } as CSSProperties
            }
          >
            {formatAmount(value)} QMS
          </p>
          <AnimatePresence>
            {nonCancellable && isV3 ? (
              <motion.span
                key="lock-pill"
                className="preview-lock-pill"
                initial={{ opacity: 0, scale: 0.94, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: -4 }}
                transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              >
                <Lock size={12} /> Locked · Non-cancellable
              </motion.span>
            ) : null}
          </AnimatePresence>
          <dl className="facts">
            <div>
              <dt>Duration</dt>
              <dd>{durationLabel(duration)}</dd>
            </div>
            <div>
              <dt>
                Rate{" "}
                <button
                  type="button"
                  className="text-button inline-toggle"
                  onClick={() =>
                    setRateUnitIndex((i) => (i + 1) % RATE_UNITS.length)
                  }
                >
                  (/{rateUnit.label})
                </button>
              </dt>
              <dd>
                <MorphLabel
                  text={`≈ ${formatRate(value, duration, rateUnit.seconds)} QMS / ${rateUnit.label}`}
                />
              </dd>
            </div>
            <div>
              <dt>Network</dt>
              <dd>{chain.name}</dd>
            </div>
          </dl>
          <div
            className={`mini-timeline ${value > 0n ? "is-active" : ""}`}
            aria-hidden="true"
          >
            {Array.from({ length: 30 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <div className="row-between small muted">
            <span>{scheduled && startInput ? "Scheduled start" : "Start"}</span>
            <span>Fully unlocked in {durationLabel(duration)}</span>
          </div>
          <p className="small muted preview-note">
            This is test QMS, with no monetary value. Your wallet pays a small
            network fee.
          </p>
        </aside>
      </div>
      <AnimatePresence>
        {review ? (
          <ReviewDialog
            key="create-review"
            review={review}
            onClose={() => setReview(undefined)}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}
