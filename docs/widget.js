import {
  DEFAULT_API_BASE,
  AgentRouteClient,
  formatProtocolLabel,
  formatFeeSummary,
  extractEvmTransactions,
} from "./client.js";

const BaseElement = typeof HTMLElement !== "undefined" ? HTMLElement : class {};

const BRIDGE_COMMON_TOKENS = {
  evm: ["ETH", "USDC", "USDT", "WETH", "WBTC", "DAI"],
  svm: ["SOL", "USDC", "USDT"],
  bvm: ["BTC"],
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shortenAddress(addr) {
  if (!addr || addr.length < 12) return addr || "";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function formatNumber(val, maxFrac = 6) {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  if (num === 0) return "0";
  if (Math.abs(num) >= 1000) {
    return num.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  if (Math.abs(num) >= 1) {
    return num.toLocaleString("en-US", { maximumFractionDigits: Math.min(maxFrac, 4) });
  }
  return num.toLocaleString("en-US", { maximumFractionDigits: maxFrac });
}

function formatUsd(val) {
  if (val === null || val === undefined || val === "") return "";
  const num = Number(val);
  if (!Number.isFinite(num)) return "";
  if (num < 0.01 && num > 0) return "<$0.01";
  return `$${num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function base64ToUint8Array(b64) {
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return Uint8Array.from(Buffer.from(b64, "base64"));
}

const WIDGET_STYLES = `
:host {
  display: block;
  width: 100%;
  max-width: 440px;
  font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color-scheme: dark;
  --bg: #0c1017;
  --surface: #131924;
  --surface-2: #1a2232;
  --border: #253044;
  --border-focus: #4f86ff;
  --text: #eef2f8;
  --muted: #8b98b0;
  --accent: #3b82f6;
  --accent-hover: #2563eb;
  --accent-text: #ffffff;
  --good: #10b981;
  --warn: #f59e0b;
  --bad: #ef4444;
  --badge-bg: rgba(59, 130, 246, 0.14);
  --badge-text: #93c5fd;
  --shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
}
:host([theme="light"]) {
  color-scheme: light;
  --bg: #ffffff;
  --surface: #f8fafc;
  --surface-2: #eef2f7;
  --border: #dbe3ee;
  --border-focus: #2563eb;
  --text: #0f172a;
  --muted: #526076;
  --accent: #2563eb;
  --accent-hover: #1d4ed8;
  --accent-text: #ffffff;
  --good: #059669;
  --warn: #d97706;
  --bad: #dc2626;
  --badge-bg: rgba(37, 99, 235, 0.1);
  --badge-text: #1d4ed8;
  --shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
}
* {
  box-sizing: border-box;
}
.card {
  background: var(--bg);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 18px;
  box-shadow: var(--shadow);
}
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  font-size: 14px;
  letter-spacing: 0.02em;
}
.brand-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: var(--good);
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.18);
}
.brand-sub {
  font-size: 11px;
  font-weight: 500;
  color: var(--muted);
}
.wallet-btn {
  appearance: none;
  background: var(--surface-2);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.wallet-btn:hover {
  border-color: var(--border-focus);
}
.wallet-btn.connected {
  border-color: rgba(16, 185, 129, 0.5);
}
.tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 11px;
  padding: 3px;
  margin-bottom: 14px;
}
.tab {
  appearance: none;
  background: transparent;
  border: none;
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
  padding: 7px 10px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.tab.active {
  background: var(--surface-2);
  color: var(--text);
}
.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px;
  margin-bottom: 10px;
}
.panel-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
  margin-bottom: 8px;
}
.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 8px;
}
.row-single {
  display: flex;
  gap: 8px;
  align-items: center;
}
select, input[type="text"], input[type="number"] {
  width: 100%;
  background: var(--surface-2);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 8px 10px;
  font-size: 13px;
  font-weight: 500;
  outline: none;
  font-variant-numeric: tabular-nums;
}
select:focus, input:focus {
  border-color: var(--border-focus);
}
.amount-input {
  font-size: 20px !important;
  font-weight: 700 !important;
  padding: 10px 12px !important;
}
.output-val {
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 6px 2px 2px;
  word-break: break-all;
}
.output-sub {
  font-size: 12px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.flip-wrap {
  display: flex;
  justify-content: center;
  margin: -16px 0 -6px;
  position: relative;
  z-index: 2;
}
.flip-btn {
  appearance: none;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 14px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.flip-btn:hover {
  border-color: var(--border-focus);
}
.quote-box {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 11px 12px;
  margin-bottom: 12px;
  font-size: 12px;
}
.kv {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 3px 0;
}
.kv-k {
  color: var(--muted);
}
.kv-v {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--badge-bg);
  color: var(--badge-text);
  font-size: 11px;
  font-weight: 600;
}
.cta {
  width: 100%;
  appearance: none;
  background: var(--accent);
  color: var(--accent-text);
  border: none;
  border-radius: 11px;
  padding: 12px 16px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s ease, opacity 0.15s ease;
}
.cta:hover:not(:disabled) {
  background: var(--accent-hover);
}
.cta:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.status {
  margin-top: 10px;
  font-size: 12px;
  line-height: 1.45;
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--border);
  word-break: break-word;
}
.status.error {
  border-color: rgba(239, 68, 68, 0.5);
  color: var(--bad);
}
.status.success {
  border-color: rgba(16, 185, 129, 0.5);
  color: var(--good);
}
.status a {
  color: var(--badge-text);
  text-decoration: underline;
}
.fee-note {
  margin-top: 10px;
  font-size: 11px;
  line-height: 1.45;
  color: var(--muted);
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.fee-note a {
  color: var(--muted);
  text-decoration: underline;
}
`;

export class MoniSwapWidget extends BaseElement {
  static get observedAttributes() {
    return [
      "theme",
      "mode",
      "api-base",
      "default-chain",
      "default-to-chain",
      "default-in",
      "default-out",
      "default-amount",
      "slippage-bps",
      "provider",
    ];
  }

  constructor() {
    super();
    this._state = {
      mode: "swap",
      chains: [],
      bridgeChains: [],
      chain: "base",
      toChain: "arbitrum",
      tokenIn: "ETH",
      tokenOut: "USDC",
      amount: "0.01",
      slippageBps: 50,
      provider: "auto",
      loadingChains: true,
      loadingQuote: false,
      executing: false,
      quote: null,
      error: null,
      status: null,
      statusTone: "info",
      walletType: null, // "evm" | "solana"
      walletAddress: null,
    };
    this._quoteTimer = null;
    this._quoteSeq = 0;
    this._client = new AgentRouteClient({ apiBase: DEFAULT_API_BASE });
    if (typeof this.attachShadow === "function") {
      this.attachShadow({ mode: "open" });
    }
  }

  getConfig() {
    const attr = (name, fallback) =>
      typeof this.getAttribute === "function" && this.getAttribute(name) !== null
        ? this.getAttribute(name)
        : fallback;
    return {
      theme: attr("theme", "dark"),
      mode: attr("mode", "swap") === "bridge" ? "bridge" : "swap",
      apiBase: attr("api-base", DEFAULT_API_BASE),
      defaultChain: attr("default-chain", "base").toLowerCase(),
      defaultToChain: attr("default-to-chain", "arbitrum").toLowerCase(),
      defaultIn: attr("default-in", "ETH"),
      defaultOut: attr("default-out", "USDC"),
      defaultAmount: attr("default-amount", "0.01"),
      slippageBps: Number(attr("slippage-bps", "50")) || 50,
      provider: attr("provider", "auto"),
    };
  }

  connectedCallback() {
    const cfg = this.getConfig();
    this._client = new AgentRouteClient({ apiBase: cfg.apiBase });
    this._state.mode = cfg.mode;
    this._state.chain = cfg.defaultChain;
    this._state.toChain = cfg.defaultToChain;
    this._state.tokenIn = cfg.defaultIn;
    this._state.tokenOut = cfg.defaultOut;
    this._state.amount = cfg.defaultAmount;
    this._state.slippageBps = cfg.slippageBps;
    this._state.provider = cfg.provider;
    this._render();
    this._hydrateChains();
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal) return;
    if (name === "api-base") {
      this._client = new AgentRouteClient({ apiBase: newVal || DEFAULT_API_BASE });
      if (this.isConnected) this._hydrateChains();
    } else if (name === "mode" && (newVal === "swap" || newVal === "bridge")) {
      this._state.mode = newVal;
      if (this.isConnected) {
        this._render();
        this._scheduleQuote(50);
      }
    } else if (name === "slippage-bps") {
      this._state.slippageBps = Number(newVal) || 50;
    } else if (name === "provider") {
      this._state.provider = newVal || "auto";
    }
  }

  _emit(name, detail) {
    if (typeof this.dispatchEvent === "function" && typeof CustomEvent !== "undefined") {
      this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }
  }

  async _hydrateChains() {
    this._state.loadingChains = true;
    this._render();
    try {
      const [swapData, bridgeData] = await Promise.all([
        this._client.chains(),
        this._client.bridgeChains().catch(() => ({ chains: [] })),
      ]);
      this._state.chains = Array.isArray(swapData?.chains) ? swapData.chains : [];
      this._state.bridgeChains = Array.isArray(bridgeData?.chains) ? bridgeData.chains : [];
      this._ensureValidSelection();
      this._state.loadingChains = false;
      this._state.error = null;
      this._render();
      this._scheduleQuote(0);
    } catch (err) {
      this._state.loadingChains = false;
      this._state.error = `Failed to load chains: ${err.message}`;
      this._emit("moni-error", { message: this._state.error, error: err });
      this._render();
    }
  }

  _getSwapChainObj(key) {
    return this._state.chains.find((c) => c.key === key) || this._state.chains[0] || null;
  }

  _getTokensForChain(chainKey) {
    const swapChain = this._state.chains.find((c) => c.key === chainKey);
    if (swapChain && Array.isArray(swapChain.tokens) && swapChain.tokens.length) {
      return swapChain.tokens.map((t) => t.symbol);
    }
    const bChain = this._state.bridgeChains.find((c) => c.name === chainKey || String(c.id) === String(chainKey));
    if (bChain) {
      const base = BRIDGE_COMMON_TOKENS[bChain.vmType] || BRIDGE_COMMON_TOKENS.evm;
      const set = new Set([bChain.nativeSymbol, ...base].filter(Boolean));
      return Array.from(set);
    }
    return ["ETH", "USDC", "USDT", "WETH"];
  }

  _ensureValidSelection() {
    if (this._state.mode === "swap") {
      const validChain = this._getSwapChainObj(this._state.chain);
      if (validChain) {
        this._state.chain = validChain.key;
        const syms = validChain.tokens.map((t) => t.symbol);
        if (!syms.includes(this._state.tokenIn)) this._state.tokenIn = syms[0] || "ETH";
        if (!syms.includes(this._state.tokenOut) || this._state.tokenOut === this._state.tokenIn) {
          this._state.tokenOut = syms.find((s) => s !== this._state.tokenIn) || "USDC";
        }
      }
    } else {
      if (this._state.chain === this._state.toChain) {
        this._state.toChain = this._state.chain === "arbitrum" ? "base" : "arbitrum";
      }
      const inToks = this._getTokensForChain(this._state.chain);
      const outToks = this._getTokensForChain(this._state.toChain);
      if (!inToks.includes(this._state.tokenIn)) this._state.tokenIn = inToks.includes("USDC") ? "USDC" : inToks[0];
      if (!outToks.includes(this._state.tokenOut)) this._state.tokenOut = outToks.includes("USDC") ? "USDC" : outToks[0];
    }
  }

  _scheduleQuote(delayMs = 350) {
    if (this._quoteTimer) clearTimeout(this._quoteTimer);
    const amt = Number(this._state.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      this._state.quote = null;
      this._state.loadingQuote = false;
      this._updateQuoteDom();
      return;
    }
    this._quoteTimer = setTimeout(() => this.fetchQuote(), delayMs);
  }

  async fetchQuote() {
    const seq = ++this._quoteSeq;
    this._state.loadingQuote = true;
    this._state.error = null;
    this._updateQuoteDom();

    try {
      let quote;
      if (this._state.mode === "swap") {
        quote = await this._client.quote({
          chain: this._state.chain,
          tokenIn: this._state.tokenIn,
          tokenOut: this._state.tokenOut,
          amountIn: String(this._state.amount),
          slippageBps: this._state.slippageBps,
          provider: this._state.provider,
          taker: this._state.chain === "solana" && this._state.walletType === "solana" ? this._state.walletAddress : undefined,
        });
      } else {
        quote = await this._client.bridgeQuote({
          originChain: this._state.chain,
          destinationChain: this._state.toChain,
          originCurrency: this._state.tokenIn,
          destinationCurrency: this._state.tokenOut,
          amount: String(this._state.amount),
          slippageBps: this._state.slippageBps,
          provider: this._state.provider,
          user: this._state.walletAddress || undefined,
        });
      }
      if (seq !== this._quoteSeq) return;
      this._state.quote = quote;
      this._state.loadingQuote = false;
      this._emit("moni-quote", { mode: this._state.mode, quote });
      this._updateQuoteDom();
    } catch (err) {
      if (seq !== this._quoteSeq) return;
      this._state.quote = null;
      this._state.loadingQuote = false;
      this._state.error = err.message || "Quote failed";
      this._emit("moni-error", { message: this._state.error, error: err });
      this._updateQuoteDom();
    }
  }

  _isOriginSolana() {
    return this._state.chain === "solana" || String(this._state.chain) === "792703809";
  }

  async connectWallet() {
    const needSolana = this._isOriginSolana();
    this._state.error = null;
    this._state.status = null;
    try {
      if (needSolana) {
        const sol = typeof window !== "undefined" ? window.phantom?.solana || window.solana : null;
        if (!sol || typeof sol.connect !== "function") {
          throw new Error("No Solana wallet detected (window.solana). Install Phantom, Solflare, or Backpack.");
        }
        const res = await sol.connect();
        const pubkey = res?.publicKey?.toString?.() || sol.publicKey?.toString?.();
        if (!pubkey) throw new Error("Solana wallet did not return a public key.");
        this._state.walletType = "solana";
        this._state.walletAddress = pubkey;
      } else {
        const eth = typeof window !== "undefined" ? window.ethereum : null;
        if (!eth || typeof eth.request !== "function") {
          throw new Error("No EVM wallet detected (window.ethereum). Install MetaMask, Rabby, or Coinbase Wallet.");
        }
        const accounts = await eth.request({ method: "eth_requestAccounts" });
        const account = Array.isArray(accounts) ? accounts[0] : null;
        if (!account) throw new Error("EVM wallet returned no accounts.");
        this._state.walletType = "evm";
        this._state.walletAddress = account;
      }
      this._state.status = `Connected ${shortenAddress(this._state.walletAddress)} (non-custodial)`;
      this._state.statusTone = "success";
      this._render();
      this._scheduleQuote(50);
    } catch (err) {
      this._state.status = err.message || "Wallet connection failed";
      this._state.statusTone = "error";
      this._emit("moni-error", { message: this._state.status, error: err });
      this._render();
    }
  }

  async _ensureEvmChain(eth, chainId) {
    if (!chainId || !Number.isFinite(Number(chainId))) return;
    const hexChainId = `0x${Number(chainId).toString(16)}`;
    const current = await eth.request({ method: "eth_chainId" });
    if (String(current).toLowerCase() !== hexChainId.toLowerCase()) {
      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexChainId }],
      });
    }
  }

  _explorerTxUrl(chainKey, hash) {
    const swapChain = this._state.chains.find((c) => c.key === chainKey);
    if (swapChain?.explorer) return `${swapChain.explorer.replace(/\/+$/, "")}/tx/${hash}`;
    const bChain = this._state.bridgeChains.find((c) => c.name === chainKey);
    if (bChain?.explorerUrl) return `${bChain.explorerUrl.replace(/\/+$/, "")}/tx/${hash}`;
    return null;
  }

  async executeSwap() {
    if (!this._state.quote) {
      await this.fetchQuote();
      if (!this._state.quote) return;
    }
    const needSolana = this._isOriginSolana();
    if (!this._state.walletAddress || (needSolana && this._state.walletType !== "solana") || (!needSolana && this._state.walletType !== "evm")) {
      await this.connectWallet();
      if (!this._state.walletAddress) return;
    }

    this._state.executing = true;
    this._state.status = "Building unsigned transaction…";
    this._state.statusTone = "info";
    this._updateQuoteDom();

    try {
      if (this._state.mode === "swap") {
        const built = await this._client.buildFromQuote(this._state.quote, {
          sender: this._state.walletAddress,
          taker: this._state.walletAddress,
          recipient: this._state.walletAddress,
          slippageBps: this._state.slippageBps,
        });
        this._emit("moni-tx-built", { mode: "swap", built });

        if (needSolana) {
          const sol = window.phantom?.solana || window.solana;
          const txBytes = base64ToUint8Array(built.transaction);
          let signature = null;
          if (typeof window.solanaWeb3?.VersionedTransaction?.deserialize === "function") {
            const vtx = window.solanaWeb3.VersionedTransaction.deserialize(txBytes);
            const sent = await sol.signAndSendTransaction(vtx);
            signature = sent?.signature || sent;
          } else if (typeof sol.signAndSendTransaction === "function") {
            try {
              const sent = await sol.signAndSendTransaction({ serialize: () => txBytes });
              signature = sent?.signature || sent;
            } catch {
              const terminal = built.swapTerminalUrl || "https://swap.monis.dpdns.org";
              this._state.status = `Unsigned Solana transaction built. Load @solana/web3.js to sign in-page or execute directly at ${terminal}`;
              this._state.statusTone = "info";
              this._state.executing = false;
              this._updateQuoteDom();
              return;
            }
          }
          const explorerUrl = signature ? `https://solscan.io/tx/${signature}` : null;
          this._state.status = signature
            ? `Submitted Solana tx: ${shortenAddress(signature)}`
            : "Transaction signed.";
          this._state.statusTone = "success";
          this._state.lastTxUrl = explorerUrl;
          this._emit("moni-tx-sent", { mode: "swap", hash: signature, explorerUrl });
        } else {
          const eth = window.ethereum;
          await this._ensureEvmChain(eth, built.chainId);
          const txs = extractEvmTransactions(built);
          if (!txs.length) throw new Error("Build response did not include unsigned EVM calldata.");
          const tx = txs[0];
          this._state.status = "Confirm transaction in your EVM wallet…";
          this._updateQuoteDom();
          const hash = await eth.request({
            method: "eth_sendTransaction",
            params: [
              {
                from: this._state.walletAddress,
                to: tx.to,
                data: tx.data,
                value: tx.value,
              },
            ],
          });
          const explorerUrl = this._explorerTxUrl(this._state.chain, hash);
          this._state.status = `Submitted swap tx: ${shortenAddress(hash)}`;
          this._state.statusTone = "success";
          this._state.lastTxUrl = explorerUrl;
          this._emit("moni-tx-sent", { mode: "swap", hash, explorerUrl });
        }
      } else {
        // Bridge mode: refresh quote with connected user so unsigned steps/swapTx are populated for their address
        const fresh = await this._client.bridgeQuote({
          originChain: this._state.chain,
          destinationChain: this._state.toChain,
          originCurrency: this._state.tokenIn,
          destinationCurrency: this._state.tokenOut,
          amount: String(this._state.amount),
          slippageBps: this._state.slippageBps,
          provider: this._state.provider,
          user: this._state.walletAddress,
        });
        this._state.quote = fresh;
        this._emit("moni-tx-built", { mode: "bridge", built: fresh });

        if (needSolana) {
          throw new Error("Solana-origin bridge execution requires signing the returned payload via a Solana transaction signer.");
        }
        const txs = extractEvmTransactions(fresh);
        if (!txs.length) {
          throw new Error("Selected bridge route did not return unsigned EVM calldata for this wallet.");
        }
        const eth = window.ethereum;
        await this._ensureEvmChain(eth, fresh.originChainId);
        let lastHash = null;
        for (let i = 0; i < txs.length; i++) {
          const step = txs[i];
          this._state.status =
            txs.length > 1
              ? `Confirm step ${i + 1}/${txs.length} (${step.kind}) in wallet…`
              : "Confirm bridge transaction in your EVM wallet…";
          this._updateQuoteDom();
          lastHash = await eth.request({
            method: "eth_sendTransaction",
            params: [
              {
                from: this._state.walletAddress,
                to: step.to,
                data: step.data,
                value: step.value,
              },
            ],
          });
        }
        const explorerUrl = this._explorerTxUrl(this._state.chain, lastHash);
        this._state.status = `Submitted bridge tx: ${shortenAddress(lastHash)}`;
        this._state.statusTone = "success";
        this._state.lastTxUrl = explorerUrl;
        this._emit("moni-tx-sent", { mode: "bridge", hash: lastHash, explorerUrl });
      }
    } catch (err) {
      this._state.status = err?.message || "Transaction rejected or failed.";
      this._state.statusTone = "error";
      this._state.lastTxUrl = null;
      this._emit("moni-error", { message: this._state.status, error: err });
    } finally {
      this._state.executing = false;
      this._updateQuoteDom();
    }
  }

  _buildChainOptions(selected, forBridge = false) {
    if (!forBridge) {
      const list = this._state.chains.length
        ? this._state.chains
        : [
            { key: "base", name: "Base" },
            { key: "arbitrum", name: "Arbitrum One" },
            { key: "ethereum", name: "Ethereum" },
            { key: "optimism", name: "Optimism" },
            { key: "polygon", name: "Polygon" },
            { key: "bsc", name: "BNB Smart Chain" },
            { key: "solana", name: "Solana" },
          ];
      return list
        .map(
          (c) =>
            `<option value="${escapeHtml(c.key)}"${c.key === selected ? " selected" : ""}>${escapeHtml(c.name)}</option>`
        )
        .join("");
    }

    const priority = ["base", "arbitrum", "ethereum", "optimism", "polygon", "bsc", "solana", "avalanche", "zksync", "unichain", "gnosis"];
    const seen = new Set();
    const ordered = [];
    const all = this._state.bridgeChains.length
      ? this._state.bridgeChains
      : this._state.chains.map((c) => ({ name: c.key, displayName: c.name }));

    for (const key of priority) {
      const found = all.find((c) => c.name === key);
      if (found && !seen.has(found.name)) {
        seen.add(found.name);
        ordered.push(found);
      }
    }
    for (const c of all) {
      if (!seen.has(c.name)) {
        seen.add(c.name);
        ordered.push(c);
      }
    }
    return ordered
      .map(
        (c) =>
          `<option value="${escapeHtml(c.name)}"${c.name === selected ? " selected" : ""}>${escapeHtml(c.displayName || c.name)}</option>`
      )
      .join("");
  }

  _buildTokenOptions(chainKey, selected) {
    const toks = this._getTokensForChain(chainKey);
    const list = toks.includes(selected) ? toks : [selected, ...toks];
    return list
      .map((s) => `<option value="${escapeHtml(s)}"${s === selected ? " selected" : ""}>${escapeHtml(s)}</option>`)
      .join("");
  }

  _renderQuoteMarkup() {
    const s = this._state;
    if (s.loadingChains) {
      return `<div class="kv"><span class="kv-k">Status</span><span class="kv-v">Loading 59-chain registry…</span></div>`;
    }
    if (s.loadingQuote) {
      return `<div class="kv"><span class="kv-k">Routing</span><span class="kv-v">Comparing live liquidity…</span></div>`;
    }
    if (s.error) {
      return `<div class="kv"><span class="kv-k">Quote error</span><span class="kv-v" style="color:var(--bad)">${escapeHtml(s.error)}</span></div>`;
    }
    if (!s.quote) {
      return `<div class="kv"><span class="kv-k">Route</span><span class="kv-v">Enter an amount to quote</span></div>`;
    }
    const q = s.quote;
    const fee = formatFeeSummary(q);
    const rail = formatProtocolLabel(q.protocol);
    const compared = Array.isArray(q.comparison) ? q.comparison.length : Array.isArray(q.providers) ? q.providers.length : 0;
    const eta =
      q.timeEstimateSeconds !== undefined && q.timeEstimateSeconds !== null
        ? q.timeEstimateSeconds === 0
          ? "<5s"
          : `~${q.timeEstimateSeconds}s`
        : null;
    const gasStr = q.gasUsd ? formatUsd(q.gasUsd) : null;
    const impact =
      q.priceImpactPct !== undefined && q.priceImpactPct !== null && Number.isFinite(Number(q.priceImpactPct))
        ? `${Number(q.priceImpactPct).toFixed(2)}%`
        : null;

    return `
      <div class="kv">
        <span class="kv-k">Best Route</span>
        <span class="kv-v"><span class="badge">${escapeHtml(rail)}</span>${compared > 1 ? ` (${compared} compared)` : ""}</span>
      </div>
      ${eta ? `<div class="kv"><span class="kv-k">Est. Time</span><span class="kv-v">${escapeHtml(eta)}</span></div>` : ""}
      ${gasStr ? `<div class="kv"><span class="kv-k">Est. Gas</span><span class="kv-v">${escapeHtml(gasStr)}</span></div>` : ""}
      ${impact ? `<div class="kv"><span class="kv-k">Price Impact</span><span class="kv-v">${escapeHtml(impact)}</span></div>` : ""}
      <div class="kv">
        <span class="kv-k">Integrator Fee</span>
        <span class="kv-v">${escapeHtml(fee.percent)}${fee.netBps && fee.netBps !== fee.bps ? ` (${fee.netBps} bps net)` : ""}${fee.verified ? " · Verified" : ""}</span>
      </div>
    `;
  }

  _updateQuoteDom() {
    if (!this.shadowRoot) return;
    const outVal = this.shadowRoot.querySelector("#out-val");
    const outSub = this.shadowRoot.querySelector("#out-sub");
    const quoteBox = this.shadowRoot.querySelector("#quote-box");
    const cta = this.shadowRoot.querySelector("#cta-btn");
    const statusEl = this.shadowRoot.querySelector("#status-box");
    const s = this._state;

    if (outVal) {
      outVal.textContent = s.loadingQuote
        ? "…"
        : s.quote?.amountOut
          ? `${formatNumber(s.quote.amountOut)} ${s.tokenOut}`
          : "—";
    }
    if (outSub) {
      const usd = s.quote?.amountOutUsd ? formatUsd(s.quote.amountOutUsd) : "";
      outSub.textContent = usd ? `≈ ${usd}` : s.quote ? "Live on-chain quote" : "";
    }
    if (quoteBox) {
      quoteBox.innerHTML = this._renderQuoteMarkup();
    }
    if (cta) {
      cta.disabled = s.loadingChains || s.loadingQuote || s.executing;
      if (s.executing) {
        cta.textContent = "Processing…";
      } else if (!s.walletAddress) {
        cta.textContent = this._isOriginSolana() ? "Connect Solana Wallet" : "Connect EVM Wallet";
      } else {
        cta.textContent = s.mode === "bridge" ? `Bridge ${s.tokenIn} → ${s.tokenOut}` : `Swap ${s.tokenIn} → ${s.tokenOut}`;
      }
    }
    if (statusEl) {
      if (s.status) {
        statusEl.style.display = "block";
        statusEl.className = `status ${s.statusTone === "error" ? "error" : s.statusTone === "success" ? "success" : ""}`;
        const link = s.lastTxUrl
          ? ` · <a href="${escapeHtml(s.lastTxUrl)}" target="_blank" rel="noopener noreferrer">View Explorer</a>`
          : "";
        statusEl.innerHTML = `${escapeHtml(s.status)}${link}`;
      } else {
        statusEl.style.display = "none";
      }
    }
  }

  _render() {
    if (!this.shadowRoot) return;
    const s = this._state;
    const isBridge = s.mode === "bridge";
    const walletLabel = s.walletAddress ? shortenAddress(s.walletAddress) : "Connect Wallet";

    this.shadowRoot.innerHTML = `
      <style>${WIDGET_STYLES}</style>
      <div class="card" part="card">
        <div class="header">
          <div>
            <div class="brand"><span class="brand-dot"></span>AgentRoute Swap</div>
            <div class="brand-sub">10 rails · 59 chains · Non-custodial</div>
          </div>
          <button type="button" id="wallet-btn" class="wallet-btn${s.walletAddress ? " connected" : ""}">
            ${escapeHtml(walletLabel)}
          </button>
        </div>

        <div class="tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${!isBridge}" class="tab${!isBridge ? " active" : ""}" data-mode="swap">Swap</button>
          <button type="button" role="tab" aria-selected="${isBridge}" class="tab${isBridge ? " active" : ""}" data-mode="bridge">Bridge (59 Chains)</button>
        </div>

        <div class="panel">
          <div class="panel-label">
            <span>${isBridge ? "From Chain & Token" : "Pay"}</span>
            <span>Slippage ${(s.slippageBps / 100).toFixed(2)}%</span>
          </div>
          <div class="row">
            <select id="chain-in" aria-label="Origin chain">${this._buildChainOptions(s.chain, isBridge)}</select>
            <select id="token-in" aria-label="Input token">${this._buildTokenOptions(s.chain, s.tokenIn)}</select>
          </div>
          <input id="amount-in" class="amount-input" type="number" step="any" min="0" inputmode="decimal" value="${escapeHtml(s.amount)}" placeholder="0.00" aria-label="Input amount" />
        </div>

        <div class="flip-wrap">
          <button type="button" id="flip-btn" class="flip-btn" title="Flip pair" aria-label="Flip tokens">⇅</button>
        </div>

        <div class="panel">
          <div class="panel-label">
            <span>${isBridge ? "To Chain & Token" : "Receive (Estimated)"}</span>
          </div>
          <div class="${isBridge ? "row" : "row-single"}" style="margin-bottom:8px;">
            ${isBridge ? `<select id="chain-out" aria-label="Destination chain">${this._buildChainOptions(s.toChain, true)}</select>` : ""}
            <select id="token-out" aria-label="Output token">${this._buildTokenOptions(isBridge ? s.toChain : s.chain, s.tokenOut)}</select>
          </div>
          <div id="out-val" class="output-val">—</div>
          <div id="out-sub" class="output-sub"></div>
        </div>

        <div id="quote-box" class="quote-box">${this._renderQuoteMarkup()}</div>

        <button type="button" id="cta-btn" class="cta">Connect Wallet</button>
        <div id="status-box" class="status" style="display:none;"></div>

        <div class="fee-note">
          <span>Fee: 20–40 bps net on-chain only when signed. Quotes free.</span>
          <a href="${escapeHtml(this._client.apiBase)}" target="_blank" rel="noopener noreferrer">AgentRoute</a>
        </div>
      </div>
    `;

    this._bindEvents();
    this._updateQuoteDom();
  }

  _bindEvents() {
    const root = this.shadowRoot;
    if (!root) return;

    root.querySelectorAll(".tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.getAttribute("data-mode");
        if (nextMode && nextMode !== this._state.mode) {
          this._state.mode = nextMode;
          this._state.quote = null;
          this._state.error = null;
          this._state.status = null;
          if (nextMode === "bridge") {
            this._state.tokenIn = "USDC";
            this._state.tokenOut = "USDC";
            this._state.amount = "10";
          } else {
            this._state.tokenIn = this._state.chain === "solana" ? "SOL" : "ETH";
            this._state.tokenOut = "USDC";
            this._state.amount = "0.01";
          }
          this._ensureValidSelection();
          this._render();
          this._scheduleQuote(50);
        }
      });
    });

    const walletBtn = root.querySelector("#wallet-btn");
    if (walletBtn) {
      walletBtn.addEventListener("click", () => {
        if (this._state.walletAddress) {
          this._state.walletAddress = null;
          this._state.walletType = null;
          this._state.status = "Wallet disconnected.";
          this._state.statusTone = "info";
          this._render();
        } else {
          this.connectWallet();
        }
      });
    }

    const chainIn = root.querySelector("#chain-in");
    if (chainIn) {
      chainIn.addEventListener("change", () => {
        this._state.chain = chainIn.value;
        this._ensureValidSelection();
        this._render();
        this._scheduleQuote(50);
      });
    }

    const chainOut = root.querySelector("#chain-out");
    if (chainOut) {
      chainOut.addEventListener("change", () => {
        this._state.toChain = chainOut.value;
        this._ensureValidSelection();
        this._render();
        this._scheduleQuote(50);
      });
    }

    const tokenIn = root.querySelector("#token-in");
    if (tokenIn) {
      tokenIn.addEventListener("change", () => {
        this._state.tokenIn = tokenIn.value;
        if (this._state.mode === "swap" && this._state.tokenIn === this._state.tokenOut) {
          this._ensureValidSelection();
          this._render();
        }
        this._scheduleQuote(50);
      });
    }

    const tokenOut = root.querySelector("#token-out");
    if (tokenOut) {
      tokenOut.addEventListener("change", () => {
        this._state.tokenOut = tokenOut.value;
        if (this._state.mode === "swap" && this._state.tokenIn === this._state.tokenOut) {
          this._ensureValidSelection();
          this._render();
        }
        this._scheduleQuote(50);
      });
    }

    const amountIn = root.querySelector("#amount-in");
    if (amountIn) {
      amountIn.addEventListener("input", () => {
        this._state.amount = amountIn.value;
        this._scheduleQuote(350);
      });
    }

    const flipBtn = root.querySelector("#flip-btn");
    if (flipBtn) {
      flipBtn.addEventListener("click", () => {
        if (this._state.mode === "bridge") {
          [this._state.chain, this._state.toChain] = [this._state.toChain, this._state.chain];
        }
        [this._state.tokenIn, this._state.tokenOut] = [this._state.tokenOut, this._state.tokenIn];
        this._ensureValidSelection();
        this._render();
        this._scheduleQuote(50);
      });
    }

    const ctaBtn = root.querySelector("#cta-btn");
    if (ctaBtn) {
      ctaBtn.addEventListener("click", () => this.executeSwap());
    }
  }
}

export function registerSwapWidget(tagName = "moni-swap-widget") {
  if (typeof window !== "undefined" && typeof customElements !== "undefined") {
    if (!customElements.get(tagName)) {
      customElements.define(tagName, MoniSwapWidget);
    }
  }
  return MoniSwapWidget;
}

registerSwapWidget();
