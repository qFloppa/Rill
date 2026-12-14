import { useCallback, useEffect, useRef, useState } from "react";
import type { Address } from "viem";
import { client } from "../lib/config";
import { readSnapshot } from "../lib/chain";
import type { Snapshot } from "../lib/chain";

export function useSnapshot(
  contract: string,
  wallet?: Address,
  page = 0,
  id?: bigint,
) {
  const key = `${contract}:${wallet}:${page}:${id}`;
  const [result, setResult] = useState<{
    key: string;
    data?: Snapshot;
    error?: string;
  }>();
  const [refreshIndex, refresh] = useState(0);
  const lastBlock = useRef<{ key: string; block?: bigint }>({ key });
  const refreshNow = useCallback(() => {
    lastBlock.current = { key, block: undefined };
    refresh((value) => value + 1);
  }, [key]);
  useEffect(() => {
    let active = true,
      running = false;
    lastBlock.current = { key, block: undefined };
    const update = async (force = false) => {
      if (running) return;
      running = true;
      try {
        if (!force && lastBlock.current.key === key && lastBlock.current.block !== undefined) {
          const current = await client.getBlockNumber();
          if (current === lastBlock.current.block) return;
        }
        const data = await readSnapshot(contract, wallet, page, id);
        if (active) {
          lastBlock.current = { key, block: data.blockNumber };
          setResult({ key, data });
        }
      } catch (error) {
        if (active)
          setResult({
            key,
            error:
              error instanceof Error && !("shortMessage" in error)
                ? error.message
                : "Chain data is unavailable. Check your connection and retry.",
          });
      } finally {
        running = false;
      }
    };
    void update(true);
    const timer = setInterval(() => {
      if (!document.hidden) void update(false);
    }, 3000);
    const onFocus = () => void update(true);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [key, contract, wallet, page, id, refreshIndex]);
  return {
    data: result?.key === key ? result.data : undefined,
    error: result?.key === key ? result.error : undefined,
    refresh: refreshNow,
  };
}
