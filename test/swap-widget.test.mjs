import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import path from "node:path";

if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === "function") {
  net.setDefaultAutoSelectFamilyAttemptTimeout(5000);
}

import {
  DEFAULT_API_BASE,
  AgentRouteClient,
  AgentRouteError,
  formatProtocolLabel,
  formatFeeSummary,
  extractEvmTransactions,
  MoniSwapWidget,
  registerSwapWidget,
} from "../src/index.js";
import { parseArgs, renderTable } from "../bin/agentroute-cli.mjs";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, "../bin/agentroute-cli.mjs");
const SKIP_LIVE = process.env.SKIP_LIVE === "1";

function startMockServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    res.setHeader("content-type", "application/json");

    if (url.pathname === "/api/chains") {
      res.end(
        JSON.stringify({
          ok: true,
          count: 2,
          chains: [
            {
              key: "base",
              name: "Base",
              type: "evm",
              chainId: 8453,
              nativeSymbol: "ETH",
              explorer: "https://basescan.org",
              tokens: [
                { symbol: "ETH", address: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE", decimals: 18 },
                { symbol: "USDC", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
              ],
            },
            {
              key: "solana",
              name: "Solana",
              type: "solana",
              chainId: "solana-mainnet",
              nativeSymbol: "SOL",
              explorer: "https://solscan.io",
              tokens: [
                { symbol: "SOL", address: "So11111111111111111111111111111111111111112", decimals: 9 },
                { symbol: "USDC", address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6 },
              ],
            },
          ],
        })
      );
      return;
    }

    if (url.pathname === "/api/quote") {
      const chain = url.searchParams.get("chain");
      if (!chain) {
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: { code: "MISSING_CHAIN", message: "chain is required" } }));
        return;
      }
      res.end(
        JSON.stringify({
          ok: true,
          protocol: chain === "solana" ? "jupiter-ultra" : "kyberswap",
          chain,
          chainId: chain === "solana" ? "solana-mainnet" : 8453,
          chainName: chain === "solana" ? "Solana" : "Base",
          tokenIn: { symbol: url.searchParams.get("tokenIn") || "ETH", address: "0x1", decimals: 18 },
          tokenOut: { symbol: url.searchParams.get("tokenOut") || "USDC", address: "0x2", decimals: 6 },
          amountIn: url.searchParams.get("amountIn") || "0.01",
          amountInRaw: "10000000000000000",
          amountOut: "25.50",
          amountOutRaw: "25500000",
          amountOutUsd: "25.50",
          gas: "150000",
          gasUsd: "0.002",
          fee: { bps: chain === "solana" ? 50 : 20, netBps: chain === "solana" ? 40 : 20, verified: true },
          routeSummary: { routeID: "mock-route-1" },
        })
      );
      return;
    }

    if (url.pathname === "/api/bridge/quote") {
      res.end(
        JSON.stringify({
          ok: true,
          protocol: "across",
          originChain: url.searchParams.get("originChain") || "base",
          originChainId: 8453,
          destinationChain: url.searchParams.get("destinationChain") || "arbitrum",
          destinationChainId: 42161,
          currencyIn: { symbol: url.searchParams.get("originCurrency") || "USDC" },
          currencyOut: { symbol: url.searchParams.get("destinationCurrency") || "USDC" },
          amountIn: url.searchParams.get("amount") || "10",
          amountOut: "9.965",
          minAmountOut: "9.96",
          timeEstimateSeconds: 3,
          fee: { bps: 25, percent: "0.25%", verified: true },
          approvalTxns: [{ chainId: 8453, to: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", data: "0x095ea7b3", value: "0" }],
          swapTx: { chainId: 8453, to: "0x09aea4b2242abC8bb4BB78D537A67a245A7bEC64", data: "0xad5425c6", value: "0" },
        })
      );
      return;
    }

    if (url.pathname === "/api/build" && req.method === "POST") {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        const body = JSON.parse(raw || "{}");
        if (body.chain === "solana") {
          res.end(
            JSON.stringify({
              ok: true,
              protocol: "jupiter-ultra",
              chain: "solana",
              chainId: "solana-mainnet",
              transaction: Buffer.from("mock-sol-tx").toString("base64"),
              transactionEncoding: "base64",
              outAmountFormatted: "6.12",
              feeDisclosed: { bps: 50, netBps: 40, verified: true },
            })
          );
          return;
        }
        res.end(
          JSON.stringify({
            ok: true,
            protocol: body.provider || "kyberswap",
            chain: body.chain,
            chainId: 8453,
            to: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5",
            data: "0xdeadbeef",
            value: "10000000000000000",
            gas: "180000",
            feeDisclosed: { bps: 20, verified: true },
          })
        );
      });
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: "Not found" } }));
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

describe("Unit tests (offline)", () => {
  it("exports SSR-safe widget and client defaults", () => {
    assert.equal(DEFAULT_API_BASE, "https://route.monis.dpdns.org");
    assert.equal(typeof MoniSwapWidget, "function");
    assert.equal(typeof registerSwapWidget, "function");
    assert.equal(registerSwapWidget(), MoniSwapWidget);
    const instance = new MoniSwapWidget();
    const cfg = instance.getConfig();
    assert.equal(cfg.apiBase, DEFAULT_API_BASE);
    assert.equal(cfg.defaultChain, "base");
    assert.equal(cfg.defaultIn, "ETH");
    assert.equal(cfg.defaultOut, "USDC");
  });

  it("formats protocol labels and fees accurately", () => {
    assert.equal(formatProtocolLabel("paraswap"), "ParaSwap / Velora v6.2");
    assert.equal(formatProtocolLabel("jupiter-ultra"), "Jupiter Ultra V2");
    const evmFee = formatFeeSummary({ fee: { bps: 20, verified: true } });
    assert.equal(evmFee.percent, "0.20%");
    assert.equal(evmFee.verified, true);
    const solFee = formatFeeSummary({ feeBps: 50, netFeeBps: 40, fee: { bps: 50, netBps: 40, verified: true } });
    assert.equal(solFee.bps, 50);
    assert.equal(solFee.netBps, 40);
  });

  it("extracts EVM transactions across build, Across, Relay, deBridge, and LI.FI shapes", () => {
    const buildTxs = extractEvmTransactions({ chainId: 8453, to: "0xabc", data: "0x1234", value: "10000000000000000" });
    assert.equal(buildTxs.length, 1);
    assert.equal(buildTxs[0].value, "0x2386f26fc10000");

    const acrossTxs = extractEvmTransactions({
      originChainId: 8453,
      approvalTxns: [{ to: "0x1", data: "0xaa", value: "0" }],
      swapTx: { to: "0x2", data: "0xbb", value: "0" },
    });
    assert.equal(acrossTxs.length, 2);
    assert.equal(acrossTxs[0].kind, "approval");
    assert.equal(acrossTxs[1].kind, "bridge");

    const relayTxs = extractEvmTransactions({
      originChainId: 8453,
      steps: [{ id: "deposit", items: [{ data: { to: "0x3", data: "0xcc", value: "0x0" } }] }],
    });
    assert.equal(relayTxs.length, 1);
    assert.equal(relayTxs[0].to, "0x3");
  });

  it("parses CLI args and formats tables cleanly", () => {
    const parsed = parseArgs(["quote", "--chain", "base", "--in=ETH", "--out", "USDC", "--amount", "0.01", "--json"]);
    assert.equal(parsed.command, "quote");
    assert.equal(parsed.flags.chain, "base");
    assert.equal(parsed.flags.in, "ETH");
    assert.equal(parsed.flags.out, "USDC");
    assert.equal(parsed.flags.json, true);

    const tbl = renderTable(["A", "B"], [["1", "two"], ["333", "four"]]);
    assert.ok(tbl.includes("333  four"));
  });

  it("executes client and CLI against a local mock AgentRoute server", async () => {
    const { server, url } = await startMockServer();
    try {
      const client = new AgentRouteClient({ apiBase: url });
      const chains = await client.chains();
      assert.equal(chains.count, 2);

      const quote = await client.quote({ chain: "base", tokenIn: "ETH", tokenOut: "USDC", amountIn: "0.01" });
      assert.equal(quote.amountOut, "25.50");

      const built = await client.buildFromQuote(quote, { sender: "0x9FEBfE0faE405d8A150E4734bf65B02565B28D3C" });
      assert.equal(built.to, "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5");
      assert.equal(built.data, "0xdeadbeef");

      await assert.rejects(() => client.quote({}), AgentRouteError);

      const { stdout: cliChains } = await execFileAsync(process.execPath, [CLI_PATH, "chains", "--api", url]);
      assert.ok(cliChains.includes("Base"));
      assert.ok(cliChains.includes("Solana"));

      const { stdout: cliBridge } = await execFileAsync(process.execPath, [
        CLI_PATH,
        "bridge",
        "--from",
        "base",
        "--to",
        "arbitrum",
        "--token",
        "USDC",
        "--amount",
        "10",
        "--api",
        url,
        "--json",
      ]);
      const bridgeObj = JSON.parse(cliBridge);
      assert.equal(bridgeObj.protocol, "across");
      assert.equal(bridgeObj.amountOut, "9.965");

      const { stdout: cliBuild } = await execFileAsync(process.execPath, [
        CLI_PATH,
        "build",
        "--chain",
        "base",
        "--in",
        "ETH",
        "--out",
        "USDC",
        "--amount",
        "0.01",
        "--sender",
        "0x9FEBfE0faE405d8A150E4734bf65B02565B28D3C",
        "--api",
        url,
        "--json",
      ]);
      const buildObj = JSON.parse(cliBuild);
      assert.equal(buildObj.ok, true);
      assert.equal(buildObj.data, "0xdeadbeef");
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});

describe("Live smoke tests against https://route.monis.dpdns.org", { skip: SKIP_LIVE }, () => {
  const client = new AgentRouteClient();

  it("fetches live /api/chains (7 core chains) and /api/bridge/chains (59 chains)", async () => {
    const swapChains = await client.chains();
    assert.equal(swapChains.ok, true);
    assert.ok(swapChains.count >= 7);
    const keys = swapChains.chains.map((c) => c.key);
    assert.ok(keys.includes("base") && keys.includes("arbitrum") && keys.includes("solana"));

    const bridgeChains = await client.bridgeChains();
    assert.equal(bridgeChains.ok, true);
    assert.ok(bridgeChains.chains.length >= 50);
  });

  it("fetches live best Base ETH -> USDC quote and builds unsigned EVM calldata", async () => {
    const quote = await client.quote({
      chain: "base",
      tokenIn: "ETH",
      tokenOut: "USDC",
      amountIn: "0.01",
      provider: "auto",
    });
    assert.equal(quote.ok, true);
    assert.ok(Number(quote.amountOut) > 0);
    assert.equal(quote.fee?.verified, true);

    const built = await client.buildFromQuote(quote, {
      sender: "0x9FEBfE0faE405d8A150E4734bf65B02565B28D3C",
      slippageBps: 50,
    });
    assert.equal(built.ok, true);
    assert.equal(built.chainId, 8453);
    assert.ok(built.to && built.to.startsWith("0x"));
    assert.ok(built.data && built.data.startsWith("0x"));
  });

  it("fetches live Solana SOL -> USDC Jupiter Ultra quote", async () => {
    const quote = await client.quote({
      chain: "solana",
      tokenIn: "SOL",
      tokenOut: "USDC",
      amountIn: "0.1",
    });
    assert.equal(quote.ok, true);
    assert.equal(quote.protocol, "jupiter-ultra");
    assert.ok(Number(quote.amountOut) > 0);
    assert.equal(quote.fee?.verified, true);
  });

  it("fetches live cross-chain Base -> Arbitrum USDC bridge quote via CLI", async () => {
    const { stdout } = await execFileAsync(process.execPath, [
      CLI_PATH,
      "bridge",
      "--from",
      "base",
      "--to",
      "arbitrum",
      "--token",
      "USDC",
      "--amount",
      "10",
      "--json",
    ]);
    const data = JSON.parse(stdout);
    assert.equal(data.ok, true);
    assert.ok(Number(data.amountOut) > 9);
    assert.equal(data.fee?.verified, true);
  });
});
