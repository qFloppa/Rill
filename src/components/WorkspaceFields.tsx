import { useId, useState } from "react";
import { useRill } from "../context/RillContext";
import { useContacts } from "../hooks/useContacts";
import { durationLabel } from "../lib/domain";

const UNITS = [
  { label: "seconds", factor: 1 },
  { label: "minutes", factor: 60 },
  { label: "hours", factor: 3600 },
  { label: "days", factor: 86400 },
] as const;

export function CustomDurationInput({
  value,
  onChange,
}: {
  value: number;
  onChange: (seconds: number) => void;
}) {
  const initialFactor =
    value >= 86400 && value % 86400 === 0
      ? 86400
      : value >= 3600 && value % 3600 === 0
        ? 3600
        : value >= 60 && value % 60 === 0
          ? 60
          : 1;
  const [factor, setFactor] = useState<number>(initialFactor);
  const amount = value > 0 ? Math.round((value / factor) * 100) / 100 : "";
  return (
    <div className="custom-duration-row">
      <label className="custom-duration">
        Custom duration
        <div className="duration-unit-input">
          <input
            type="number"
            min="1"
            step="any"
            value={amount}
            aria-label="Duration amount"
            onChange={(event) => {
              const num = Number(event.target.value);
              onChange(Number.isFinite(num) ? Math.round(num * factor) : 0);
            }}
          />
          <select
            aria-label="Duration unit"
            value={factor}
            onChange={(event) => {
              const nextFactor = Number(event.target.value);
              setFactor(nextFactor);
              if (typeof amount === "number" && amount > 0) {
                onChange(Math.round(amount * nextFactor));
              }
            }}
          >
            {UNITS.map((unit) => (
              <option key={unit.factor} value={unit.factor}>
                {unit.label}
              </option>
            ))}
          </select>
        </div>
      </label>
    </div>
  );
}

export function DurationSelect({
  value,
  onChange,
  label = "Payout duration",
}: {
  value: number;
  onChange: (value: number) => void;
  label?: string;
}) {
  const id = useId();
  const options = [60, 3600, 86400, 604800, 2592000, 7776000];
  const [custom, setCustom] = useState(!options.includes(value));
  return (
    <div className="field duration-select">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={custom ? "custom" : value}
        onChange={(event) => {
          const selected = event.target.value;
          setCustom(selected === "custom");
          if (selected !== "custom") onChange(Number(selected));
        }}
      >
        {options.map((seconds) => (
          <option key={seconds} value={seconds}>
            {durationLabel(seconds)}
          </option>
        ))}
        <option value="custom">Custom duration</option>
      </select>
      {custom ? (
        <CustomDurationInput value={value} onChange={onChange} />
      ) : null}
    </div>
  );
}

export function ContactPicker({
  onSelect,
}: {
  onSelect: (address: string) => void;
}) {
  const { wallet } = useRill();
  const { contacts } = useContacts(wallet.account);
  const id = useId();
  if (!contacts.length) return null;
  return (
    <div className="contact-picker">
      <label htmlFor={id}>Saved recipient</label>
      <select
        id={id}
        value=""
        onChange={(event) => onSelect(event.target.value)}
      >
        <option value="">Choose a contact…</option>
        {contacts.map((contact) => (
          <option key={contact.address} value={contact.address}>
            {contact.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function V2Notice() {
  return (
    <div className="notice">
      <span>
        This deployment supports individual streams. Deploy rillX V3 to unlock
        names, batch payouts, scheduled starts, and batch claims.
      </span>
      <a className="text-link" href="#/setup">
        Set up V3 →
      </a>
    </div>
  );
}
