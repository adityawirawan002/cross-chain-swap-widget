# @moni73/swap-widget

**Drop-in 10-rail, 59-chain non-custodial Swap & Bridge Web Component (`<moni-swap-widget>`) + Developer CLI (`agentroute-cli`).**

Powered by the live [AgentRoute v2.3.0](https://route.monis.dpdns.org) multi-rail router.

**Live Interactive Demo:** [https://adityawirawan002.github.io/cross-chain-swap-widget/](https://adityawirawan002.github.io/cross-chain-swap-widget/)

- **Zero dependencies & `innerHTML`-free pure DOM** (pure ESM, Shadow DOM Web Component + Node 18+ CLI)
- **One-attribute Polymarket & Popular Corridor Presets (`v1.1.0`)** — `preset="polymarket-base"`, `preset="polymarket-arb"`, `preset="polymarket-sol"`, `preset="sol-rug-shield"`, plus built-in `show-presets` switcher bar & exported `SWAP_WIDGET_PRESETS`
- **Zero API keys, zero signup, zero KYC**
- **100% non-custodial** — quotes and unsigned calldata builds are free; users sign directly in their own EVM (`window.ethereum`) or Solana (`window.solana`) wallet
- **10 live liquidity rails across 59 chains:**
  - **Single-chain EVM swaps (6 chains):** KyberSwap, ParaSwap / Velora Augustus v6.2, 0x Swap API v2 (`provider=auto` picks best output)
  - **Solana swaps:** Jupiter Ultra V2
  - **Cross-chain bridges (59 chains):** Relay.link, Across Protocol, deBridge DLN, LI.FI, Mayan Finance Swift v2 (`provider=auto` compares in parallel)
  - **MEV-protected intents (4 chains):** CoW Swap batch auctions (CLI & SDK)

---

## 1-Line HTML Embed

Drop into any static HTML page, docs site, or dApp — no bundler required:

```html
<script type="module" src="https://unpkg.com/@moni73/swap-widget@1.1.0/src/widget.js"></script>
<moni-swap-widget theme="dark" default-chain="base" default-in="ETH" default-out="USDC" default-amount="0.01"></moni-swap-widget>
```

### Polymarket Polygon USDC.e Bridge & Corridor Presets (`v1.1.0`)

```html
<!-- 1-attribute Polymarket Base USDC -> Polygon USDC.e bridge with one-click preset switcher -->
<moni-swap-widget
  theme="dark"
  preset="polymarket-base"
  show-presets
></moni-swap-widget>

<!-- Override any field on top of a preset -->
<moni-swap-widget
  theme="light"
  preset="polymarket-sol"
  default-amount="100"
></moni-swap-widget>
```

| Preset ID | Mode | Corridor | Default Pair | Default Amount |
|---|---|---|---|---|
| `polymarket-base` | `bridge` | Base → Polygon | `USDC` → `USDC.e` | `25` |
| `polymarket-arb` | `bridge` | Arbitrum → Polygon | `USDC` → `USDC.e` | `25` |
| `polymarket-sol` | `bridge` | Solana → Polygon | `USDC` → `USDC.e` | `25` |
| `sol-rug-shield` | `swap` | Solana (Jupiter Ultra V2) | `USDC` → `JUP` | `10` |
| `sol-usdc-sol` | `swap` | Solana (Jupiter Ultra V2) | `USDC` → `SOL` | `25` |
| `base-eth-usdc` | `swap` | Base | `ETH` → `USDC` | `0.01` |
| `base-arb-usdc` | `bridge` | Base → Arbitrum | `USDC` → `USDC` | `25` |

### Light Theme + Cross-Chain Bridge Mode

```html
<moni-swap-widget
  theme="light"
  mode="bridge"
  default-chain="base"
  default-to-chain="arbitrum"
  default-in="USDC"
  default-out="USDC"
  default-amount="10"
></moni-swap-widget>
```

---

## React / Next.js Usage

```bash
npm install @moni73/swap-widget
```

```jsx
"use client";
import { useEffect } from "react";
import { registerSwapWidget } from "@moni73/swap-widget";

export function SwapCard() {
  useEffect(() => {
    registerSwapWidget();
  }, []);

  return (
    <moni-swap-widget
      theme="dark"
      default-chain="base"
      default-in="ETH"
      default-out="USDC"
      default-amount="0.01"
    />
  );
}
```

> **SSR-safe:** Importing `@moni73/swap-widget` in Next.js, Remix, Astro, or Node.js never touches `window` or `customElements` until a browser runtime is present.

### Widget Attributes & Events

| Attribute | Default | Description |
|---|---|---|
| `theme` | `dark` | `dark` or `light` |
| `mode` | `swap` | `swap` (7 core DEX chains) or `bridge` (59 cross-chain networks) |
| `preset` | *(none)* | Apply a corridor preset (`polymarket-base`, `polymarket-arb`, `polymarket-sol`, `sol-rug-shield`, `sol-usdc-sol`, `base-eth-usdc`, `base-arb-usdc`). Explicit attributes override preset values. Also readable/writable as `element.preset` and `element.applyPreset(id)`. |
| `show-presets` | *(off)* | Render one-click preset buttons inside the widget. Empty / `true` shows the 4 flagship corridors, or pass a comma-separated list (e.g. `show-presets="polymarket-base,polymarket-arb,sol-rug-shield"`). |
| `api-base` | `https://route.monis.dpdns.org` | AgentRoute API base URL |
| `default-chain` | `base` | Initial chain (or origin chain in bridge mode) |
| `default-to-chain` | `arbitrum` | Destination chain in bridge mode |
| `default-in` | `ETH` | Initial input token symbol or address |
| `default-out` | `USDC` | Initial output token symbol or address |
| `default-amount` | `0.01` | Initial input amount |
| `slippage-bps` | `50` | Slippage tolerance in basis points (`50` = 0.50%) |
| `provider` | `auto` | Routing provider (`auto`, `kyberswap`, `paraswap`, `0x`, `relay`, `across`, `debridge`, `lifi`, `mayan`) |

**Custom DOM Events (`bubbles: true, composed: true`):**
- `moni-quote` — fired when a fresh live quote arrives (`event.detail.quote`)
- `moni-preset-change` — fired when a corridor preset is applied (`event.detail.preset`)
- `moni-tx-built` — fired when unsigned calldata / transaction is built (`event.detail.built`)
- `moni-tx-sent` — fired when the user's wallet broadcasts a tx (`event.detail.hash`, `event.detail.explorerUrl`)
- `moni-error` — fired on API or wallet errors (`event.detail.message`)

---

## Developer CLI (`agentroute-cli`)

Run immediately via `npx` with zero install or API keys:

```bash
# List the 7 core swap chains and their default token registries
npx @moni73/swap-widget chains

# List all 59 supported cross-chain bridge networks
npx @moni73/swap-widget chains --bridge

# List built-in Polymarket & popular corridor presets
npx @moni73/swap-widget presets

# Bridge Base USDC -> Polygon USDC.e for Polymarket via preset
npx @moni73/swap-widget bridge --preset polymarket-base --amount 25

# Best live single-chain swap quote (Base: ETH -> USDC)
npx @moni73/swap-widget quote --chain base --in ETH --out USDC --amount 0.01

# Compare all EVM swap aggregators side-by-side
npx @moni73/swap-widget quote --chain base --in ETH --out USDC --amount 0.01 --compare

# Live Solana quote via Jupiter Ultra V2
npx @moni73/swap-widget quote --chain solana --in SOL --out USDC --amount 0.1

# Best live cross-chain bridge quote (Base -> Arbitrum USDC)
npx @moni73/swap-widget bridge --from base --to arbitrum --token USDC --amount 10

# Build unsigned EVM swap calldata (pipeable JSON)
npx @moni73/swap-widget build --chain base --in ETH --out USDC --amount 0.01 --sender 0xYourWallet --json

# MEV-protected CoW Swap intent quote
npx @moni73/swap-widget mev --chain base --in WETH --out USDC --amount 0.01

# Inspect full transparent fee table & live router health
npx @moni73/swap-widget fees
npx @moni73/swap-widget health
```

Append `--json` to any command for clean machine-readable JSON output.

---

## JavaScript / ESM Client SDK

```js
import { AgentRouteClient, SWAP_WIDGET_PRESETS, resolveSwapWidgetPreset } from "@moni73/swap-widget/client";

console.log(Object.keys(SWAP_WIDGET_PRESETS));
console.log(resolveSwapWidgetPreset("polymarket-base"));

const client = new AgentRouteClient();
const quote = await client.quote({
  chain: "base",
  tokenIn: "ETH",
  tokenOut: "USDC",
  amountIn: "0.01",
  provider: "auto",
});

const unsignedTx = await client.buildFromQuote(quote, {
  sender: "0xYourWalletAddress",
  slippageBps: 50,
});
console.log(unsignedTx.to, unsignedTx.data, unsignedTx.value);
```

---

## Live API Endpoints (`https://route.monis.dpdns.org`)

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | `GET` | Live status, rail count (10), chain counts (7 core / 59 bridge) |
| `/api/chains` | `GET` | 7 core swap chains (`base`, `arbitrum`, `ethereum`, `optimism`, `polygon`, `bsc`, `solana`) & token registries |
| `/api/bridge/chains` | `GET` | 59-chain cross-chain bridge directory |
| `/api/quote` | `GET` | Best swap quote (`chain`, `tokenIn`, `tokenOut`, `amountIn`, `provider=auto`) |
| `/api/swap/compare` | `GET` | Parallel comparison across KyberSwap, ParaSwap v6.2, and 0x v2 |
| `/api/build` | `POST` | Unsigned EVM calldata or unsigned Solana base64 versioned tx |
| `/api/bridge/quote` | `GET/POST` | Cross-chain bridge quote (`originChain`, `destinationChain`, `originCurrency`, `destinationCurrency`, `amount`, `provider=auto`) |
| `/api/bridge/compare` | `GET` | Parallel comparison across Relay, deBridge, Across, LI.FI, and Mayan |
| `/api/mev-quote` | `GET/POST` | MEV-protected CoW Swap intent quote |
| `/api/fees` | `GET` | Machine-readable fee disclosure |

---

## Transparent Protocol Fee Disclosure

**Quotes, transaction builds, and chain lookups are 100% free.**

A transparent, protocol-native integrator fee (**20–40 bps net**) is embedded on-chain **only when a user signs and executes a trade**:

| Rail | Fee | Net Integrator Share | Mechanism |
|---|---|---|---|
| KyberSwap (EVM) | `20 bps` (`0.20%`) | `20 bps` | Native on-chain `feeAmount` (`currency_in`) |
| ParaSwap / Velora v6.2 (EVM) | `25 bps` (`0.25%`) | `25 bps` | Direct atomic wallet transfer (`isDirectFeeTransfer=true`) |
| 0x Swap API v2 (EVM) | `25 bps` (`0.25%`) | `25 bps` | Native AllowanceHolder `integratorFee` |
| Relay.link / Across / deBridge / LI.FI / Mayan | `25 bps` (`0.25%`) | `25 bps` | Protocol-native `appFee` / `AffiliateFee` / `integratorFee` |
| CoW Swap (MEV Intents) | `25 bps` (`0.25%`) | `25 bps` | Native `partnerFee` |
| Jupiter Ultra V2 (Solana) | `50 bps` (`0.50%`) | `40 bps` | On-chain Jupiter Referral PDA (`80/20` split with Jupiter) |

AgentRoute never holds private keys, never custodies funds, and never broadcasts transactions without explicit user wallet signatures.

---

## Moni Non-Custodial DeFi & Prediction Ecosystem

- [`@moni73/sharp-poly-cli@1.4.2`](https://www.npmjs.com/package/@moni73/sharp-poly-cli) — Polymarket whale clusters, UMA OracleWatch, Perps & non-custodial CLOB V2 CLI ([Live Perps](https://sharp.monis.dpdns.org/perps))
- [`@moni73/defi-agent-tools@1.3.1`](https://www.npmjs.com/package/@moni73/defi-agent-tools) — 15-tool zero-dep ESM/TS AI-agent DeFi & prediction toolpack
- [`@moni73/solana-rug-swap-mcp@1.0.2`](https://www.npmjs.com/package/@moni73/solana-rug-swap-mcp) — Solana SPL Rug-Shield token safety audit & Jupiter Ultra V2 MCP server ([Live Swap Terminal](https://swap.monis.dpdns.org/))
- [AgentRoute Base → Polygon Bridge](https://route.monis.dpdns.org/bridge/base-to-polygon) — Dedicated Polymarket Polygon USDC.e bridge rail
- **Hugging Face Open Datasets (2):** [`Moni73/polymarket-whale-uma-perps-snapshot`](https://huggingface.co/datasets/Moni73/polymarket-whale-uma-perps-snapshot) · [`Moni73/solana-rug-safety-and-defi-funding-snapshot`](https://huggingface.co/datasets/Moni73/solana-rug-safety-and-defi-funding-snapshot)

## License

MIT — see [LICENSE](./LICENSE).
