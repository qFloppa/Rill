import { useMemo, useState } from "react";
import { chain } from "../lib/config";
import { getSaved, save } from "../lib/storage";
import type { PayoutRow } from "../lib/workspace";

export type PayoutDraft = {
  id: string;
  name: string;
  duration: number;
  rows: PayoutRow[];
  updatedAt: number;
};

export function usePayoutDrafts(wallet?: string) {
  const key = `drafts:${chain.id}:${wallet?.toLowerCase() ?? "guest"}`;
  const [version, setVersion] = useState(0);
  const drafts = useMemo((): PayoutDraft[] => {
    try {
      const parsed: unknown = JSON.parse(getSaved(key) ?? "[]");
      return Array.isArray(parsed)
        ? parsed.filter(
            (item): item is PayoutDraft =>
              item &&
              typeof item.id === "string" &&
              typeof item.name === "string" &&
              typeof item.duration === "number" &&
              Array.isArray(item.rows),
          )
        : [];
    } catch {
      return [];
    }
  }, [key, version]);

  function write(next: PayoutDraft[]) {
    save(key, JSON.stringify(next.slice(0, 12)));
    setVersion((v) => v + 1);
  }

  function saveDraft(name: string, duration: number, rows: PayoutRow[]) {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Give this draft a name.");
    const next: PayoutDraft = {
      id: crypto.randomUUID(),
      name: trimmed.slice(0, 60),
      duration,
      rows,
      updatedAt: Date.now(),
    };
    write([next, ...drafts.filter((item) => item.name !== next.name)]);
  }

  function removeDraft(id: string) {
    write(drafts.filter((item) => item.id !== id));
  }

  return { drafts, saveDraft, removeDraft };
}

export type SavedRequest = {
  id: string;
  url: string;
  amount: string;
  duration: number;
  label: string;
  recipient: string;
  createdAt: number;
};

export function useRecentRequests(wallet?: string) {
  const key = `requests:${chain.id}:${wallet?.toLowerCase() ?? "guest"}`;
  const [version, setVersion] = useState(0);
  const recent = useMemo((): SavedRequest[] => {
    try {
      const parsed: unknown = JSON.parse(getSaved(key) ?? "[]");
      return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
    } catch {
      return [];
    }
  }, [key, version]);

  function add(entry: Omit<SavedRequest, "id" | "createdAt">) {
    const next: SavedRequest = {
      ...entry,
      id: crypto.randomUUID(),
      createdAt: Date.now(),
    };
    save(
      key,
      JSON.stringify([next, ...recent.filter((r) => r.url !== entry.url)].slice(0, 8)),
    );
    setVersion((v) => v + 1);
  }

  function remove(id: string) {
    save(key, JSON.stringify(recent.filter((r) => r.id !== id)));
    setVersion((v) => v + 1);
  }

  return { recent, add, remove };
}
