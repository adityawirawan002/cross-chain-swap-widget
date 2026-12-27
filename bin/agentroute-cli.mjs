#!/usr/bin/env node
import { realpathSync } from "node:fs";
import net from "node:net";
import { fileURLToPath } from "node:url";

if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === "function") {
  net.setDefaultAutoSelectFamilyAttemptTimeout(5000);
}
import {
  DEFAULT_API_BASE,
  SWAP_WIDGET_PRESETS,
  resolveSwapWidgetPreset,
  AgentRouteClient,
  formatProtocolLabel,
  formatFeeSummary,
  extractEvmTransactions,
} from "../src/client.js";

const VERSION = "1.1.0";

function printHelp() {
  console.log(`agentroute-cli v${VERSION} — 10-rail, 59-chain non-custodial swap & bridge CLI
Powered by AgentRoute (${DEFAULT_API_BASE}) · Zero API keys · Zero KYC

USAGE
  npx @moni73/swap-widget <command> [options]
  agentroute-cli <command> [options]

COMMANDS
  chains [--bridge] [--json]
      List the 7 core DEX swap chains (or all 59 bridge chains with --bridge).

  presets [--json]
      List built-in Polymarket Polygon USDC.e bridge & popular corridor presets.

  quote --chain <chain> --in <token> --out <token> --amount <num> [options]
      Get the live best swap quote across KyberSwap, ParaSwap v6.2, 0x v2, or Jupiter Ultra.
      Options: --preset <id>  --provider <auto|kyberswap|paraswap|0x>  --slippage <bps>  --taker <addr>  --compare  --json

  bridge --from <chain> --to <chain> --token <token> --amount <num> [options]
      Get the live best cross-chain bridge quote across Relay, Across, deBridge, LI.FI, and Mayan.
      Options: --preset <id>  --to-token <token>  --provider <auto|relay|across|debridge|lifi|mayan>
               --user <addr>  --recipient <addr>  --slippage <bps>  --compare  --json

  build --chain <chain> --in <token> --out <token> --amount <num> --sender <addr> [options]
      Quote and build unsigned swap calldata (EVM) or unsigned base64 versioned tx (Solana).
      Options: --recipient <addr>  --provider <auto|kyberswap|paraswap|0x>  --slippage <bps>  --json

  mev --chain <ethereum|base|arbitrum|gnosis> --in <ERC20> --out <token> --amount <num> [options]
      Get a MEV-protected CoW Swap batch auction intent quote (25 bps partnerFee).
      Options: --from <addr>  --receiver <addr>  --slippage <bps>  --json

  fees [--json]
      Display the transparent on-chain protocol integrator fee schedule (20–40 bps net).

  health [--json]
      Check live AgentRoute router status and active liquidity rails.

GLOBAL OPTIONS
  --api <url>    Override API base URL (default: $AGENTROUTE_API_BASE or ${DEFAULT_API_BASE})
  --json         Print raw JSON response
  -h, --help     Show this help message
  -v, --version  Show CLI version

EXAMPLES
  npx @moni73/swap-widget chains
  npx @moni73/swap-widget presets
  npx @moni73/swap-widget quote --chain base --in ETH --out USDC --amount 0.01
  npx @moni73/swap-widget bridge --preset polymarket-base --amount 25
  npx @moni73/swap-widget bridge --from base --to arbitrum --token USDC --amount 10
  npx @moni73/swap-widget build --chain base --in ETH --out USDC --amount 0.01 --sender 0xYourWallet --json
`);
}

export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--") {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith("--")) {
      const eq = token.indexOf("=");
      if (eq !== -1) {
        flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("-")) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else if (token.startsWith("-") && token.length === 2) {
      const short = token.slice(1);
      if (short === "h") flags.help = true;
      else if (short === "v") flags.version = true;
      else if (short === "j") flags.json = true;
      else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("-")) {
          flags[short] = next;
          i++;
        } else {
          flags[short] = true;
        }
      }
    } else {
      positional.push(token);
    }
  }
  return { command: positional[0] || "", positional: positional.slice(1), flags };
}

export function renderTable(headers, rows) {
  const widths = headers.map((h, idx) =>
    Math.max(String(h).length, ...rows.map((r) => String(r[idx] ?? "").length))
  );
  const fmtRow = (cols) => cols.map((c, i) => String(c ?? "").padEnd(widths[i])).join("  ");
  const sep = widths.map((w) => "-".repeat(w)).join("  ");
  return [fmtRow(headers), sep, ...rows.map(fmtRow)].join("\n");
}

function requireFlag(flags, keys, label) {
  for (const k of keys) {
    if (flags[k] !== undefined && flags[k] !== true && String(flags[k]).trim() !== "") {
      return String(flags[k]).trim();
    }
  }
  throw new Error(`Missing required option: ${label}`);
}

export async function runCli(argv = process.argv.slice(2)) {
  const { command, flags } = parseArgs(argv);

  if (flags.version || command === "version") {
    console.log(VERSION);
    return 0;
  }
  if (!command || flags.help || command === "help") {
    printHelp();
    return 0;
  }

  const apiBase =
    (typeof flags.api === "string" && flags.api) ||
    process.env.AGENTROUTE_API_BASE ||
    DEFAULT_API_BASE;
  const client = new AgentRouteClient({ apiBase });
  const asJson = Boolean(flags.json);

  if (command === "presets") {
    const list = Object.values(SWAP_WIDGET_PRESETS);
    if (asJson) {
      console.log(JSON.stringify({ ok: true, count: list.length, presets: SWAP_WIDGET_PRESETS }, null, 2));
      return 0;
    }
    const rows = list.map((p) => [
      p.id,
      p.mode,
      p.mode === "bridge" ? `${p.chain} -> ${p.toChain}` : p.chain,
      `${p.tokenIn} -> ${p.tokenOut}`,
      p.amount,
      p.label,
    ]);
    console.log(renderTable(["PRESET", "MODE", "CORRIDOR", "PAIR", "AMOUNT", "LABEL"], rows));
    return 0;
  }

  if (command === "health") {
    const data = await client.health();
    if (asJson) {
      console.log(JSON.stringify(data, null, 2));
      return 0;
    }
    console.log(`AgentRoute v${data.version} — ${String(data.status || "live").toUpperCase()}`);
    console.log(`Rails: ${data.railCount} · Core Swap Chains: ${data.chainCount} · Bridge Chains: ${data.bridgeChainCount}`);
    const rows = Object.entries(data.upstreams || {}).map(([key, info]) => [
      key,
      info.provider || "-",
      Array.isArray(info.chains) ? info.chains.join(", ") : String(info.chains ?? info.direction ?? "-"),
    ]);
    console.log("\n" + renderTable(["RAIL", "PROVIDER", "COVERAGE"], rows));
    return 0;
  }

  if (command === "fees") {
    const data = await client.fees();
    if (asJson) {
      console.log(JSON.stringify(data, null, 2));
      return 0;
    }
    const rails = ["evm", "paraswap", "zerox", "solana", "bridge", "debridge", "across", "mayan", "lifi", "mev"];
    const rows = rails
      .filter((k) => data[k])
      .map((k) => {
        const f = data[k];
        const bps = f.netBps && f.netBps !== f.bps ? `${f.bps} bps (${f.netBps} net)` : `${f.bps} bps`;
        return [k, f.percent || `${(f.bps / 100).toFixed(2)}%`, bps, f.chargedBy || "-"];
      });
    console.log(renderTable(["RAIL", "FEE", "BPS", "MECHANISM"], rows));
    console.log("\nQuotes, builds, and chain registry calls are free. Non-custodial: fees apply on-chain only when signed.");
    return 0;
  }

  if (command === "chains") {
    if (flags.bridge) {
      const data = await client.bridgeChains();
      if (asJson) {
        console.log(JSON.stringify(data, null, 2));
        return 0;
      }
      const rows = (data.chains || []).map((c) => [
        c.name,
        c.displayName,
        c.id,
        c.vmType,
        c.nativeSymbol,
      ]);
      console.log(renderTable(["KEY", "NAME", "CHAIN ID", "VM", "NATIVE"], rows));
      console.log(`\nTotal bridge chains: ${rows.length} (fee: ${data.feeBps || 25} bps on-chain)`);
      return 0;
    }
    const data = await client.chains();
    if (asJson) {
      console.log(JSON.stringify(data, null, 2));
      return 0;
    }
    const rows = (data.chains || []).map((c) => [
      c.key,
      c.name,
      c.chainId,
      c.type,
      (c.tokens || []).map((t) => t.symbol).join(", "),
    ]);
    console.log(renderTable(["CHAIN", "NAME", "CHAIN ID", "TYPE", "DEFAULT TOKENS"], rows));
    console.log(`\nRun with --bridge to list all 59 cross-chain bridge chains.`);
    return 0;
  }

  if (command === "quote") {
    const preset = typeof flags.preset === "string" ? resolveSwapWidgetPreset(flags.preset) : null;
    if (typeof flags.preset === "string" && !preset) {
      throw new Error(`Unknown preset: "${flags.preset}". Run "presets" to list available presets.`);
    }
    const chain =
      (typeof flags.chain === "string" && flags.chain) ||
      (typeof flags.c === "string" && flags.c) ||
      preset?.chain ||
      requireFlag(flags, ["chain", "c"], "--chain");
    const tokenIn =
      (typeof flags.in === "string" && flags.in) ||
      (typeof flags["token-in"] === "string" && flags["token-in"]) ||
      (typeof flags.tokenIn === "string" && flags.tokenIn) ||
      preset?.tokenIn ||
      requireFlag(flags, ["in", "token-in", "tokenIn"], "--in");
    const tokenOut =
      (typeof flags.out === "string" && flags.out) ||
      (typeof flags["token-out"] === "string" && flags["token-out"]) ||
      (typeof flags.tokenOut === "string" && flags.tokenOut) ||
      preset?.tokenOut ||
      requireFlag(flags, ["out", "token-out", "tokenOut"], "--out");
    const amountIn =
      (typeof flags.amount === "string" && flags.amount) ||
      (typeof flags["amount-in"] === "string" && flags["amount-in"]) ||
      (typeof flags.amountIn === "string" && flags.amountIn) ||
      preset?.amount ||
      requireFlag(flags, ["amount", "amount-in", "amountIn"], "--amount");
    const provider = typeof flags.provider === "string" ? flags.provider : preset?.provider || "auto";
    const slippageBps = flags.slippage ? Number(flags.slippage) : preset?.slippageBps;
    const taker = typeof flags.taker === "string" ? flags.taker : undefined;

    const data = flags.compare
      ? await client.compareSwaps({ chain, tokenIn, tokenOut, amountIn })
      : await client.quote({ chain, tokenIn, tokenOut, amountIn, provider, slippageBps, taker });

    if (asJson) {
      console.log(JSON.stringify(data, null, 2));
      return 0;
    }

    if (flags.compare && Array.isArray(data.quotes || data.results)) {
      const list = data.quotes || data.results;
      const rows = list.map((q) => [
        formatProtocolLabel(q.protocol || q.provider),
        q.ok === false ? `ERR: ${q.error?.code || "failed"}` : q.amountOut || "-",
        q.fee?.bps ? `${q.fee.bps} bps` : "-",
        q.gasUsd ? `$${Number(q.gasUsd).toFixed(4)}` : "-",
      ]);
      console.log(renderTable(["PROTOCOL", `OUT (${tokenOut})`, "FEE", "GAS USD"], rows));
      return 0;
    }

    const fee = formatFeeSummary(data);
    const rows = [
      ["Chain", `${data.chainName || data.chain} (${data.chainId})`],
      ["Best Rail", formatProtocolLabel(data.protocol)],
      ["Input", `${data.amountIn} ${data.tokenIn?.symbol || tokenIn}${data.amountInUsd ? ` ($${Number(data.amountInUsd).toFixed(2)})` : ""}`],
      ["Output", `${data.amountOut} ${data.tokenOut?.symbol || tokenOut}${data.amountOutUsd ? ` ($${Number(data.amountOutUsd).toFixed(2)})` : ""}`],
      ["Price Impact", data.priceImpactPct !== undefined && data.priceImpactPct !== null ? `${Number(data.priceImpactPct).toFixed(4)}%` : "-"],
      ["Est. Gas", data.gasUsd ? `$${Number(data.gasUsd).toFixed(4)} (${data.gas || "-"} gas)` : data.gas || "-"],
      ["Fee", `${fee.percent} (${fee.bps ?? "-"} bps${fee.netBps && fee.netBps !== fee.bps ? `, ${fee.netBps} net` : ""})${fee.verified ? " [verified]" : ""}`],
    ];
    console.log(renderTable(["FIELD", "VALUE"], rows));
    return 0;
  }

  if (command === "bridge") {
    const preset = typeof flags.preset === "string" ? resolveSwapWidgetPreset(flags.preset) : null;
    if (typeof flags.preset === "string" && !preset) {
      throw new Error(`Unknown preset: "${flags.preset}". Run "presets" to list available presets.`);
    }
    const originChain =
      (typeof flags.from === "string" && flags.from) ||
      (typeof flags.origin === "string" && flags.origin) ||
      (typeof flags["origin-chain"] === "string" && flags["origin-chain"]) ||
      (typeof flags.originChain === "string" && flags.originChain) ||
      preset?.chain ||
      requireFlag(flags, ["from", "origin", "origin-chain", "originChain"], "--from");
    const destinationChain =
      (typeof flags.to === "string" && flags.to) ||
      (typeof flags.dest === "string" && flags.dest) ||
      (typeof flags.destination === "string" && flags.destination) ||
      (typeof flags["destination-chain"] === "string" && flags["destination-chain"]) ||
      (typeof flags.destinationChain === "string" && flags.destinationChain) ||
      preset?.toChain ||
      requireFlag(flags, ["to", "dest", "destination", "destination-chain", "destinationChain"], "--to");
    const originCurrency =
      (typeof flags.token === "string" && flags.token) ||
      (typeof flags.in === "string" && flags.in) ||
      (typeof flags["origin-currency"] === "string" && flags["origin-currency"]) ||
      (typeof flags.originCurrency === "string" && flags.originCurrency) ||
      preset?.tokenIn ||
      requireFlag(flags, ["token", "in", "origin-currency", "originCurrency"], "--token");
    const destinationCurrency =
      (typeof flags["to-token"] === "string" && flags["to-token"]) ||
      (typeof flags.out === "string" && flags.out) ||
      (typeof flags.destinationCurrency === "string" && flags.destinationCurrency) ||
      preset?.tokenOut ||
      originCurrency;
    const amount =
      (typeof flags.amount === "string" && flags.amount) ||
      preset?.amount ||
      requireFlag(flags, ["amount"], "--amount");
    const provider = typeof flags.provider === "string" ? flags.provider : preset?.provider || "auto";
    const user = typeof flags.user === "string" ? flags.user : undefined;
    const recipient = typeof flags.recipient === "string" ? flags.recipient : undefined;
    const slippageBps = flags.slippage ? Number(flags.slippage) : preset?.slippageBps;

    const data = flags.compare
      ? await client.compareBridges({
          originChain,
          destinationChain,
          originCurrency,
          destinationCurrency,
          amount,
          user,
          recipient,
        })
      : await client.bridgeQuote({
          originChain,
          destinationChain,
          originCurrency,
          destinationCurrency,
          amount,
          user,
          recipient,
          slippageBps,
          provider,
        });

    if (asJson) {
      console.log(JSON.stringify(data, null, 2));
      return 0;
    }

    if (flags.compare && Array.isArray(data.quotes || data.results)) {
      const list = data.quotes || data.results;
      const rows = list.map((q) => [
        formatProtocolLabel(q.protocol || q.provider),
        q.ok === false ? `ERR: ${q.error?.code || "failed"}` : q.amountOut || "-",
        q.timeEstimateSeconds !== undefined && q.timeEstimateSeconds !== null ? `${q.timeEstimateSeconds}s` : "-",
        q.fee?.bps ? `${q.fee.bps} bps` : "-",
      ]);
      console.log(renderTable(["PROTOCOL", `OUT (${destinationCurrency})`, "ETA", "FEE"], rows));
      return 0;
    }

    const fee = formatFeeSummary(data);
    const txs = extractEvmTransactions(data);
    const rows = [
      ["Route", `${data.originChain} (${data.originChainId}) -> ${data.destinationChain} (${data.destinationChainId})`],
      ["Best Rail", formatProtocolLabel(data.protocol)],
      ["Send", `${data.amountIn} ${data.currencyIn?.symbol || originCurrency}`],
      ["Receive", `${data.amountOut} ${data.currencyOut?.symbol || destinationCurrency}`],
      ["Min Out", data.minAmountOut ? `${data.minAmountOut} ${data.currencyOut?.symbol || destinationCurrency}` : "-"],
      ["Est. Time", data.timeEstimateSeconds !== undefined && data.timeEstimateSeconds !== null ? `${data.timeEstimateSeconds}s` : "-"],
      ["Fee", `${fee.percent} (${fee.bps ?? 25} bps)${fee.verified ? " [verified]" : ""}`],
      ["Unsigned Steps", String(txs.length)],
    ];
    console.log(renderTable(["FIELD", "VALUE"], rows));
    return 0;
  }

  if (command === "mev") {
    const chain = requireFlag(flags, ["chain"], "--chain");
    const sellToken = requireFlag(flags, ["in", "sell-token", "sellToken"], "--in");
    const buyToken = requireFlag(flags, ["out", "buy-token", "buyToken"], "--out");
    const amountIn = requireFlag(flags, ["amount", "amount-in", "amountIn"], "--amount");
    const from = typeof flags.from === "string" ? flags.from : undefined;
    const receiver = typeof flags.receiver === "string" ? flags.receiver : undefined;
    const slippageBps = flags.slippage ? Number(flags.slippage) : undefined;

    const data = await client.mevQuote({ chain, sellToken, buyToken, amountIn, from, receiver, slippageBps });
    if (asJson) {
      console.log(JSON.stringify(data, null, 2));
      return 0;
    }
    const fee = formatFeeSummary(data);
    const rows = [
      ["Protocol", formatProtocolLabel(data.protocol || "cowswap")],
      ["Chain", `${data.chain} (${data.chainId || "-"})`],
      ["Sell", `${data.amountIn || amountIn} ${sellToken}`],
      ["Buy", `${data.amountOut || data.buyAmount || "-"} ${buyToken}`],
      ["Fee", `${fee.percent} (${fee.bps ?? 25} bps)${fee.verified ? " [verified]" : ""}`],
    ];
    console.log(renderTable(["FIELD", "VALUE"], rows));
    return 0;
  }

  if (command === "build") {
    const chain = requireFlag(flags, ["chain", "c"], "--chain");
    const tokenIn = requireFlag(flags, ["in", "token-in", "tokenIn"], "--in");
    const tokenOut = requireFlag(flags, ["out", "token-out", "tokenOut"], "--out");
    const amountIn = requireFlag(flags, ["amount", "amount-in", "amountIn"], "--amount");
    const sender = requireFlag(flags, ["sender", "taker", "from"], "--sender");
    const recipient = typeof flags.recipient === "string" ? flags.recipient : sender;
    const provider = typeof flags.provider === "string" ? flags.provider : "auto";
    const slippageBps = flags.slippage ? Number(flags.slippage) : 50;

    let built;
    if (chain.toLowerCase() === "solana") {
      built = await client.build({
        chain: "solana",
        tokenIn,
        tokenOut,
        amountIn,
        taker: sender,
        slippageBps,
      });
    } else {
      const q = await client.quote({ chain, tokenIn, tokenOut, amountIn, provider, slippageBps });
      built = await client.buildFromQuote(q, { sender, recipient, slippageBps });
    }

    if (asJson) {
      console.log(JSON.stringify(built, null, 2));
      return 0;
    }

    const fee = formatFeeSummary(built);
    if (built.transaction) {
      const rows = [
        ["Chain", `${built.chain} (${built.chainId})`],
        ["Protocol", formatProtocolLabel(built.protocol)],
        ["Out Formatted", built.outAmountFormatted || built.outAmount || "-"],
        ["Encoding", built.transactionEncoding || "base64"],
        ["Tx Bytes (b64 len)", String(built.transaction.length)],
        ["Fee", `${fee.percent} (${fee.bps ?? 50} bps / ${fee.netBps ?? 40} net)`],
        ["Terminal", built.swapTerminalUrl || "-"],
      ];
      console.log(renderTable(["FIELD", "VALUE"], rows));
      console.log("\nUnsigned transaction ready. Re-run with --json to pipe the full base64 transaction.");
      return 0;
    }

    const rows = [
      ["Chain", `${built.chain} (chainId ${built.chainId})`],
      ["Protocol", formatProtocolLabel(built.protocol)],
      ["To (Router)", built.to || "-"],
      ["Value (wei)", String(built.value ?? "0")],
      ["Gas", String(built.gas ?? "-")],
      ["Calldata", built.data ? `${built.data.slice(0, 26)}… (${built.data.length} chars)` : "-"],
      ["Fee", `${fee.percent} (${fee.bps ?? "-"} bps)${fee.verified ? " [verified]" : ""}`],
    ];
    console.log(renderTable(["FIELD", "VALUE"], rows));
    console.log("\nUnsigned calldata ready. Re-run with --json to pipe full { to, data, value, chainId }.");
    return 0;
  }

  throw new Error(`Unknown command: "${command}". Run --help for usage.`);
}

// Execute directly when invoked as a CLI entrypoint
function isDirectInvocation() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return process.argv[1].endsWith("agentroute-cli.mjs");
  }
}

if (isDirectInvocation()) {
  runCli().then(
    (code) => process.exit(code),
    (err) => {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  );
}
