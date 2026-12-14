import { useState } from "react";
import type { CSSProperties } from "react";
import { AnimatePresence } from "motion/react";
import {
  ArrowUpRight,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { isAddress, zeroAddress } from "viem";
import type { Address } from "viem";
import { useRill } from "../context/RillContext";
import type { Review } from "../context/RillContext";
import { useSnapshot } from "../hooks/useSnapshot";
import { useContacts } from "../hooks/useContacts";
import {
  accounting,
  durationLabel,
  formatAmount,
  sameAddress,
  shortAddress,
  streamStatus,
} from "../lib/domain";
import { buildRenewHash } from "../lib/workspace";
import { chain, explorerUrl } from "../lib/config";
import { friendlyError } from "../lib/transactions";
import {
  ContractNotice,
  CopyButton,
  Dialog,
  ErrorNotice,
  MorphLabel,
  PageHeading,
} from "../components/Primitives";
import { StreamDetailSkeleton } from "../components/Skeletons";
import { ReviewDialog } from "../components/ReviewDialog";
import { ActivityFeed } from "../components/ActivityFeed";
import { Timeline } from "../components/Timeline";
import { RollingNumber } from "../components/RollingNumber";

export function StreamDetail({ id }: { id: bigint }) {
  const { contract, wallet, prepare, setWalletOpen, busy, pending } = useRill();
  const { data, error, refresh } = useSnapshot(contract, wallet.account, 0, id);
  const { contacts, upsert } = useContacts(wallet.account);
  const [review, setReview] = useState<Review>();
  const [actionError, setActionError] = useState("");
  const [loading, setLoading] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [nextRecipient, setNextRecipient] = useState("");
  const [rotateError, setRotateError] = useState("");
  const [savingContact, setSavingContact] = useState<string>();
  const [contactName, setContactName] = useState("");
  const [contactError, setContactError] = useState("");

  if (!contract)
    return (
      <>
        <PageHeading title="Stream details" />
        <ContractNotice />
      </>
    );
  if (error)
    return (
      <>
        <PageHeading title="Stream details" />
        <ErrorNotice message={error} retry={refresh} />
      </>
    );
  if (!data?.detail) return <StreamDetailSkeleton />;
  const stream = data.detail;
  const values = accounting(stream, data.timestamp);
  const self = sameAddress(stream.sender, stream.recipient);
  const recipient = sameAddress(stream.recipient, wallet.account);
  const sender = sameAddress(stream.sender, wallet.account);
  const duration = Number(stream.endTime - stream.startTime);
  const status = streamStatus(stream, data.timestamp);
  const pendingAction = pending.some(
    (tx) => tx.streamId === id.toString() && sameAddress(tx.contract, contract),
  );
  const senderContact = contacts.find((c) => sameAddress(c.address, stream.sender));
  const recipientContact = contacts.find((c) =>
    sameAddress(c.address, stream.recipient),
  );
  const canRotate =
    data.version === 3 &&
    recipient &&
    stream.withdrawn + stream.refunded < stream.deposit;

  async function action(type: "withdraw" | "cancel") {
    if (!wallet.account) {
      setWalletOpen(true);
      return;
    }
    setActionError("");
    setLoading(true);
    try {
      setReview(await prepare({ action: type, streamId: id }));
    } catch (error) {
      setActionError(friendlyError(error));
    } finally {
      setLoading(false);
    }
  }

  async function prepareRotation() {
    setRotateError("");
    const target = nextRecipient.trim();
    if (!isAddress(target) || target.toLowerCase() === zeroAddress) {
      setRotateError("Enter a valid, nonzero wallet address.");
      return;
    }
    if (sameAddress(target, stream.recipient)) {
      setRotateError("Enter a different address from the current recipient.");
      return;
    }
    setLoading(true);
    try {
      const prepared = await prepare({
        action: "transferRecipient",
        streamId: id,
        newRecipient: target as Address,
      });
      setRotating(false);
      setNextRecipient("");
      setReview(prepared);
    } catch (issue) {
      setRotateError(friendlyError(issue));
    } finally {
      setLoading(false);
    }
  }

  const date = (time: bigint) =>
    new Date(Number(time) * 1000).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  const contractUrl = explorerUrl("address", contract);
  const senderLabel = sender
    ? "Your wallet"
    : senderContact?.name ?? shortAddress(stream.sender);
  const recipientLabel = recipient
    ? "Your wallet"
    : recipientContact?.name ?? shortAddress(stream.recipient);

  const availableText = formatAmount(values.available);

  return (
    <>
      <PageHeading
        title={
          stream.label ||
          (self && sender && duration === 60
            ? "Your first minute"
            : `Stream #${id}`)
        }
        subtitle={`${self && sender ? "You to you" : `${senderLabel} to ${recipientLabel}`} · ${formatAmount(stream.deposit).replace(/\.0+$/, "")} QMS over ${duration === 60 ? "60 seconds" : durationLabel(duration)}`}
      >
        <div className="heading-actions">
          {stream.nonCancellable ? (
            <span className="stream-status locked-status">
              <Lock size={13} /> Non-cancellable
            </span>
          ) : null}
          <span className="stream-status">
            <i className="status-dot" />
            {status}
          </span>
        </div>
      </PageHeading>
      <div className="detail-layout">
        <div className="stream-primary">
          <section className="withdraw-card">
            <p className="muted">Available to withdraw</p>
            <p
              className="available-amount"
              style={
                { "--amount-chars": availableText.length } as CSSProperties
              }
              data-testid="available"
            >
              <RollingNumber value={availableText} flashOnChange />{" "}
              <span>QMS</span>
            </p>
            <div className="withdraw-actions">
              <button
                className="primary"
                disabled={
                  loading ||
                  busy ||
                  pendingAction ||
                  (wallet.account
                    ? !recipient ||
                      values.available === 0n ||
                      wallet.network !== chain.id
                    : false)
                }
                onClick={() => void action("withdraw")}
              >
                <MorphLabel
                  busy={pendingAction || loading}
                  text={
                    pendingAction
                      ? "Transaction pending…"
                      : loading
                        ? "Preparing…"
                        : !wallet.account
                          ? "Connect to withdraw"
                          : "Withdraw QMS"
                  }
                />
                {!pendingAction && !loading ? <ArrowUpRight size={18} /> : null}
              </button>
              <span className="small muted">
                {recipient
                  ? "To your connected wallet"
                  : "Only the recipient can withdraw"}
              </span>
            </div>
            {values.available === 0n ? (
              <p className="small muted empty-available">
                {stream.withdrawn === stream.deposit || stream.cancelledAt
                  ? "All available QMS has been withdrawn."
                  : status === "Scheduled"
                    ? `Unlocks starting ${date(stream.startTime)}.`
                    : "QMS becomes available as new blocks confirm."}
              </p>
            ) : null}
          </section>
          <Timeline stream={stream} timestamp={data.timestamp} />
        </div>
        <aside className="stream-facts">
          <h2>Stream details</h2>
          <dl className="facts">
            <div className="mobile-parties">
              <dt>From / to</dt>
              <dd>
                <CopyButton
                  compact
                  value={stream.sender}
                  label={sender ? "Your wallet" : senderContact?.name}
                />{" "}
                /{" "}
                <CopyButton
                  compact
                  value={stream.recipient}
                  label={recipient ? "your wallet" : recipientContact?.name}
                />
              </dd>
            </div>
            <div className="desktop-fact">
              <dt>From</dt>
              <dd className="party-cell">
                <CopyButton
                  compact
                  value={stream.sender}
                  label={sender ? "Your wallet" : senderContact?.name}
                />
                {wallet.account && !sender && !senderContact ? (
                  <button
                    type="button"
                    className="icon-button"
                    title="Save sender as contact"
                    aria-label="Save sender as contact"
                    onClick={() => {
                      setSavingContact(stream.sender);
                      setContactName("");
                      setContactError("");
                    }}
                  >
                    <UserPlus size={14} />
                  </button>
                ) : null}
              </dd>
            </div>
            <div className="desktop-fact">
              <dt>To</dt>
              <dd className="party-cell">
                <CopyButton
                  compact
                  value={stream.recipient}
                  label={recipient ? "Your wallet" : recipientContact?.name}
                />
                {wallet.account && !recipient && !recipientContact ? (
                  <button
                    type="button"
                    className="icon-button"
                    title="Save recipient as contact"
                    aria-label="Save recipient as contact"
                    onClick={() => {
                      setSavingContact(stream.recipient);
                      setContactName("");
                      setContactError("");
                    }}
                  >
                    <UserPlus size={14} />
                  </button>
                ) : null}
              </dd>
            </div>
            <div>
              <dt>Funded</dt>
              <dd>{formatAmount(stream.deposit)} QMS</dd>
            </div>
            <div>
              <dt>{status === "Scheduled" ? "Starts" : "Started"}</dt>
              <dd>{date(stream.startTime)}</dd>
            </div>
            <div>
              <dt>{stream.cancelledAt ? "Cancelled" : "Ends"}</dt>
              <dd>{date(stream.cancelledAt || stream.endTime)}</dd>
            </div>
            <div className="desktop-fact">
              <dt>Network</dt>
              <dd>{chain.name}</dd>
            </div>
          </dl>
          <div className="detail-links">
            {contractUrl ? (
              <a
                className="text-link"
                href={contractUrl}
                target="_blank"
                rel="noreferrer"
              >
                View on QMSScan <ArrowUpRight size={15} />
              </a>
            ) : null}
            <CopyButton value={location.href} label="Share stream" />
            <a className="text-link" href={buildRenewHash(stream)}>
              <RefreshCw size={14} /> Renew / stream again
            </a>
            {canRotate ? (
              <button
                type="button"
                className="text-button"
                disabled={loading || busy || pendingAction}
                onClick={() => {
                  setRotateError("");
                  setNextRecipient("");
                  setRotating(true);
                }}
              >
                <KeyRound size={14} /> Rotate recipient (PQ migration)
              </button>
            ) : null}
          </div>
          {sender &&
          !stream.nonCancellable &&
          !stream.cancelledAt &&
          data.timestamp < stream.endTime ? (
            <div className="cancel-action desktop-cancel">
              <button
                className="text-button accent"
                disabled={loading || busy || pendingAction}
                onClick={() => void action("cancel")}
              >
                Cancel stream
              </button>
              <p className="small muted">
                Unlocked QMS stays available to the recipient.
              </p>
            </div>
          ) : null}
        </aside>
      </div>
      {actionError ? <ErrorNotice message={actionError} /> : null}
      <ActivityFeed
        contract={data.verified!}
        block={data.blockNumber}
        finalizedBlock={data.finalizedBlock}
        streamId={id}
      />
      <div className="mobile-cancel">
        {sender &&
        !stream.nonCancellable &&
        !stream.cancelledAt &&
        data.timestamp < stream.endTime ? (
          <div className="cancel-action">
            <button
              className="text-button accent"
              disabled={loading || busy || pendingAction}
              onClick={() => void action("cancel")}
            >
              Cancel stream
            </button>
            <p className="small muted">
              Unlocked QMS stays available to the recipient.
            </p>
          </div>
        ) : null}
      </div>
      <p className="block-note small muted">
        Amounts confirmed at block {data.blockNumber.toString()}
        {data.finalizedBlock !== undefined ? (
          <span className="pq-pill">
            <ShieldCheck size={13} /> PQ-finalized #
            {data.finalizedBlock.toString()}
          </span>
        ) : null}{" "}
        ·{" "}
        <button className="text-button" onClick={refresh}>
          Refresh
        </button>
      </p>
      {status === "Completed" ? (
        <a className="text-link" href={buildRenewHash(stream)}>
          Renew this stream <ArrowUpRight size={16} />
        </a>
      ) : null}
      <AnimatePresence>
        {rotating ? (
          <Dialog
            key="rotate-dialog"
            title="Rotate recipient address"
            onClose={() => setRotating(false)}
          >
            <p className="muted">
              Transfer remaining withdrawal rights for Stream #{id.toString()} to
              another wallet—such as a hardware wallet or a future QMS
              post-quantum smart account—without cancelling the stream.
            </p>
            <div className="field">
              <label htmlFor="next-recipient">New recipient wallet</label>
              <input
                id="next-recipient"
                value={nextRecipient}
                onChange={(event) => setNextRecipient(event.target.value)}
                placeholder="0x…"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
            {rotateError ? <ErrorNotice message={rotateError} /> : null}
            <button
              className="primary full"
              disabled={loading || busy}
              onClick={() => void prepareRotation()}
            >
              {loading ? "Estimating network fee…" : "Review recipient rotation"}
            </button>
          </Dialog>
        ) : null}
        {savingContact ? (
          <Dialog
            key="contact-dialog"
            title="Save as contact"
            onClose={() => setSavingContact(undefined)}
          >
            <p className="small muted">{savingContact}</p>
            <div className="field">
              <label htmlFor="quick-contact-name">Contact name</label>
              <input
                id="quick-contact-name"
                value={contactName}
                onChange={(event) => setContactName(event.target.value)}
                placeholder="Alex · Design"
                autoFocus
              />
            </div>
            {contactError ? <ErrorNotice message={contactError} /> : null}
            <button
              className="primary full"
              onClick={() => {
                try {
                  if (upsert(savingContact, contactName)) {
                    setSavingContact(undefined);
                  }
                } catch (issue) {
                  setContactError((issue as Error).message);
                }
              }}
            >
              Save contact
            </button>
          </Dialog>
        ) : null}
        {review ? (
          <ReviewDialog
            key="detail-review"
            review={review}
            onClose={() => setReview(undefined)}
          >
            {review.action === "cancel" ? (
              <>
                <p>
                  The recipient keeps{" "}
                  <strong>{formatAmount(values.available)} QMS</strong> still
                  available to withdraw. About{" "}
                  <strong>{formatAmount(values.scheduled)} QMS</strong> returns to
                  you.
                </p>
                <p className="small muted">
                  These are estimates from the latest block. More QMS may unlock
                  before your cancellation confirms.
                </p>
              </>
            ) : review.action === "withdraw" ? (
              <p
                className="review-amount"
                style={
                  { "--amount-chars": availableText.length } as CSSProperties
                }
              >
                {availableText} <span>QMS available</span>
              </p>
            ) : null}
          </ReviewDialog>
        ) : null}
      </AnimatePresence>
    </>
  );
}
