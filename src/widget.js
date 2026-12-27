import {
  DEFAULT_API_BASE,
  SWAP_WIDGET_PRESETS,
  resolveSwapWidgetPreset,
  AgentRouteClient,
  formatProtocolLabel,
  formatFeeSummary,
  extractEvmTransactions,
} from "./client.js";

export { SWAP_WIDGET_PRESETS, resolveSwapWidgetPreset };

const BaseElement = typeof HTMLElement !== "undefined" ? HTMLElement : class {};

const DEFAULT_SHOW_PRESETS = Object.freeze([
  "polymarket-base",
  "polymarket-arb",
  "polymarket-sol",
  "sol-rug-shield",
]);

const BRIDGE_COMMON_TOKENS = {
  evm: ["ETH", "USDC", "USDC.e", "USDT", "WETH", "WBTC", "DAI"],
  svm: ["SOL", "USDC", "USDT", "JUP"],
  bvm: ["BTC"],
};

function parseShowPresetsAttr(raw, hasAttr) {
  if (!hasAttr) return [];
  if (raw === null || raw === undefined) return [];
  const trimmed = String(raw).trim();
  if (trimmed === "false" || trimmed === "0" || trimmed === "off") return [];
  if (trimmed === "" || trimmed === "true" || trimmed === "1" || trimmed === "on") {
    return [...DEFAULT_SHOW_PRESETS];
  }
  return trimmed
    .split(",")
    .map((k) => resolveSwapWidgetPreset(k)?.id)
    .filter(Boolean);
}

function createEl(doc, tag, attrs = null, children = []) {
  const node = doc.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "className") {
        node.className = String(v);
      } else if (k === "textContent") {
        node.textContent = String(v);
      } else if (k === "value" && ("value" in node || tag === "option" || tag === "input" || tag === "select")) {
        node.value = String(v);
        if (tag === "input" || tag === "option") node.setAttribute("value", String(v));
      } else if (k === "selected" && tag === "option") {
        node.selected = Boolean(v);
        if (v) node.setAttribute("selected", "");
      } else if (k === "disabled") {
        node.disabled = Boolean(v);
        if (v) node.setAttribute("disabled", "");
      } else if (k === "style" && typeof v === "string") {
        node.setAttribute("style", v);
      } else {
        node.setAttribute(k, v === true ? "" : String(v));
      }
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === "string" || typeof child === "number") {
      node.appendChild(doc.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

function clearChildren(node) {
  if (!node) return;
  if (typeof node.replaceChildren === "function") {
    node.replaceChildren();
    return;
  }
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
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
.presets-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.preset-chip {
  appearance: none;
  background: var(--surface);
  color: var(--muted);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 5px 10px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
}
.preset-chip:hover {
  border-color: var(--border-focus);
  color: var(--text);
}
.preset-chip.active {
  background: var(--badge-bg);
  border-color: var(--border-focus);
  color: var(--badge-text);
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
      "preset",
      "show-presets",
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
      activePreset: null,
      showPresets: [],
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

  get preset() {
    if (typeof this.getAttribute === "function") {
      const attrVal = this.getAttribute("preset");
      if (attrVal !== null) return attrVal;
    }
    return this._state.activePreset || "";
  }

  set preset(val) {
    if (val === null || val === undefined || val === "") {
      this._state.activePreset = null;
      if (typeof this.removeAttribute === "function") {
        this.removeAttribute("preset");
      }
      return;
    }
    const str = String(val).trim();
    if (typeof this.setAttribute === "function") {
      this.setAttribute("preset", str);
      if (!this.isConnected) {
        this.applyPreset(str, { emit: false, scheduleQuote: false });
      }
    } else {
      this.applyPreset(str, { emit: false, scheduleQuote: false });
    }
  }

  getConfig() {
    const hasAttr = (name) =>
      typeof this.hasAttribute === "function"
        ? this.hasAttribute(name)
        : typeof this.getAttribute === "function" && this.getAttribute(name) !== null;
    const attr = (name, fallback) =>
      typeof this.getAttribute === "function" && this.getAttribute(name) !== null
        ? this.getAttribute(name)
        : fallback;

    const rawPreset = attr("preset", null);
    const presetObj = resolveSwapWidgetPreset(rawPreset);
    const rawMode = attr("mode", presetObj?.mode || "swap");

    return {
      theme: attr("theme", "dark"),
      preset: presetObj ? presetObj.id : null,
      showPresets: parseShowPresetsAttr(attr("show-presets", null), hasAttr("show-presets")),
      mode: rawMode === "bridge" ? "bridge" : "swap",
      apiBase: attr("api-base", DEFAULT_API_BASE),
      defaultChain: String(attr("default-chain", presetObj?.chain || "base")).toLowerCase(),
      defaultToChain: String(attr("default-to-chain", presetObj?.toChain || "arbitrum")).toLowerCase(),
      defaultIn: attr("default-in", presetObj?.tokenIn || "ETH"),
      defaultOut: attr("default-out", presetObj?.tokenOut || "USDC"),
      defaultAmount: String(attr("default-amount", presetObj?.amount || "0.01")),
      slippageBps: Number(attr("slippage-bps", String(presetObj?.slippageBps ?? 50))) || 50,
      provider: attr("provider", presetObj?.provider || "auto"),
    };
  }

  applyPreset(presetKey, { emit = true, scheduleQuote = true } = {}) {
    const presetObj = resolveSwapWidgetPreset(presetKey);
    if (!presetObj) return null;
    this._state.activePreset = presetObj.id;
    this._state.mode = presetObj.mode;
    this._state.chain = presetObj.chain;
    this._state.toChain = presetObj.toChain;
    this._state.tokenIn = presetObj.tokenIn;
    this._state.tokenOut = presetObj.tokenOut;
    this._state.amount = presetObj.amount;
    this._state.slippageBps = presetObj.slippageBps;
    this._state.provider = presetObj.provider;
    this._state.quote = null;
    this._state.error = null;
    this._state.status = null;
    this._ensureValidSelection();
    if (this.isConnected) {
      this._render();
      if (scheduleQuote) this._scheduleQuote(50);
    }
    if (emit) {
      this._emit("moni-preset-change", { preset: presetObj });
    }
    return presetObj;
  }

  connectedCallback() {
    const cfg = this.getConfig();
    this._client = new AgentRouteClient({ apiBase: cfg.apiBase });
    this._state.mode = cfg.mode;
    this._state.activePreset = cfg.preset;
    this._state.showPresets = cfg.showPresets;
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
    } else if (name === "preset") {
      if (newVal) {
        this.applyPreset(newVal, { emit: Boolean(this.isConnected), scheduleQuote: Boolean(this.isConnected) });
      } else {
        this._state.activePreset = null;
        if (this.isConnected) this._render();
      }
    } else if (name === "show-presets") {
      const hasAttr = newVal !== null && newVal !== undefined;
      this._state.showPresets = parseShowPresetsAttr(newVal, hasAttr);
      if (this.isConnected) this._render();
    } else if (name === "mode" && (newVal === "swap" || newVal === "bridge")) {
      this._state.mode = newVal;
      if (this.isConnected) {
        this._render();
        this._scheduleQuote(50);
      }
    } else if (name === "default-chain" && newVal) {
      this._state.chain = String(newVal).toLowerCase();
      this._ensureValidSelection();
      if (this.isConnected) {
        this._render();
        this._scheduleQuote(50);
      }
    } else if (name === "default-to-chain" && newVal) {
      this._state.toChain = String(newVal).toLowerCase();
      this._ensureValidSelection();
      if (this.isConnected) {
        this._render();
        this._scheduleQuote(50);
      }
    } else if (name === "default-in" && newVal) {
      this._state.tokenIn = newVal;
      if (this.isConnected) {
        this._render();
        this._scheduleQuote(50);
      }
    } else if (name === "default-out" && newVal) {
      this._state.tokenOut = newVal;
      if (this.isConnected) {
        this._render();
        this._scheduleQuote(50);
      }
    } else if (name === "default-amount" && newVal) {
      this._state.amount = String(newVal);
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
    if (chainKey === "solana") {
      return ["SOL", "USDC", "USDT", "JUP"];
    }
    if (chainKey === "polygon") {
      return ["POL", "USDC", "USDC.e", "USDT", "WETH", "WBTC", "DAI"];
    }
    return ["ETH", "USDC", "USDC.e", "USDT", "WETH"];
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

  _getDocument() {
    return this.ownerDocument || (typeof document !== "undefined" ? document : null);
  }

  _buildChainOptionNodes(doc, selected, forBridge = false) {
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
      return list.map((c) =>
        createEl(doc, "option", { value: c.key, selected: c.key === selected }, [c.name])
      );
    }

    const priority = ["base", "arbitrum", "ethereum", "optimism", "polygon", "bsc", "solana", "avalanche", "zksync", "unichain", "gnosis"];
    const seen = new Set();
    const ordered = [];
    const all = this._state.bridgeChains.length
      ? this._state.bridgeChains
      : this._state.chains.length
        ? this._state.chains.map((c) => ({ name: c.key, displayName: c.name }))
        : [
            { name: "base", displayName: "Base" },
            { name: "arbitrum", displayName: "Arbitrum One" },
            { name: "ethereum", displayName: "Ethereum" },
            { name: "optimism", displayName: "Optimism" },
            { name: "polygon", displayName: "Polygon" },
            { name: "bsc", displayName: "BNB Smart Chain" },
            { name: "solana", displayName: "Solana" },
          ];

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
    return ordered.map((c) =>
      createEl(doc, "option", { value: c.name, selected: c.name === selected }, [c.displayName || c.name])
    );
  }

  _buildTokenOptionNodes(doc, chainKey, selected) {
    const toks = this._getTokensForChain(chainKey);
    const list = toks.includes(selected) ? toks : [selected, ...toks];
    return list.map((s) =>
      createEl(doc, "option", { value: s, selected: s === selected }, [s])
    );
  }

  _buildQuoteNodes(doc) {
    const s = this._state;
    const kv = (k, vChildren) =>
      createEl(doc, "div", { className: "kv" }, [
        createEl(doc, "span", { className: "kv-k" }, [k]),
        createEl(doc, "span", { className: "kv-v" }, Array.isArray(vChildren) ? vChildren : [vChildren]),
      ]);

    if (s.loadingChains) {
      return [kv("Status", "Loading 59-chain registry…")];
    }
    if (s.loadingQuote) {
      return [kv("Routing", "Comparing live liquidity…")];
    }
    if (s.error) {
      return [
        createEl(doc, "div", { className: "kv" }, [
          createEl(doc, "span", { className: "kv-k" }, ["Quote error"]),
          createEl(doc, "span", { className: "kv-v", style: "color:var(--bad)" }, [s.error]),
        ]),
      ];
    }
    if (!s.quote) {
      return [kv("Route", "Enter an amount to quote")];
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

    const nodes = [
      kv("Best Route", [
        createEl(doc, "span", { className: "badge" }, [rail]),
        compared > 1 ? ` (${compared} compared)` : "",
      ]),
    ];
    if (eta) nodes.push(kv("Est. Time", eta));
    if (gasStr) nodes.push(kv("Est. Gas", gasStr));
    if (impact) nodes.push(kv("Price Impact", impact));
    const feeText = `${fee.percent}${fee.netBps && fee.netBps !== fee.bps ? ` (${fee.netBps} bps net)` : ""}${fee.verified ? " · Verified" : ""}`;
    nodes.push(kv("Integrator Fee", feeText));
    return nodes;
  }

  _updateQuoteDom() {
    if (!this.shadowRoot) return;
    const doc = this._getDocument();
    if (!doc) return;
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
      clearChildren(quoteBox);
      for (const n of this._buildQuoteNodes(doc)) {
        quoteBox.appendChild(n);
      }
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
        clearChildren(statusEl);
        statusEl.appendChild(doc.createTextNode(String(s.status)));
        if (s.lastTxUrl) {
          statusEl.appendChild(doc.createTextNode(" · "));
          statusEl.appendChild(
            createEl(
              doc,
              "a",
              { href: s.lastTxUrl, target: "_blank", rel: "noopener noreferrer" },
              ["View Explorer"]
            )
          );
        }
      } else {
        statusEl.style.display = "none";
      }
    }
  }

  _render() {
    if (!this.shadowRoot) return;
    const doc = this._getDocument();
    if (!doc) return;
    const s = this._state;
    const isBridge = s.mode === "bridge";
    const walletLabel = s.walletAddress ? shortenAddress(s.walletAddress) : "Connect Wallet";

    const styleEl = createEl(doc, "style", null, [WIDGET_STYLES]);

    const headerEl = createEl(doc, "div", { className: "header" }, [
      createEl(doc, "div", null, [
        createEl(doc, "div", { className: "brand" }, [
          createEl(doc, "span", { className: "brand-dot" }),
          "AgentRoute Swap",
        ]),
        createEl(doc, "div", { className: "brand-sub" }, ["10 rails · 59 chains · Non-custodial"]),
      ]),
      createEl(
        doc,
        "button",
        {
          type: "button",
          id: "wallet-btn",
          className: `wallet-btn${s.walletAddress ? " connected" : ""}`,
        },
        [walletLabel]
      ),
    ]);

    const tabsEl = createEl(doc, "div", { className: "tabs", role: "tablist" }, [
      createEl(
        doc,
        "button",
        {
          type: "button",
          role: "tab",
          "aria-selected": String(!isBridge),
          className: `tab${!isBridge ? " active" : ""}`,
          "data-mode": "swap",
        },
        ["Swap"]
      ),
      createEl(
        doc,
        "button",
        {
          type: "button",
          role: "tab",
          "aria-selected": String(isBridge),
          className: `tab${isBridge ? " active" : ""}`,
          "data-mode": "bridge",
        },
        ["Bridge (59 Chains)"]
      ),
    ]);

    const presetsBarEl =
      Array.isArray(s.showPresets) && s.showPresets.length > 0
        ? createEl(
            doc,
            "div",
            { className: "presets-bar", role: "group", "aria-label": "Corridor presets" },
            s.showPresets
              .map((key) => SWAP_WIDGET_PRESETS[key])
              .filter(Boolean)
              .map((p) =>
                createEl(
                  doc,
                  "button",
                  {
                    type: "button",
                    className: `preset-chip${s.activePreset === p.id ? " active" : ""}`,
                    "data-preset": p.id,
                    "aria-pressed": String(s.activePreset === p.id),
                    title: p.description,
                  },
                  [p.shortLabel]
                )
              )
          )
        : null;

    const fromPanelEl = createEl(doc, "div", { className: "panel" }, [
      createEl(doc, "div", { className: "panel-label" }, [
        createEl(doc, "span", null, [isBridge ? "From Chain & Token" : "Pay"]),
        createEl(doc, "span", null, [`Slippage ${(s.slippageBps / 100).toFixed(2)}%`]),
      ]),
      createEl(doc, "div", { className: "row" }, [
        createEl(
          doc,
          "select",
          { id: "chain-in", "aria-label": "Origin chain" },
          this._buildChainOptionNodes(doc, s.chain, isBridge)
        ),
        createEl(
          doc,
          "select",
          { id: "token-in", "aria-label": "Input token" },
          this._buildTokenOptionNodes(doc, s.chain, s.tokenIn)
        ),
      ]),
      createEl(doc, "input", {
        id: "amount-in",
        className: "amount-input",
        type: "number",
        step: "any",
        min: "0",
        inputmode: "decimal",
        value: s.amount,
        placeholder: "0.00",
        "aria-label": "Input amount",
      }),
    ]);

    const flipWrapEl = createEl(doc, "div", { className: "flip-wrap" }, [
      createEl(
        doc,
        "button",
        { type: "button", id: "flip-btn", className: "flip-btn", title: "Flip pair", "aria-label": "Flip tokens" },
        ["⇅"]
      ),
    ]);

    const toRowChildren = [];
    if (isBridge) {
      toRowChildren.push(
        createEl(
          doc,
          "select",
          { id: "chain-out", "aria-label": "Destination chain" },
          this._buildChainOptionNodes(doc, s.toChain, true)
        )
      );
    }
    toRowChildren.push(
      createEl(
        doc,
        "select",
        { id: "token-out", "aria-label": "Output token" },
        this._buildTokenOptionNodes(doc, isBridge ? s.toChain : s.chain, s.tokenOut)
      )
    );

    const toPanelEl = createEl(doc, "div", { className: "panel" }, [
      createEl(doc, "div", { className: "panel-label" }, [
        createEl(doc, "span", null, [isBridge ? "To Chain & Token" : "Receive (Estimated)"]),
      ]),
      createEl(doc, "div", { className: isBridge ? "row" : "row-single", style: "margin-bottom:8px;" }, toRowChildren),
      createEl(doc, "div", { id: "out-val", className: "output-val" }, ["—"]),
      createEl(doc, "div", { id: "out-sub", className: "output-sub" }),
    ]);

    const quoteBoxEl = createEl(doc, "div", { id: "quote-box", className: "quote-box" }, this._buildQuoteNodes(doc));
    const ctaBtnEl = createEl(doc, "button", { type: "button", id: "cta-btn", className: "cta" }, ["Connect Wallet"]);
    const statusBoxEl = createEl(doc, "div", { id: "status-box", className: "status", style: "display:none;" });
    const feeNoteEl = createEl(doc, "div", { className: "fee-note" }, [
      createEl(doc, "span", null, ["Fee: 20–40 bps net on-chain only when signed. Quotes free."]),
      createEl(
        doc,
        "a",
        { href: this._client.apiBase, target: "_blank", rel: "noopener noreferrer" },
        ["AgentRoute"]
      ),
    ]);

    const cardEl = createEl(doc, "div", { className: "card", part: "card" }, [
      headerEl,
      tabsEl,
      presetsBarEl,
      fromPanelEl,
      flipWrapEl,
      toPanelEl,
      quoteBoxEl,
      ctaBtnEl,
      statusBoxEl,
      feeNoteEl,
    ]);

    clearChildren(this.shadowRoot);
    this.shadowRoot.appendChild(styleEl);
    this.shadowRoot.appendChild(cardEl);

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
          this._state.activePreset = null;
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

    root.querySelectorAll(".preset-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const presetKey = chip.getAttribute("data-preset");
        if (presetKey) {
          this.applyPreset(presetKey);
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
