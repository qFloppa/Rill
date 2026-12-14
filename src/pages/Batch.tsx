import { useState } from "react";
import type { CSSProperties } from "react";
import { AnimatePresence } from "motion/react";
import {
  ArrowUpRight,
  Bookmark,
  FileDown,
  FileUp,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { maxUint256 } from "viem";
import type { Address } from "viem";
import { useRill } from "../context/RillContext";
import type { Review } from "../context/RillContext";
import { useSnapshot } from "../hooks/useSnapshot";
import { usePayoutDrafts } from "../hooks/useDrafts";
import {
  durationLabel,
  formatAmount,
  parseAmount,
  validateStream,
} from "../lib/domain";
import {
  downloadTextFile,
  exportPayoutCsv,
  MAX_PAYOUTS,
  parsePayoutCsv,
  validateLabel,
} from "../lib/workspace";
import type { PayoutRow } from "../lib/workspace";
import { friendlyError } from "../lib/transactions";
import {
  ContactPicker,
  DurationSelect,
  V2Notice,
} from "../components/WorkspaceFields";
import {
  ContractNotice,
  Dialog,
  ErrorNotice,
  PageHeading,
} from "../components/Primitives";
import { ReviewDialog } from "../components/ReviewDialog";

const emptyRow = (): PayoutRow & { key: string } => ({
  key: crypto.randomUUID(),
  recipient: "",
  amount: "",
  label: "",
});
const ROW_DURATIONS = [
  { value: "", label: "Default duration" },
  { value: "60", label: "1 minute" },
  { value: "3600", label: "1 hour" },
  { value: "86400", label: "1 day" },
  { value: "604800", label: "7 days" },
  { value: "2592000", label: "30 days" },
  { value: "7776000", label: "90 days" },
];

export function Batch() {
  const { wallet, contract, setWalletOpen, setFaucetOpen, prepare } = useRill();
  const { data, error: chainError } = useSnapshot(contract, wallet.account);
  const { drafts, saveDraft, removeDraft } = usePayoutDrafts(wallet.account);
  const [rows, setRows] = useState([emptyRow(), emptyRow()]);
  const [duration, setDuration] = useState(604800);
  const [importing, setImporting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftError, setDraftError] = useState("");
  const [csv, setCsv] = useState("");
  const [csvError, setCsvError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [review, setReview] = useState<Review>();

  function update(
    key: string,
    field: keyof PayoutRow,
    value: string | number | undefined,
  ) {
    setRows((items) =>
      items.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
  }
  let total = 0n;
  for (const row of rows) {
    try {
      total += parseAmount(row.amount);
    } catch {
      /* Invalid rows are reported before review. */
    }
  }
  const seenRecipients = new Set<string>();
  const duplicateRecipients = new Set<string>();
  for (const row of rows) {
    const addr = row.recipient.trim().toLowerCase();
    if (!addr) continue;
    if (seenRecipients.has(addr)) duplicateRecipients.add(addr);
    seenRecipients.add(addr);
  }
  const hasPerRowDuration = rows.some((row) => row.duration !== undefined);

  async function reviewPayouts() {
    setError("");
    if (!wallet.account) {
      setWalletOpen(true);
      return;
    }
    setLoading(true);
    try {
      const payouts = rows.map((row, index) => {
        const rowDuration = row.duration ?? duration;
        const errors = validateStream(
          row.recipient.trim(),
          row.amount,
          rowDuration,
        );
        if (Object.keys(errors).length)
          throw new Error(
            `Recipient ${index + 1}: ${Object.values(errors)[0]}`,
          );
        return {
          recipient: row.recipient.trim() as Address,
          amount: parseAmount(row.amount),
          duration: BigInt(rowDuration),
          label: validateLabel(row.label),
        };
      });
      if (total > maxUint256)
        throw new Error("The combined payout exceeds the supported amount.");
      setReview(await prepare({ action: "batch", payouts, value: total }));
    } catch (issue) {
      setError(friendlyError(issue));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <PageHeading
        title="One team. One transaction."
        subtitle="Fund your contributors together. Every person gets their own stream."
      >
        <div className="heading-actions">
          <button
            className="secondary"
            type="button"
            onClick={() => {
              setDraftError("");
              setDraftName("");
              setSavingDraft(true);
            }}
          >
            <Bookmark size={16} /> Save draft
          </button>
          <button
            className="secondary"
            type="button"
            onClick={() =>
              downloadTextFile(
                "rill-payouts.csv",
                exportPayoutCsv(rows, hasPerRowDuration),
              )
            }
          >
            <FileDown size={16} /> Export CSV
          </button>
          <button
            className="secondary"
            type="button"
            onClick={() => {
              setCsvError("");
              setImporting(true);
            }}
          >
            <FileUp size={16} /> Import CSV
          </button>
        </div>
      </PageHeading>
      {data?.version === 1 ? <V2Notice /> : null}
      {drafts.length ? (
        <div className="drafts-bar">
          <span className="small muted">SAVED DRAFTS</span>
          {drafts.map((draft) => (
            <span className="draft-chip" key={draft.id}>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setDuration(draft.duration);
                  setRows(
                    draft.rows.map((row) => ({
                      ...row,
                      key: crypto.randomUUID(),
                    })),
                  );
                }}
              >
                {draft.name} ({draft.rows.length})
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Delete draft ${draft.name}`}
                onClick={() => removeDraft(draft.id)}
              >
                <Trash2 size={13} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="batch-layout">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void reviewPayouts();
          }}
          noValidate
        >
          <div className="section-heading">
            <h2>Your contributors</h2>
            <span className="count-badge">
              {rows.length} / {MAX_PAYOUTS}
            </span>
          </div>
          {duplicateRecipients.size > 0 ? (
            <div className="notice">
              <span>
                Duplicate recipient address detected. Each row will create its
                own separate stream.
              </span>
            </div>
          ) : null}
          <div className="payout-rows">
            {rows.map((row, index) => (
              <fieldset className="payout-row" key={row.key}>
                <legend>
                  <span className="recipient-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>{" "}
                  Recipient {index + 1}
                </legend>
                <div className="payout-row-fields">
                  <div className="field">
                    <label htmlFor={`${row.key}-recipient`}>
                      Wallet address
                    </label>
                    <input
                      id={`${row.key}-recipient`}
                      value={row.recipient}
                      placeholder="0x…"
                      onChange={(event) =>
                        update(row.key, "recipient", event.target.value)
                      }
                      spellCheck={false}
                      autoComplete="off"
                    />
                    <ContactPicker
                      onSelect={(address) =>
                        update(row.key, "recipient", address)
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`${row.key}-amount`}>Amount · QMS</label>
                    <input
                      id={`${row.key}-amount`}
                      value={row.amount}
                      placeholder="0.00"
                      inputMode="decimal"
                      onChange={(event) =>
                        update(row.key, "amount", event.target.value)
                      }
                    />
                  </div>
                  <div className="field payout-name">
                    <label htmlFor={`${row.key}-name`}>
                      Stream name{" "}
                      <span className="muted">· optional, public</span>
                    </label>
                    <input
                      id={`${row.key}-name`}
                      value={row.label}
                      placeholder="Design retainer"
                      onChange={(event) =>
                        update(row.key, "label", event.target.value)
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`${row.key}-duration`}>Duration</label>
                    <select
                      id={`${row.key}-duration`}
                      value={row.duration ? String(row.duration) : ""}
                      onChange={(event) =>
                        update(
                          row.key,
                          "duration",
                          event.target.value
                            ? Number(event.target.value)
                            : undefined,
                        )
                      }
                    >
                      {ROW_DURATIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.value
                            ? opt.label
                            : `Default (${durationLabel(duration)})`}
                        </option>
                      ))}
                      {row.duration &&
                      !ROW_DURATIONS.some(
                        (opt) => opt.value === String(row.duration),
                      ) ? (
                        <option value={String(row.duration)}>
                          {durationLabel(row.duration)}
                        </option>
                      ) : null}
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-button remove-payout"
                  aria-label={`Remove recipient ${index + 1}`}
                  disabled={rows.length === 1}
                  onClick={() =>
                    setRows((items) =>
                      items.filter((item) => item.key !== row.key),
                    )
                  }
                >
                  <Trash2 size={16} />
                </button>
              </fieldset>
            ))}
          </div>
          <button
            type="button"
            className="secondary add-recipient"
            disabled={rows.length >= MAX_PAYOUTS}
            onClick={() => setRows((items) => [...items, emptyRow()])}
          >
            <Plus size={17} /> Add recipient
          </button>
          {error || chainError ? (
            <ErrorNotice message={error || chainError!} />
          ) : null}
          {!contract ? <ContractNotice /> : null}
          <button
            className="primary full batch-mobile-review"
            disabled={loading || data?.version === 1}
          >
            {loading
              ? "Estimating network fee…"
              : wallet.account
                ? `Review ${rows.length} payouts`
                : "Connect wallet to review"}
            <ArrowUpRight size={17} />
          </button>
        </form>
        <aside className="payment-preview payout-summary">
          <span className="eyebrow">PAYOUT SUMMARY</span>
          <h2>
            A shared start.
            <br />
            Individual streams.
          </h2>
          <p className="small muted summary-label">Total to fund</p>
          <p
            className="payment-amount"
            style={
              {
                "--amount-chars": formatAmount(total).length,
              } as CSSProperties
            }
          >
            {formatAmount(total)} <span>QMS</span>
          </p>
          {wallet.account ? (
            <p className="small muted">
              Wallet balance:{" "}
              {data?.balance === undefined
                ? "—"
                : `${formatAmount(data.balance, 3)} QMS`}
              {data?.balance !== undefined && data.balance < total ? (
                <>
                  {" "}
                  ·{" "}
                  <button
                    type="button"
                    className="text-button accent"
                    onClick={() => setFaucetOpen(true)}
                  >
                    Get test QMS
                  </button>
                </>
              ) : null}
            </p>
          ) : null}
          <div className="summary-people">
            <Users size={17} /> {rows.length} contributors · 1 transaction
          </div>
          <DurationSelect
            value={duration}
            onChange={setDuration}
            label="Default payout duration"
          />
          <p className="small muted">
            All streams start together after confirmation. Recipients withdraw
            independently as their payments unlock.
          </p>
          <div className="summary-rule" />
          <p className="small muted">
            You fund the full total upfront, plus the network fee. You can
            cancel individual streams; unlocked amounts stay with recipients.
          </p>
        </aside>
      </div>
      <AnimatePresence>
        {review ? (
          <ReviewDialog
            key="batch-review"
            review={review}
            onClose={() => setReview(undefined)}
          />
        ) : null}
        {savingDraft ? (
          <Dialog
            key="save-draft-dialog"
            title="Save payout draft"
            onClose={() => setSavingDraft(false)}
          >
            <p className="muted">
              Saved locally in this browser so you can reuse this contributor list
              next cycle.
            </p>
            <div className="field">
              <label htmlFor="draft-name">Draft name</label>
              <input
                id="draft-name"
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                placeholder="Monthly engineering payroll"
                autoFocus
              />
            </div>
            {draftError ? <ErrorNotice message={draftError} /> : null}
            <button
              className="primary full"
              onClick={() => {
                try {
                  saveDraft(
                    draftName,
                    duration,
                    rows.map(({ recipient, amount, label, duration: d }) => ({
                      recipient,
                      amount,
                      label,
                      ...(d ? { duration: d } : {}),
                    })),
                  );
                  setSavingDraft(false);
                } catch (issue) {
                  setDraftError((issue as Error).message);
                }
              }}
            >
              Save draft
            </button>
          </Dialog>
        ) : null}
        {importing ? (
          <Dialog
            key="import-csv-dialog"
            title="Bring your payout list."
            onClose={() => setImporting(false)}
          >
            <p className="muted">
              Paste a CSV or choose a file. Use the headers{" "}
              <code>recipient,amount,name</code> (or{" "}
              <code>recipient,amount,name,duration</code> for per-row seconds).
              Importing replaces the current rows.
            </p>
            <div className="action-row">
              <label className="file-upload">
                Choose CSV file
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    if (file.size > 50000) {
                      setCsvError(
                        "CSV is too large. Import up to 25 recipients.",
                      );
                      return;
                    }
                    try {
                      setCsv(await file.text());
                      setCsvError("");
                    } catch {
                      setCsvError(
                        "The file could not be read. Try pasting its contents.",
                      );
                    }
                  }}
                />
              </label>
              <button
                type="button"
                className="text-button accent"
                onClick={() =>
                  downloadTextFile(
                    "rill-sample-payouts.csv",
                    "recipient,amount,name\n0x000000000000000000000000000000000000dEaD,10,Design retainer\n",
                  )
                }
              >
                Download sample CSV
              </button>
            </div>
            <label htmlFor="csv-input">CSV contents</label>
            <textarea
              id="csv-input"
              value={csv}
              onChange={(event) => setCsv(event.target.value)}
              rows={7}
              placeholder={"recipient,amount,name\n0x…,10,Design retainer"}
              spellCheck={false}
            />
            {csvError ? <ErrorNotice message={csvError} /> : null}
            <button
              className="primary full"
              onClick={() => {
                try {
                  setRows(
                    parsePayoutCsv(csv).map((row) => ({
                      ...row,
                      key: crypto.randomUUID(),
                    })),
                  );
                  setImporting(false);
                  setError("");
                } catch (issue) {
                  setCsvError((issue as Error).message);
                }
              }}
            >
              Use these recipients
            </button>
          </Dialog>
        ) : null}
      </AnimatePresence>
    </>
  );
}
