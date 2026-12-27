export const DEFAULT_API_BASE = "https://route.monis.dpdns.org";

export const SWAP_WIDGET_PRESETS = Object.freeze({
  "polymarket-base": Object.freeze({
    id: "polymarket-base",
    label: "Polymarket: Base → Polygon USDC.e",
    shortLabel: "Base → Polymarket",
    category: "polymarket",
    description: "Bridge Base USDC directly into Polygon USDC.e for Polymarket CLOB V2 trading",
    mode: "bridge",
    chain: "base",
    toChain: "polygon",
    tokenIn: "USDC",
    tokenOut: "USDC.e",
    amount: "25",
    slippageBps: 50,
    provider: "auto",
  }),
  "polymarket-arb": Object.freeze({
    id: "polymarket-arb",
    label: "Polymarket: Arbitrum → Polygon USDC.e",
    shortLabel: "Arb → Polymarket",
    category: "polymarket",
    description: "Bridge Arbitrum USDC directly into Polygon USDC.e for Polymarket CLOB V2 trading",
    mode: "bridge",
    chain: "arbitrum",
    toChain: "polygon",
    tokenIn: "USDC",
    tokenOut: "USDC.e",
    amount: "25",
    slippageBps: 50,
    provider: "auto",
  }),
  "polymarket-sol": Object.freeze({
    id: "polymarket-sol",
    label: "Polymarket: Solana → Polygon USDC.e",
    shortLabel: "Solana → Polymarket",
    category: "polymarket",
    description: "Bridge Solana USDC directly into Polygon USDC.e for Polymarket CLOB V2 trading",
    mode: "bridge",
    chain: "solana",
    toChain: "polygon",
    tokenIn: "USDC",
    tokenOut: "USDC.e",
    amount: "25",
    slippageBps: 50,
    provider: "auto",
  }),
  "sol-rug-shield": Object.freeze({
    id: "sol-rug-shield",
    label: "Solana Rug-Shield: USDC → JUP",
    shortLabel: "Solana USDC → JUP",
    category: "solana",
    description: "Non-custodial Solana swap via Jupiter Ultra V2 (pair with @moni73/solana-rug-swap-mcp)",
    mode: "swap",
    chain: "solana",
    toChain: "polygon",
    tokenIn: "USDC",
    tokenOut: "JUP",
    amount: "10",
    slippageBps: 50,
    provider: "auto",
  }),
  "sol-usdc-sol": Object.freeze({
    id: "sol-usdc-sol",
    label: "Solana: USDC → SOL",
    shortLabel: "Solana USDC → SOL",
    category: "solana",
    description: "Non-custodial Solana USDC to SOL swap via Jupiter Ultra V2",
    mode: "swap",
    chain: "solana",
    toChain: "polygon",
    tokenIn: "USDC",
    tokenOut: "SOL",
    amount: "25",
    slippageBps: 50,
    provider: "auto",
  }),
  "base-eth-usdc": Object.freeze({
    id: "base-eth-usdc",
    label: "Base: ETH → USDC",
    shortLabel: "Base ETH → USDC",
    category: "popular",
    description: "Single-chain Base ETH to USDC swap comparing KyberSwap, ParaSwap v6.2 & 0x v2",
    mode: "swap",
    chain: "base",
    toChain: "arbitrum",
    tokenIn: "ETH",
    tokenOut: "USDC",
    amount: "0.01",
    slippageBps: 50,
    provider: "auto",
  }),
  "base-arb-usdc": Object.freeze({
    id: "base-arb-usdc",
    label: "Base → Arbitrum USDC",
    shortLabel: "Base → Arb USDC",
    category: "popular",
    description: "Cross-chain Base USDC to Arbitrum USDC bridge across Relay, Across, deBridge, LI.FI & Mayan",
    mode: "bridge",
    chain: "base",
    toChain: "arbitrum",
    tokenIn: "USDC",
    tokenOut: "USDC",
    amount: "25",
    slippageBps: 50,
    provider: "auto",
  }),
});

export function resolveSwapWidgetPreset(presetKey) {
  if (!presetKey || typeof presetKey !== "string") return null;
  const normalized = presetKey.trim().toLowerCase();
  return SWAP_WIDGET_PRESETS[normalized] || null;
}

export const PROTOCOL_LABELS = {
  kyberswap: "KyberSwap",
  paraswap: "ParaSwap / Velora v6.2",
  "0x": "0x Swap v2",
  zerox: "0x Swap v2",
  "jupiter-ultra": "Jupiter Ultra V2",
  relay: "Relay.link",
  debridge: "deBridge DLN",
  across: "Across Protocol",
  mayan: "Mayan Swift v2",
  lifi: "LI.FI",
  cowswap: "CoW Swap (MEV-Protected)",
};

export class AgentRouteError extends Error {
  constructor(message, { status = 0, code = "REQUEST_FAILED", details = null } = {}) {
    super(message);
    this.name = "AgentRouteError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function normalizeBaseUrl(baseUrl) {
  const raw = String(baseUrl || DEFAULT_API_BASE).trim();
  return raw.replace(/\/+$/, "");
}

function buildQueryString(params) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null || value === "") continue;
    qs.set(key, String(value));
  }
  const out = qs.toString();
  return out ? `?${out}` : "";
}

export function formatProtocolLabel(protocol) {
  if (!protocol) return "Auto";
  const key = String(protocol).toLowerCase();
  return PROTOCOL_LABELS[key] || protocol;
}

export function formatFeeSummary(payload) {
  if (!payload || typeof payload !== "object") {
    return {
      bps: null,
      netBps: null,
      percent: "0.20%–0.40%",
      verified: false,
      disclosure: "Transparent 20–40 bps net protocol integrator fee collected on-chain only when signed.",
    };
  }
  const fee = payload.fee || payload.feeDisclosed || {};
  const bps = Number.isFinite(Number(fee.bps))
    ? Number(fee.bps)
    : Number.isFinite(Number(payload.feeBps))
      ? Number(payload.feeBps)
      : null;
  const netBps = Number.isFinite(Number(fee.netBps))
    ? Number(fee.netBps)
    : Number.isFinite(Number(payload.netFeeBps))
      ? Number(payload.netFeeBps)
      : bps;
  const percent =
    fee.percent ||
    (bps !== null ? `${(bps / 100).toFixed(2)}%` : "0.20%–0.40%");
  const verified = Boolean(fee.verified);
  const receiver = fee.receiver || fee.referralAccount || payload.referralAccount || null;
  const disclosure =
    fee.disclosure ||
    (bps !== null
      ? `${percent} (${bps} bps${netBps !== null && netBps !== bps ? `, ${netBps} bps net` : ""}) protocol integrator fee on-chain. Quotes and builds are free.`
      : "Transparent 20–40 bps net protocol integrator fee on-chain. Quotes and builds are free.");
  return { bps, netBps, percent, verified, receiver, disclosure };
}

function normalizeHexValue(val) {
  if (val === undefined || val === null || val === "") return "0x0";
  const str = String(val).trim();
  if (/^0x[0-9a-fA-F]+$/.test(str)) return str;
  try {
    return `0x${BigInt(str).toString(16)}`;
  } catch {
    return "0x0";
  }
}

export function extractEvmTransactions(payload) {
  if (!payload || typeof payload !== "object") return [];
  const txs = [];

  // Standard /api/build EVM response (KyberSwap, ParaSwap, 0x v2)
  if (payload.to && payload.data) {
    txs.push({
      kind: "swap",
      chainId: payload.chainId ?? null,
      to: payload.to,
      data: payload.data,
      value: normalizeHexValue(payload.value),
      gas: payload.gas ? normalizeHexValue(payload.gas) : undefined,
    });
    return txs;
  }

  // Across / bridge approval + swapTx pattern
  if (Array.isArray(payload.approvalTxns)) {
    for (const approval of payload.approvalTxns) {
      if (approval && approval.to && approval.data) {
        txs.push({
          kind: "approval",
          chainId: approval.chainId ?? payload.originChainId ?? null,
          to: approval.to,
          data: approval.data,
          value: normalizeHexValue(approval.value),
        });
      }
    }
  }
  if (payload.swapTx && payload.swapTx.to && payload.swapTx.data) {
    txs.push({
      kind: "bridge",
      chainId: payload.swapTx.chainId ?? payload.originChainId ?? null,
      to: payload.swapTx.to,
      data: payload.swapTx.data,
      value: normalizeHexValue(payload.swapTx.value),
    });
  }

  // Relay steps array
  if (Array.isArray(payload.steps)) {
    for (const step of payload.steps) {
      const items = Array.isArray(step?.items) ? step.items : [];
      for (const item of items) {
        const d = item?.data;
        if (d && d.to && d.data) {
          txs.push({
            kind: step.id || step.kind || "step",
            chainId: d.chainId ?? payload.originChainId ?? null,
            to: d.to,
            data: d.data,
            value: normalizeHexValue(d.value),
          });
        }
      }
    }
  }

  // deBridge tx object
  if (payload.tx && payload.tx.to && payload.tx.data) {
    txs.push({
      kind: "bridge",
      chainId: payload.tx.chainId ?? payload.originChainId ?? null,
      to: payload.tx.to,
      data: payload.tx.data,
      value: normalizeHexValue(payload.tx.value),
    });
  }

  // LI.FI transactionRequest object
  if (payload.transactionRequest && payload.transactionRequest.to && payload.transactionRequest.data) {
    const tr = payload.transactionRequest;
    txs.push({
      kind: "bridge",
      chainId: tr.chainId ?? payload.originChainId ?? null,
      to: tr.to,
      data: tr.data,
      value: normalizeHexValue(tr.value),
    });
  }

  return txs;
}

export class AgentRouteClient {
  constructor({ apiBase = DEFAULT_API_BASE, fetchImpl = null, timeoutMs = 20000 } = {}) {
    this.apiBase = normalizeBaseUrl(apiBase);
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async _request(path, { method = "GET", query = null, body = null, signal = null } = {}) {
    const fetchFn = this.fetchImpl || globalThis.fetch;
    if (typeof fetchFn !== "function") {
      throw new AgentRouteError("Global fetch is unavailable. Use Node 18+ or pass fetchImpl.", {
        code: "FETCH_UNAVAILABLE",
      });
    }
    const url = `${this.apiBase}${path}${buildQueryString(query)}`;
    const headers = { Accept: "application/json" };
    let payload;
    if (body !== null && body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }

    const controller = !signal && typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : null;

    let res;
    try {
      res = await fetchFn(url, {
        method,
        headers,
        body: payload,
        signal: signal || controller?.signal,
      });
    } catch (err) {
      const msg = err?.name === "AbortError" ? `Request timed out after ${this.timeoutMs}ms` : err?.message || "Network request failed";
      throw new AgentRouteError(msg, { code: "NETWORK_ERROR", details: err });
    } finally {
      if (timer) clearTimeout(timer);
    }

    const text = await res.text();
    let json;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new AgentRouteError(`Non-JSON response from ${path} (HTTP ${res.status})`, {
        status: res.status,
        code: "INVALID_JSON",
        details: text.slice(0, 300),
      });
    }

    if (!res.ok || json.ok === false) {
      const errObj = json.error || {};
      throw new AgentRouteError(
        errObj.message || json.message || `AgentRoute HTTP ${res.status}`,
        {
          status: res.status,
          code: errObj.code || `HTTP_${res.status}`,
          details: json,
        }
      );
    }
    return json;
  }

  health() {
    return this._request("/api/health");
  }

  fees() {
    return this._request("/api/fees");
  }

  chains() {
    return this._request("/api/chains");
  }

  bridgeChains() {
    return this._request("/api/bridge/chains");
  }

  quote({
    chain,
    tokenIn,
    tokenOut,
    amountIn,
    amountInRaw,
    tokenInDecimals,
    tokenOutDecimals,
    taker,
    slippageBps,
    provider = "auto",
  } = {}) {
    return this._request("/api/quote", {
      query: {
        chain,
        tokenIn,
        tokenOut,
        amountIn,
        amountInRaw,
        tokenInDecimals,
        tokenOutDecimals,
        taker,
        slippageBps,
        provider: chain === "solana" ? undefined : provider,
      },
    });
  }

  compareSwaps({ chain, tokenIn, tokenOut, amountIn, amountInRaw, tokenInDecimals, tokenOutDecimals } = {}) {
    return this._request("/api/swap/compare", {
      query: { chain, tokenIn, tokenOut, amountIn, amountInRaw, tokenInDecimals, tokenOutDecimals },
    });
  }

  bridgeQuote({
    originChain,
    destinationChain,
    originCurrency,
    destinationCurrency,
    amount,
    amountRaw,
    user,
    recipient,
    slippageBps,
    provider = "auto",
  } = {}) {
    return this._request("/api/bridge/quote", {
      query: {
        originChain,
        destinationChain,
        originCurrency,
        destinationCurrency,
        amount,
        amountRaw,
        user,
        recipient,
        slippageBps,
        provider,
      },
    });
  }

  compareBridges({ originChain, destinationChain, originCurrency, destinationCurrency, amount, user, recipient } = {}) {
    return this._request("/api/bridge/compare", {
      query: { originChain, destinationChain, originCurrency, destinationCurrency, amount, user, recipient },
    });
  }

  mevQuote({ chain, sellToken, buyToken, amountIn, sellAmountBeforeFee, from, receiver, slippageBps } = {}) {
    return this._request("/api/mev-quote", {
      query: { chain, sellToken, buyToken, amountIn, sellAmountBeforeFee, from, receiver, slippageBps },
    });
  }

  build(body) {
    return this._request("/api/build", { method: "POST", body });
  }

  async buildFromQuote(quoteResp, { sender, taker, recipient, slippageBps = 50 } = {}) {
    if (!quoteResp || typeof quoteResp !== "object") {
      throw new AgentRouteError("A quote response object is required to build a transaction.", {
        code: "MISSING_QUOTE",
      });
    }
    const chain = quoteResp.chain;
    if (chain === "solana" || quoteResp.protocol === "jupiter-ultra") {
      const solTaker = taker || sender;
      return this.build({
        chain: "solana",
        tokenIn: quoteResp.tokenIn?.address || quoteResp.tokenIn?.symbol,
        tokenOut: quoteResp.tokenOut?.address || quoteResp.tokenOut?.symbol,
        amountInRaw: quoteResp.amountInRaw,
        amountIn: quoteResp.amountInRaw ? undefined : quoteResp.amountIn,
        taker: solTaker,
        slippageBps,
      });
    }

    const protocol = String(quoteResp.protocol || "kyberswap").toLowerCase();
    const body = {
      chain,
      sender: sender || taker,
      recipient: recipient || sender || taker,
      slippageBps,
      provider: protocol,
    };
    if (protocol === "kyberswap") {
      body.routeSummary = quoteResp.routeSummary;
    } else if (protocol === "paraswap" || protocol === "velora") {
      body.provider = "paraswap";
      body.priceRoute = quoteResp.priceRoute;
    } else if (protocol === "0x" || protocol === "zerox") {
      body.provider = "0x";
      body.tokenIn = quoteResp.tokenIn?.address || quoteResp.tokenIn?.symbol;
      body.tokenOut = quoteResp.tokenOut?.address || quoteResp.tokenOut?.symbol;
      body.amountInRaw = quoteResp.amountInRaw;
    } else if (quoteResp.routeSummary) {
      body.routeSummary = quoteResp.routeSummary;
    } else if (quoteResp.priceRoute) {
      body.priceRoute = quoteResp.priceRoute;
    }
    return this.build(body);
  }
}
