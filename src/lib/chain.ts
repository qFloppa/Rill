import { isAddress, keccak256 } from "viem";
import type { Address, Hash } from "viem";
import { client, chain } from "./config";
import { rillAbi, rillRuntimeHash } from "../contracts/rill";
import { sameAddress } from "./domain";
import type { StreamRow } from "./domain";

export const legacyRuntimeHash =
  "0xf2c103e279572ac31806764e3b405b9e4c43651d3d4ac3356d818d0b21cc9b27";
export const v2RuntimeHash =
  "0xc1ac6dc9a1118b881e5066ce04c339dbc7f9592953e29dfc9c6b408e04942b20";
// Earlier V3 build compiled without CBOR metadata (bytecodeHash: "none", appendCBOR: false).
const v3NoMetadataRuntimeHash =
  "0x94e58cb16c4bafdfe1fecd78036526894a282ee91665091225f4ffe1edfc2f01";
// QMS Testnet redeployment, reproduced from RillStream.sol compiled as rill.sol
// with solc 0.8.38, Osaka, the optimizer disabled, and IPFS metadata.
const qmsRedeploymentRuntimeHash =
  "0x9ddefbe1978c5376b16910bb9088b51ffd5a44224fc2a1d42e97a38aaf3a8471";

export async function inspectContract(address: string, blockNumber?: bigint) {
  if (!isAddress(address))
    throw new Error("The configured stream contract address is invalid.");
  const [network, code] = await Promise.all([
    client.getChainId(),
    client.getBytecode({ address, blockNumber }),
  ]);
  if (network !== chain.id)
    throw new Error(
      "The RPC is on a different network. Transactions are disabled.",
    );
  const hash = code ? keccak256(code) : undefined;
  const version =
    hash === rillRuntimeHash || hash === v3NoMetadataRuntimeHash
      ? 3
      : hash === v2RuntimeHash || hash === qmsRedeploymentRuntimeHash
        ? 2
        : hash === legacyRuntimeHash
          ? 1
          : undefined;
  if (!version)
    throw new Error(
      "This address is not a verified rillX contract on this network.",
    );
  return { address, version };
}

export async function verifyContract(
  address: string,
  blockNumber?: bigint,
): Promise<Address> {
  return (await inspectContract(address, blockNumber)).address;
}
export async function readStream(
  address: Address,
  id: bigint,
  blockNumber: bigint,
  version = 1,
): Promise<StreamRow> {
  const [stream, label, nonCancellable] = await Promise.all([
    client.readContract({
      address,
      abi: rillAbi,
      functionName: "getStream",
      args: [id],
      blockNumber,
    }),
    version >= 2
      ? client.readContract({
          address,
          abi: rillAbi,
          functionName: "streamLabel",
          args: [id],
          blockNumber,
        })
      : "",
    version >= 3
      ? client.readContract({
          address,
          abi: rillAbi,
          functionName: "streamNonCancellable",
          args: [id],
          blockNumber,
        })
      : false,
  ]);
  return { ...stream, id, label, nonCancellable };
}
export type Snapshot = {
  blockNumber: bigint;
  finalizedBlock?: bigint;
  timestamp: bigint;
  balance?: bigint;
  streams: StreamRow[];
  count: bigint;
  detail?: StreamRow;
  verified?: Address;
  version?: number;
};
export async function readSnapshot(
  contract: string,
  wallet?: Address,
  page = 0,
  id?: bigint,
): Promise<Snapshot> {
  const [block, finalized] = await Promise.all([
    client.getBlock(),
    client.getBlock({ blockTag: "finalized" }).catch(() => undefined),
  ]);
  const finalizedBlock = finalized?.number ?? undefined;
  const balance = wallet
    ? await client.getBalance({ address: wallet, blockNumber: block.number })
    : undefined;
  if (!contract)
    return {
      blockNumber: block.number,
      finalizedBlock,
      timestamp: block.timestamp,
      balance,
      streams: [],
      count: 0n,
    };
  const { address, version } = await inspectContract(contract, block.number);
  const [count, detail] = await Promise.all([
    wallet
      ? client.readContract({
          address,
          abi: rillAbi,
          functionName: "streamCount",
          args: [wallet],
          blockNumber: block.number,
        })
      : 0n,
    id !== undefined
      ? readStream(address, id, block.number, version)
      : undefined,
  ]);
  const indexed: bigint[] = [];
  if (wallet) {
    const size = page < 0 ? 100n : 20n;
    const start = page < 0 ? 0n : BigInt(page * 20);
    const end = page < 0 ? count : start + size;
    // Never use a single page as a wallet total. Every read is pinned to this block.
    for (let cursor = start; cursor < end; cursor += size) {
      const [ids] = await client.readContract({
        address,
        abi: rillAbi,
        functionName: "streamsFor",
        args: [wallet, cursor, size],
        blockNumber: block.number,
      });
      indexed.push(...ids);
    }
  }
  const streams: StreamRow[] = [];
  const ids = [...new Set(indexed)];
  for (let i = 0; i < ids.length; i += 5)
    streams.push(
      ...(await Promise.all(
        ids
          .slice(i, i + 5)
          .map((itemId) => readStream(address, itemId, block.number, version)),
      )),
    );
  return {
    blockNumber: block.number,
    finalizedBlock,
    timestamp: block.timestamp,
    balance,
    streams,
    count,
    detail,
    verified: address,
    version,
  };
}
export type ActivityEvent = {
  hash: Hash;
  index: number;
  blockNumber: bigint;
  name: string;
  eventType: "created" | "withdrawal" | "cancelled" | "transferred";
  amount: bigint;
  streamId: bigint;
  detail?: string;
};
export async function readEvents(
  address: Address,
  toBlock: bigint,
  wallet?: Address,
  id?: bigint,
) {
  const fromBlock = toBlock >= 1999n ? toBlock - 1999n : 0n;
  // QMS Testnet's public RPC limits the size of each log query.
  const blocksPerRequest = 100n;
  const concurrentRequests = 4;
  const ranges = [];
  for (let start = fromBlock; start <= toBlock; start += blocksPerRequest) {
    const end = start + blocksPerRequest - 1n;
    ranges.push({ fromBlock: start, toBlock: end < toBlock ? end : toBlock });
  }
  const logs = [];
  for (let i = 0; i < ranges.length; i += concurrentRequests) {
    const results = await Promise.all(
      ranges.slice(i, i + concurrentRequests).map((range) =>
        client.getContractEvents({
          address,
          abi: rillAbi,
          ...range,
          strict: true,
        }),
      ),
    );
    logs.push(...results.flat());
  }
  const candidates = logs.filter(
    (log) => id === undefined || log.args.streamId === id,
  );
  const ownership = new Map<bigint, boolean>();
  if (wallet && id === undefined) {
    const ids = [...new Set(candidates.map((log) => log.args.streamId))];
    for (let i = 0; i < ids.length; i += 5)
      await Promise.all(
        ids.slice(i, i + 5).map(async (streamId) => {
          const stream = await readStream(address, streamId, toBlock);
          ownership.set(
            streamId,
            sameAddress(wallet, stream.sender) ||
              sameAddress(wallet, stream.recipient),
          );
        }),
      );
  }
  const events: ActivityEvent[] = candidates
    .filter(
      (log) =>
        id !== undefined ||
        ownership.get(log.args.streamId) ||
        (log.eventName === "RecipientTransferred" &&
          (sameAddress(wallet, log.args.previousRecipient) ||
            sameAddress(wallet, log.args.newRecipient))),
    )
    .map((log) => {
      if (log.eventName === "StreamCreated") {
        return {
          hash: log.transactionHash,
          index: log.logIndex,
          blockNumber: log.blockNumber,
          name: "Stream funded",
          eventType: "created" as const,
          amount: log.args.deposit,
          streamId: log.args.streamId,
        };
      }
      if (log.eventName === "Withdrawal") {
        return {
          hash: log.transactionHash,
          index: log.logIndex,
          blockNumber: log.blockNumber,
          name: "Withdrawal",
          eventType: "withdrawal" as const,
          amount: log.args.amount,
          streamId: log.args.streamId,
        };
      }
      if (log.eventName === "RecipientTransferred") {
        return {
          hash: log.transactionHash,
          index: log.logIndex,
          blockNumber: log.blockNumber,
          name: "Recipient rotated",
          eventType: "transferred" as const,
          amount: 0n,
          streamId: log.args.streamId,
          detail: log.args.newRecipient,
        };
      }
      return {
        hash: log.transactionHash,
        index: log.logIndex,
        blockNumber: log.blockNumber,
        name: "Stream cancelled",
        eventType: "cancelled" as const,
        amount: log.args.refund,
        streamId: log.args.streamId,
      };
    });
  events.sort((a, b) =>
    a.blockNumber === b.blockNumber
      ? b.index - a.index
      : a.blockNumber > b.blockNumber
        ? -1
        : 1,
  );
  return { events, fromBlock };
}
