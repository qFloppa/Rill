## Introducing **rillX** — Native QMS Payment Streams

Hey everyone! I'm building **rillX**, a contributor payment streaming app on **QMS Testnet** — fund your team in one transaction, share payment requests, and let each recipient withdraw as their QMS unlocks linearly over time.

🔗 **Try it out:** https://rillx.bond

### Key Features (V3 Live on QMS Testnet)
- **Atomic batch payouts & claims** — Create up to **25 contributor streams** in a single transaction (via editable rows or CSV) and claim from up to **25 incoming streams** at once.
- **Scheduled starts & non-cancellable streams** — Schedule streams to begin up to **365 days** in the future, and optionally lock them as permanently non-cancellable.
- **Recipient key rotation** — Rotate the receiving address of an active stream (`transferRecipient`) without interrupting accrual.
- **Shareable payment requests** — Generate unsigned request links with exact amount, duration, and stream name — no transaction required to create a link.
- **Full wallet overview** — Track withdrawable QMS, incoming/outgoing commitments, a **7-day release forecast**, and transaction history in **Precision Light** or **Obsidian Dark** mode.
- **Quick 1-minute trial** — Test the full flow with a 1-minute stream of **1 test QMS** to your own wallet.
- **Zero fees & immutable** — Uses native QMS (no token approvals), has no admin keys or upgrade hooks, **0% protocol fee**, and V3 source/ABI is verified on QMSScan.

### A quick note on QMS PQ Finality & Signing
- **PQ-finalized status:** rillX tracks confirmation and QMS finality separately by reading QMS Testnet's `finalized` block tag and marking activity as **PQ-finalized** once a transaction's block is finalized by the network.
- **Wallet signing:** rillX currently uses standard EVM wallet signing — it does **not** implement post-quantum wallet cryptography itself. Recipient key rotation is simply there so recipients can move an active stream to a new address (like a hardware wallet or a future PQ account once supported) without interrupting accrual.

### Links
- **App:** <https://rillx.bond>
- **QMS Testnet Faucet:** <https://faucet.testnet.qms.finance>
- **Verified V3 Contract:** <https://testnet.qmsscan.io/address/0xC5E637beAAbDb0C92177f9903Ed340752aAe7876?tab=contract>

---
**rillX is still in active development**, so any feedback, bug reports, UX thoughts, or feature requests are really appreciated. Drop your thoughts below or try a quick test stream and let me know how it feels!
