import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Bell, Bot, CandlestickChart,
  Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Cloud, Database, Gauge,
  GitBranch, KeyRound, LineChart, Loader2, LockKeyhole, Newspaper, RefreshCw,
  Save, Server, Settings2, ShieldCheck, Signal, Sparkles, TerminalSquare, Wallet,
  Wifi, WifiOff, XCircle, Zap
} from "lucide-react";
import PriceChart from "./components/PriceChart.jsx";
import { api, getAdminToken, setAdminToken } from "./lib/api.js";
import { computeDashboardIndicators, formatMoney, formatNumber, stableJson } from "./lib/indicators.js";

const FREQUENCIES = ["30s", "1m", "2m", "3m", "5m", "15m"];
const TIMEFRAMES = ["1m", "3m", "5m", "15m", "1h", "4h", "1d"];
const PAIRS = ["B-BTC_USDT", "B-ETH_USDT", "B-XAU_USDT", "B-CL_USDT"];
const NAV = ["Overview", "Markets", "AI & Risk", "Execution", "History", "System"];

function clone(value) { return value ? JSON.parse(JSON.stringify(value)) : value; }
function withoutVersion(value) { const next = clone(value || {}); delete next._version; return next; }
function updatePath(source, path, value) {
  const next = clone(source || {});
  let target = next;
  const parts = path.split(".");
  for (const part of parts.slice(0, -1)) target = target[part] ||= {};
  target[parts.at(-1)] = value;
  return next;
}
function formatTime(value, timezone = "Asia/Kolkata") {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-IN", { timeZone: timezone, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(date);
}
function formatDate(value, timezone = "Asia/Kolkata") {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-IN", { timeZone: timezone, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
}
function getFloatingPnl(positions) {
  if (!Array.isArray(positions)) return null;
  return positions.reduce((sum, position) => sum + Number(position.unrealized_pnl ?? position.pnl ?? position.floating_pnl ?? 0), 0);
}
function walletSummary(wallets) {
  const rows = Array.isArray(wallets) ? wallets : wallets ? [wallets] : [];
  if (!rows.length) return null;
  return rows.map(row => ({
    currency: row.margin_currency_short_name || row.currency_short_name || row.currency || "INR",
    balance: row.balance ?? row.total_balance ?? row.wallet_balance,
    available: row.available_balance ?? row.available_margin ?? row.balance,
    locked: row.locked_balance ?? row.locked ?? row.cross_order_margin,
    raw: row
  }));
}
function spotRows(data) {
  if (!Array.isArray(data)) return [];
  return data.slice(0, 12).map(row => ({
    currency: row.currency_short_name || row.currency || row.asset || "—",
    balance: row.balance ?? row.total_balance ?? row.available_balance ?? "—",
    available: row.available_balance ?? row.balance ?? "—",
    locked: row.locked_balance ?? row.locked ?? "—"
  }));
}
function orderBookRows(book, key) {
  const raw = book?.[key] || book?.data?.[key] || [];
  if (Array.isArray(raw)) return raw.slice(0, 8).map(item => Array.isArray(item) ? { price: item[0], quantity: item[1] } : { price: item.price ?? item.p, quantity: item.quantity ?? item.qty ?? item.q });
  if (raw && typeof raw === "object") return Object.entries(raw).slice(0, 8).map(([price, quantity]) => ({ price, quantity }));
  return [];
}
function Toggle({ checked, onChange, disabled = false }) {
  return <button type="button" className={`toggle ${checked ? "is-on" : ""}`} onClick={() => !disabled && onChange(!checked)} disabled={disabled} aria-pressed={checked}><span /></button>;
}
function StatusPill({ state, children }) {
  const tone = state === "ok" || state === "connected" || state === "passed" ? "success" : state === "warn" || state === "connecting" || state === "pending" ? "warning" : state === "off" ? "muted" : "danger";
  return <span className={`status-pill ${tone}`}><i />{children}</span>;
}
function SectionTitle({ eyebrow, title, right }) {
  return <div className="section-title"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div>{right}</div>;
}
function Metric({ label, value, sub, icon: Icon, tone = "default" }) {
  return <div className={`metric-card ${tone}`}><div className="metric-top"><span>{label}</span>{Icon && <Icon size={16} />}</div><strong>{value ?? "—"}</strong>{sub && <small>{sub}</small>}</div>;
}
function SelectField({ label, value, onChange, options, disabled = false }) {
  return <label className="field"><span>{label}</span><select value={value ?? ""} onChange={e => onChange(e.target.value)} disabled={disabled}>{options.map(item => typeof item === "string" ? <option key={item} value={item}>{item}</option> : <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>;
}
function NumberField({ label, value, onChange, suffix, min, max, step = "any", disabled = false, help }) {
  return <label className="field"><span>{label}</span><div className="number-input"><input type="number" value={value ?? ""} min={min} max={max} step={step} onChange={e => onChange(e.target.value === "" ? "" : Number(e.target.value))} disabled={disabled} />{suffix && <em>{suffix}</em>}</div>{help && <small className="field-help">{help}</small>}</label>;
}

export default function App() {
  const chartRef = useRef(null);
  const [activeNav, setActiveNav] = useState("Overview");
  const [settings, setSettings] = useState(null);
  const [draft, setDraft] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [account, setAccount] = useState(null);
  const [accountError, setAccountError] = useState(null);
  const [candles, setCandles] = useState([]);
  const [orderBook, setOrderBook] = useState(null);
  const [news, setNews] = useState(null);
  const [tradePage, setTradePage] = useState(1);
  const [tradeHistory, setTradeHistory] = useState(null);
  const [apiLogs, setApiLogs] = useState(null);
  const [latestAnalysis, setLatestAnalysis] = useState(null);
  const [marketStatus, setMarketStatus] = useState("connecting");
  const [livePrice, setLivePrice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshingAccount, setRefreshingAccount] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState(null);
  const [selectedTimeframe, setSelectedTimeframe] = useState("1m");
  const [adminTokenDraft, setAdminTokenDraft] = useState(getAdminToken());
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [confirmedLive, setConfirmedLive] = useState(false);
  const [orderForm, setOrderForm] = useState({ direction: "LONG", orderType: "market_order", quantity: "", marginAmount: "", leverage: 10, limitPrice: "", stopLossRoePct: -20, takeProfitRoePct: 40, reason: "Manual dashboard order" });
  const [now, setNow] = useState(Date.now());

  const settingsDirty = useMemo(() => settings && draft && stableJson(withoutVersion(settings)) !== stableJson(withoutVersion(draft)), [settings, draft]);
  const indicators = useMemo(() => computeDashboardIndicators(candles), [candles]);
  const primaryPair = draft?.primaryPair || settings?.primaryPair || "B-BTC_USDT";
  const timezone = draft?.timezone || settings?.timezone || "Asia/Kolkata";
  const spot = spotRows(account?.spotBalances);
  const futures = walletSummary(account?.futuresWallets);
  const floatingPnl = getFloatingPnl(account?.positions);
  const liveExecutionGate = Boolean(dashboard?.execution?.serverLiveEnabled && dashboard?.execution?.liveAckConfigured);
  const authHealthy = Boolean(account?.connected);

  const loadSettings = useCallback(async () => {
    const response = await api("/settings");
    setSettings(response.data);
    setDraft(clone(response.data));
  }, []);

  const loadDashboard = useCallback(async () => {
    const response = await api("/dashboard");
    setDashboard(response.data);
    if (response.data?.latestAnalysis) setLatestAnalysis(response.data.latestAnalysis);
    if (response.data?.marketStream?.status) setMarketStatus(response.data.marketStream.status);
  }, []);

  const loadCandles = useCallback(async (pair = primaryPair, timeframe = selectedTimeframe) => {
    try {
      const response = await api(`/market/candles?pair=${encodeURIComponent(pair)}&timeframe=${encodeURIComponent(timeframe)}&limit=300`);
      setCandles(response.data || []);
      if (response.data?.length) setLivePrice(Number(response.data.at(-1).close));
    } catch (error) {
      setActionMessage({ type: "error", text: `Market candles: ${error.message}` });
    }
  }, [primaryPair, selectedTimeframe]);

  const loadOrderBook = useCallback(async (pair = primaryPair) => {
    try {
      const response = await api(`/market/orderbook?pair=${encodeURIComponent(pair)}&depth=50`);
      setOrderBook(response.data);
    } catch (error) {
      setOrderBook(null);
    }
  }, [primaryPair]);

  const loadNews = useCallback(async () => {
    try { setNews((await api("/news/calendar")).data); }
    catch (error) { setNews({ stale: true, error: error.message, data: [] }); }
  }, []);

  const loadAccount = useCallback(async () => {
    setRefreshingAccount(true);
    try {
      const response = await api(`/account/overview?marginCurrency=${encodeURIComponent(draft?.marginCurrency || settings?.marginCurrency || "INR")}`);
      setAccount(response.data);
      setAccountError(response.data?.connected ? null : Object.entries(response.data?.errors || {}).filter(([,v]) => v).map(([k,v]) => `${k}: ${v}`).join(" | ") || "One or more private account endpoints failed");
    } catch (error) {
      setAccountError(error.message);
    } finally { setRefreshingAccount(false); }
  }, [draft?.marginCurrency, settings?.marginCurrency]);

  const loadTradeHistory = useCallback(async (page = tradePage) => {
    try { setTradeHistory((await api(`/trades?page=${page}&limit=10`)).data); }
    catch { setTradeHistory(null); }
  }, [tradePage]);

  const loadApiLogs = useCallback(async () => {
    try { setApiLogs((await api("/logs?page=1&limit=12")).data); }
    catch { setApiLogs(null); }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([loadSettings(), loadDashboard(), loadCandles(), loadOrderBook(), loadNews(), loadAccount(), loadTradeHistory(1), loadApiLogs()]);
    const failed = results.filter(result => result.status === "rejected");
    if (failed.length) setActionMessage({ type: "warning", text: `${failed.length} dashboard request(s) could not be refreshed. Check API status panels.` });
    setLoading(false);
  }, [loadSettings, loadDashboard, loadCandles, loadOrderBook, loadNews, loadAccount, loadTradeHistory, loadApiLogs]);

  useEffect(() => { refreshAll(); }, []); // intentional initial load
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => { loadCandles(primaryPair, selectedTimeframe); }, [primaryPair, selectedTimeframe]);
  useEffect(() => { loadOrderBook(primaryPair); }, [primaryPair]);
  useEffect(() => { loadTradeHistory(tradePage); }, [tradePage]);

  // Socket.IO drives market events; REST requests are only used for initial snapshots and recovery.
  useEffect(() => {
    const socket = io({ transports: ["websocket", "polling"], reconnection: true, reconnectionDelayMax: 15000 });
    socket.on("connect", () => setMarketStatus("connected"));
    socket.on("disconnect", () => setMarketStatus("disconnected"));
    socket.on("connect_error", () => setMarketStatus("error"));
    socket.on("market:status", status => setMarketStatus(status?.status || "unknown"));
    socket.on("market:prices", payload => {
      const data = payload?.data || payload;
      const prices = data?.prices || data;
      const direct = prices?.[primaryPair];
      const candidate = typeof direct === "number" ? direct : Number(direct?.price || direct?.last_price || direct?.p || direct?.lastPrice);
      if (Number.isFinite(candidate) && candidate > 0) setLivePrice(candidate);
    });
    socket.on("market:candle", payload => {
      const data = payload?.data || payload;
      const pair = data?.pair || data?.s || data?.symbol;
      const tf = data?.interval || data?.resolution || data?.timeframe || data?.i;
      if (pair && pair !== primaryPair) return;
      const timeframeAliases = { "1": "1m", "3": "3m", "5": "5m", "15": "15m", "60": "1h", "240": "4h", "1D": "1d" };
      const normalizedTf = timeframeAliases[tf] || tf;
      const c = data?.candle || data;
      const time = Number(c.time ?? c.t ?? c.open_time);
      const next = { time: time > 1e12 ? Math.floor(time / 1000) : time, open: Number(c.open ?? c.o), high: Number(c.high ?? c.h), low: Number(c.low ?? c.l), close: Number(c.close ?? c.c), volume: Number(c.volume ?? c.v ?? 0) };
      if (normalizedTf === selectedTimeframe && Number.isFinite(next.time) && [next.open,next.high,next.low,next.close].every(Number.isFinite)) {
        setCandles(previous => {
          const rows = [...previous];
          const idx = rows.findIndex(row => row.time === next.time);
          if (idx >= 0) rows[idx] = { ...rows[idx], ...next };
          else rows.push(next);
          return rows.sort((a,b) => a.time - b.time).slice(-300);
        });
        setLivePrice(next.close);
      }
    });
    socket.on("market:orderbook", payload => setOrderBook(payload?.data || payload));
    socket.on("ai:analysis-result", result => { setLatestAnalysis(result); loadDashboard(); loadApiLogs(); });
    socket.on("ai:analysis-status", status => setDashboard(current => ({ ...(current || {}), aiStatus: status })));
    return () => socket.disconnect();
  }, [primaryPair, selectedTimeframe, loadDashboard, loadApiLogs]);

  // Reconcile with REST snapshots periodically; account endpoints are intentionally not polled every few milliseconds.
  useEffect(() => {
    const marketTimer = setInterval(() => { loadCandles(); loadOrderBook(); }, 45_000);
    const accountTimer = setInterval(() => { loadAccount(); loadNews(); loadDashboard(); loadApiLogs(); loadTradeHistory(); }, 60_000);
    return () => { clearInterval(marketTimer); clearInterval(accountTimer); };
  }, [loadCandles, loadOrderBook, loadAccount, loadNews, loadDashboard, loadApiLogs, loadTradeHistory]);

  const updateSetting = (path, value) => setDraft(current => updatePath(current, path, value));

  const saveSettings = async () => {
    if (!settingsDirty || !draft) return;
    setSaving(true);
    try {
      const payload = withoutVersion(draft);
      const response = await api("/settings", { method: "PUT", body: JSON.stringify(payload) });
      setSettings(response.settings || response.data?.settings || response.settings);
      setDraft(clone(response.settings || response.data?.settings || response.settings));
      setActionMessage({ type: "success", text: `Settings saved to MongoDB snapshot v${(response.settings || response.data?.settings)?._version || "latest"}.` });
      await loadDashboard();
    } catch (error) {
      if (error.status === 401 || error.status === 503) setActionMessage({ type: "error", text: `Settings not saved: ${error.message}. Configure the dashboard admin token if required.` });
      else setActionMessage({ type: "error", text: `Settings save failed: ${error.message}` });
    } finally { setSaving(false); }
  };

  const saveToken = () => {
    setAdminToken(adminTokenDraft);
    setShowTokenInput(false);
    setActionMessage({ type: "success", text: "Dashboard admin token saved in this browser session only." });
  };

  const runIntegrationVerification = async () => {
    setAnalyzing(true);
    try {
      const response = await api("/diagnostics/integrations", { method: "POST", body: JSON.stringify({}) });
      const checks = response.data || {};
      const summary = Object.entries(checks).map(([name, result]) => `${name}: ${result.status}`).join(" · ");
      setActionMessage({ type: response.success ? "success" : "warning", text: `VPS integration verification: ${summary}. Details are in API logs.` });
      await Promise.all([loadDashboard(), loadApiLogs(), loadAccount()]);
    } catch (error) {
      setActionMessage({ type: "error", text: `Integration verification failed: ${error.message}` });
    } finally { setAnalyzing(false); }
  };

  const runAiAnalysis = async () => {
    setAnalyzing(true);
    setActionMessage(null);
    try {
      const chartImageDataUrl = chartRef.current?.takeScreenshotDataUrl?.() || null;
      const response = await api("/ai/analyze", {
        method: "POST",
        body: JSON.stringify({ pair: primaryPair, chartImageDataUrl })
      });
      setLatestAnalysis(response.data);
      setActionMessage({ type: "success", text: `DeepSeek returned ${response.data?.decision?.action || "a result"}. Review the analysis; this does not submit an order.` });
      await Promise.all([loadDashboard(), loadApiLogs()]);
    } catch (error) {
      setActionMessage({ type: "error", text: `AI analysis failed: ${error.message}` });
    } finally { setAnalyzing(false); }
  };

  const refreshAccount = async () => {
    await loadAccount();
    await loadApiLogs();
  };

  const submitOrder = async event => {
    event.preventDefault();
    if (!confirmedLive) {
      setActionMessage({ type: "error", text: "Tick the explicit live-order confirmation before sending any order." });
      return;
    }
    setOrderBusy(true);
    try {
      const payload = {
        pair: primaryPair,
        direction: orderForm.direction,
        orderType: orderForm.orderType,
        quantity: Number(orderForm.quantity),
        marginAmount: Number(orderForm.marginAmount),
        leverage: Number(orderForm.leverage),
        limitPrice: orderForm.orderType === "limit_order" ? Number(orderForm.limitPrice) : undefined,
        entryPrice: orderForm.orderType === "limit_order" ? Number(orderForm.limitPrice) : undefined,
        stopLossRoePct: Number(orderForm.stopLossRoePct),
        takeProfitRoePct: Number(orderForm.takeProfitRoePct),
        reason: orderForm.reason,
        confirmLive: true
      };
      const result = await api("/trades/execute", { method: "POST", body: JSON.stringify(payload) });
      setActionMessage({ type: "success", text: `Exchange accepted ${result.data?.trade?.outcome || "order"}. TP/SL status: ${result.data?.trade?.tpslStatus || "check position"}. Verify it in CoinDCX immediately.` });
      setConfirmedLive(false);
      await Promise.all([loadTradeHistory(1), loadApiLogs(), loadAccount(), loadDashboard()]);
    } catch (error) {
      setActionMessage({ type: "error", text: `Order not submitted or not confirmed: ${error.message}` });
      await loadApiLogs();
    } finally { setOrderBusy(false); }
  };

  const reconcileTpsl = async () => {
    try {
      const response = await api("/trades/reconcile", { method: "POST", body: JSON.stringify({}) });
      setActionMessage({ type: "success", text: `TP/SL reconciliation checked ${response.data?.checked || 0} pending trade(s).` });
      await Promise.all([loadTradeHistory(), loadApiLogs()]);
    } catch (error) { setActionMessage({ type: "error", text: `Reconciliation failed: ${error.message}` }); }
  };

  const accountConnectionState = account?.connected ? "connected" : account ? "error" : "pending";
  const aiDecision = latestAnalysis?.decision || dashboard?.latestAnalysis?.decision;
  const lastAnalysisAt = latestAnalysis?.createdAt || latestAnalysis?.inputSummary?.generatedAt || dashboard?.latestAnalysis?.createdAt;
  const frequencyMs = (value) => { const match = /^(\d+)(s|m)$/.exec(value || "5m"); return Number(match[1]) * (match[2] === "s" ? 1000 : 60_000); };
  const intervalMs = frequencyMs(draft?.analysisFrequency || "5m");
  const nextBoundary = Math.floor(now / intervalMs + 1) * intervalMs + 250;
  const cooldown = Math.max(0, Math.ceil((nextBoundary - now) / 1000));
  const staleNews = Boolean(news?.stale || news?.error);
  const orderRows = orderBookRows(orderBook, "bids");
  const askRows = orderBookRows(orderBook, "asks");

  if (loading && !settings) return <div className="loading-screen"><Loader2 className="spin" size={28} /><span>Loading DCX AI Bot-1 control plane…</span></div>;

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><CandlestickChart size={19} /></div><div><strong>DCX AI BOT-1</strong><span>MASTER TRADER CONTROL</span></div></div>
      <div className="topbar-center"><StatusPill state={marketStatus === "connected" ? "connected" : marketStatus === "connecting" ? "pending" : "error"}>Market stream {marketStatus}</StatusPill><StatusPill state={accountConnectionState}>Private account {account?.connected ? "connected" : account ? "401 / unavailable" : "checking"}</StatusPill></div>
      <div className="topbar-actions"><span className="clock"><Clock3 size={14} />{new Intl.DateTimeFormat("en-IN", { timeZone: timezone, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now)}</span><button className="icon-button" onClick={() => setShowTokenInput(v => !v)} title="Dashboard admin token"><KeyRound size={17} /></button><button className="icon-button" onClick={refreshAll} title="Refresh dashboard"><RefreshCw size={17} /></button></div>
    </header>

    {showTokenInput && <div className="token-popover"><div className="token-popover-head"><strong>Dashboard admin token</strong><button className="icon-button" onClick={() => setShowTokenInput(false)}><XCircle size={16}/></button></div><input type="password" value={adminTokenDraft} onChange={e => setAdminTokenDraft(e.target.value)} placeholder="DASHBOARD_ADMIN_TOKEN"/><div className="token-popover-foot"><small>Stored in this browser session only; never put it in the frontend build.</small><button className="button primary small" onClick={saveToken}>Save token</button></div></div>}

    <aside className="sidebar">
      <div className="side-caption">WORKSPACE</div>
      {NAV.map((item, index) => <button key={item} className={`nav-item ${activeNav === item ? "active" : ""}`} onClick={() => setActiveNav(item)}><span className="nav-index">0{index + 1}</span>{item}</button>)}
      <div className="sidebar-bottom"><div className="env-dot"><i />{import.meta.env.DEV ? "LOCAL DEVELOPMENT" : "VPS / PRODUCTION"}</div><small>Socket updates • REST snapshots</small></div>
    </aside>

    <main className="main-content">
      <div className="page-heading"><div><div className="eyebrow">COINDCX × DEEPSEEK / CONTROL PLANE</div><h1>{activeNav === "Overview" ? "Trading overview" : activeNav}</h1><p>Live market events, AI analysis, account reconciliation and guarded execution.</p></div><div className="heading-actions"><button className="button ghost" onClick={runIntegrationVerification} disabled={analyzing}><ShieldCheck size={15}/>{analyzing ? "Checking…" : "Verify integrations"}</button><button className="button ghost" onClick={refreshAll}><RefreshCw size={15}/>Refresh</button>{settingsDirty && <button className="button save-button" onClick={saveSettings} disabled={saving}><Save size={15}/>{saving ? "Saving…" : "Save changes"}<span className="dirty-dot" /></button>}</div></div>

      {actionMessage && <div className={`notice ${actionMessage.type}`}><span>{actionMessage.type === "success" ? <CheckCircle2 size={17}/> : <AlertTriangle size={17}/>}</span><div>{actionMessage.text}</div><button onClick={() => setActionMessage(null)}><XCircle size={16}/></button></div>}
      {settingsDirty && <div className="unsaved-banner"><span className="unsaved-dot"/>You have unsaved dashboard changes. They are not active until you press Save changes.</div>}

      <section className="metrics-grid">
        <Metric label="Futures wallet" value={futures?.[0]?.balance == null ? "—" : formatNumber(futures[0].balance, 4)} sub={futures?.[0]?.currency || draft?.marginCurrency || "INR"} icon={Wallet} />
        <Metric label="Spot assets" value={spot.length ? `${spot.length} assets` : "—"} sub={accountError ? "Private balance endpoint unavailable" : "CoinDCX REST snapshot"} icon={Database} />
        <Metric label="Floating PnL" value={floatingPnl == null ? "—" : formatMoney(floatingPnl, "INR")} sub={account?.positions?.length ? `${account.positions.length} position record(s)` : "Private positions not synced"} icon={Activity} tone={floatingPnl > 0 ? "positive" : floatingPnl < 0 ? "negative" : "default"} />
        <Metric label="Live price" value={livePrice == null ? "—" : formatNumber(livePrice, 4)} sub={primaryPair} icon={LineChart} />
        <Metric label="Break-even trigger" value={`+${draft?.breakEvenRoePct ?? 3}% ROE`} sub="On isolated margin" icon={ShieldCheck} />
      </section>

      <section className="control-grid">
        <article className="panel bot-panel">
          <SectionTitle eyebrow="BOT CONTROL" title="Master switches" right={<StatusPill state={draft?.masterBotEnabled ? "success" : "off"}>{draft?.masterBotEnabled ? "MASTER ON" : "MASTER OFF"}</StatusPill>} />
          <div className="switch-row"><div className="switch-copy"><Bot size={17}/><div><strong>Master Bot</strong><small>Enables scheduled analysis orchestration. Does not arm live orders.</small></div></div><Toggle checked={Boolean(draft?.masterBotEnabled)} onChange={value => updateSetting("masterBotEnabled", value)} /></div>
          <div className="switch-row"><div className="switch-copy"><Sparkles size={17}/><div><strong>DeepSeek analysis</strong><small>AI calls run only when Master Bot and this switch are ON.</small></div></div><Toggle checked={Boolean(draft?.deepseekEnabled)} onChange={value => updateSetting("deepseekEnabled", value)} /></div>
          <div className="switch-row"><div className="switch-copy"><Newspaper size={17}/><div><strong>News blackout protection</strong><small>Block entries 5 minutes before/after matching high-impact events.</small></div></div><Toggle checked={Boolean(draft?.newsBlackoutEnabled)} onChange={value => updateSetting("newsBlackoutEnabled", value)} /></div>
          <div className="switch-row"><div className="switch-copy"><LockKeyhole size={17}/><div><strong>Live execution server gate</strong><small>Must be enabled in VPS .env, dashboard settings and confirmed per order.</small></div></div><StatusPill state={liveExecutionGate && draft?.liveTradingEnabled ? "success" : "off"}>{liveExecutionGate && draft?.liveTradingEnabled ? "ARMED" : "DISARMED"}</StatusPill></div>
          <div className="switch-row disabled-row"><div className="switch-copy"><Zap size={17}/><div><strong>Autonomous AI order dispatch</strong><small>Not armed in this starter. AI decisions are logged; no signal is auto-submitted.</small></div></div><StatusPill state="off">NOT WIRED</StatusPill></div>
          <div className="control-footer"><div><span className="eyebrow">AI CALL COOLDOWN</span><strong className="cooldown-value">{String(Math.floor(cooldown / 60)).padStart(2,"0")}:{String(cooldown % 60).padStart(2,"0")}</strong></div><div className="align-right"><span className="eyebrow">NEXT UTC BOUNDARY</span><strong>{new Date(nextBoundary).toISOString().slice(11,19)} UTC</strong></div></div>
        </article>

        <article className="panel ai-panel">
          <SectionTitle eyebrow="DEEPSEEK SCHEDULER" title="Call frequency" right={<span className="mini-label">DEFAULT 5 MIN</span>} />
          <div className="frequency-grid">{FREQUENCIES.map(value => <button key={value} className={`frequency-button ${draft?.analysisFrequency === value ? "selected" : ""}`} onClick={() => updateSetting("analysisFrequency", value)}>{value}</button>)}</div>
          <div className="field-row"><SelectField label="Analysis candle timeframe" value={draft?.analysisTimeframe || "1m"} onChange={v => updateSetting("analysisTimeframe", v)} options={TIMEFRAMES} /><SelectField label="Primary pair" value={primaryPair} onChange={v => updateSetting("primaryPair", v)} options={[...new Set([primaryPair, ...PAIRS])]} /></div>
          <div className="call-note"><Clock3 size={15}/><span>Scheduler aligns to UTC interval boundaries (+250ms). 30s checks run at half-minute boundaries; the analysis payload includes completed candles and latest market context.</span></div>
          <div className="last-call-row"><span>Last AI decision</span><strong className={`decision-text ${aiDecision?.action === "HOLD" ? "hold" : "trade"}`}>{aiDecision?.action || "NO ANALYSIS YET"}</strong></div>
          <div className="last-call-row"><span>DeepSeek model</span><strong>{dashboard?.latestAnalysis?.model || "deepseek-flash"}</strong></div>
          <button className="button primary full" onClick={runAiAnalysis} disabled={analyzing || !draft?.deepseekEnabled}><Sparkles size={16}/>{analyzing ? "Analyzing candle snapshot…" : "Run one analysis now"}</button>
          <small className="muted-note">Manual analysis uses real CoinDCX candle data and consumes a DeepSeek API call. It never places an order.</small>
        </article>
      </section>

      <section className="market-layout">
        <article className="panel chart-panel">
          <SectionTitle eyebrow="MARKET STRUCTURE" title={`${primaryPair} · Futures`} right={<div className="chart-status"><StatusPill state={marketStatus === "connected" ? "connected" : "pending"}>{marketStatus}</StatusPill><span>{livePrice == null ? "Waiting for price" : formatNumber(livePrice, 4)}</span></div>} />
          <div className="timeframe-tabs">{TIMEFRAMES.map(tf => <button key={tf} className={selectedTimeframe === tf ? "active" : ""} onClick={() => setSelectedTimeframe(tf)}>{tf}</button>)}</div>
          <PriceChart ref={chartRef} candles={candles} />
          <div className="indicator-strip">
            <div><span>EMA 12</span><strong>{formatNumber(indicators.ema12, 4)}</strong></div><div><span>EMA 200</span><strong>{formatNumber(indicators.ema200, 4)}</strong></div><div><span>RSI 14</span><strong>{formatNumber(indicators.rsi, 1)}</strong></div><div><span>ATR 14</span><strong>{formatNumber(indicators.atr, 4)}</strong></div><div><span>ADX 14</span><strong>{formatNumber(indicators.adx, 1)}</strong></div><div><span>VWAP proxy</span><strong>{formatNumber(indicators.vwap, 4)}</strong></div><div><span>Volume ratio</span><strong>{indicators.volumeRatio == null ? "—" : `${formatNumber(indicators.volumeRatio, 2)}×`}</strong></div>
          </div>
          <div className="candle-read"><span className={`read-tag ${indicators.candleBias || "neutral"}`}>{indicators.candleBias || "waiting"} candle</span><span>{indicators.displacement ? "Displacement candidate" : "No displacement confirmation"}</span><span>{indicators.strongBuyCandle ? "Strong buyer candle candidate" : indicators.strongSellCandle ? "Strong seller candle candidate" : "No strong-volume candle confirmation"}</span></div>
          <small className="muted-note">3m bars are aggregated from 1m; 15m from 5m; 4h from 1h. Chart updates are event-driven with 45s REST recovery—not a guaranteed 3–4ms exchange feed.</small>
        </article>

        <article className="panel orderbook-panel">
          <SectionTitle eyebrow="MICROSTRUCTURE" title="Order book" right={<span className="mini-label">DEPTH 50</span>} />
          <div className="book-head"><span>Bid / Buy</span><span>Price</span><span>Qty</span></div>
          <div className="book-list bids">{orderRows.length ? orderRows.map((row,i)=><div key={`b${i}`}><span>Bid</span><strong>{formatNumber(row.price,4)}</strong><span>{formatNumber(row.quantity,4)}</span></div>) : <div className="empty-row">Order book unavailable</div>}</div>
          <div className="book-mid">Last price · {livePrice == null ? "—" : formatNumber(livePrice,4)}</div>
          <div className="book-list asks">{askRows.length ? askRows.map((row,i)=><div key={`a${i}`}><span>Ask</span><strong>{formatNumber(row.price,4)}</strong><span>{formatNumber(row.quantity,4)}</span></div>) : <div className="empty-row">Awaiting asks</div>}</div>
          <div className="book-foot"><span>Live depth stream</span><StatusPill state={marketStatus === "connected" ? "connected" : "pending"}>{marketStatus}</StatusPill></div>
        </article>
      </section>

      <section className="settings-grid">
        <article className="panel">
          <SectionTitle eyebrow="POSITION SIZING" title="Trade settings" right={<span className="mini-label">ISOLATED MARGIN</span>} />
          <div className="settings-fields">
            <NumberField label="Manual margin budget" value={draft?.manualMarginInr ?? 0} onChange={v => updateSetting("manualMarginInr", v)} suffix="INR" min={0} />
            <NumberField label="Default margin allocation" value={draft?.defaultMarginPercent ?? 10} onChange={v => updateSetting("defaultMarginPercent", v)} suffix="%" min={1} max={100} />
            <NumberField label="Requested leverage" value={draft?.leverage ?? 90} onChange={v => updateSetting("leverage", v)} suffix="×" min={1} max={150} help="90× is a request only; instrument/account leverage tiers are checked before order submission." />
            <NumberField label="Break-even trigger" value={draft?.breakEvenRoePct ?? 3} onChange={v => updateSetting("breakEvenRoePct", v)} suffix="% ROE" min={0.1} max={1000} />
            <NumberField label="Stop loss" value={draft?.slRoePct ?? -20} onChange={v => updateSetting("slRoePct", v)} suffix="% ROE" min={-100} max={-0.1} />
            <NumberField label="Take profit" value={draft?.tpRoePct ?? 40} onChange={v => updateSetting("tpRoePct", v)} suffix="% ROE" min={0.1} max={1000} />
          </div>
          <div className="roe-note"><ShieldCheck size={16}/><span>SL/TP values are %ROE on isolated margin. Price conversion is approximate (ROE ÷ leverage) and excludes fees, funding, slippage and exchange-specific margin rules.</span></div>
          <div className="subsection-title">AI confidence tiers</div>
          <div className="tier-grid">
            <div className="tier-card"><span>Standard setup</span><strong>70–84%</strong><small>Margin {draft?.confidenceTiers?.standard?.marginPercent ?? 10}% · Max loss {draft?.confidenceTiers?.standard?.maxStopLossRoePct ?? -20}% ROE</small><NumberField label="Margin %" value={draft?.confidenceTiers?.standard?.marginPercent ?? 10} onChange={v => updateSetting("confidenceTiers.standard.marginPercent", v)} suffix="%" min={1} max={100}/><NumberField label="Max SL ROE" value={draft?.confidenceTiers?.standard?.maxStopLossRoePct ?? -20} onChange={v => updateSetting("confidenceTiers.standard.maxStopLossRoePct", v)} suffix="%" min={-100} max={-0.1}/></div>
            <div className="tier-card high"><span>High-confidence setup</span><strong>85–100%</strong><small>Margin {draft?.confidenceTiers?.high?.marginPercent ?? 25}% · Max loss {draft?.confidenceTiers?.high?.maxStopLossRoePct ?? -10}% ROE</small><NumberField label="Margin %" value={draft?.confidenceTiers?.high?.marginPercent ?? 25} onChange={v => updateSetting("confidenceTiers.high.marginPercent", v)} suffix="%" min={1} max={100}/><NumberField label="Max SL ROE" value={draft?.confidenceTiers?.high?.maxStopLossRoePct ?? -10} onChange={v => updateSetting("confidenceTiers.high.maxStopLossRoePct", v)} suffix="%" min={-100} max={-0.1}/></div>
          </div>
          <small className="muted-note">Confidence is a model score, not a calibrated probability of profit. Under 70% must remain HOLD. TP is proposed by the model but validated by backend limits.</small>
        </article>

        <article className="panel">
          <SectionTitle eyebrow="ASSET UNIVERSE" title="Market basket" />
          <SelectField label="Primary asset" value={primaryPair} onChange={v => updateSetting("primaryPair", v)} options={[...new Set([primaryPair,...PAIRS])]} />
          <div className="subsection-title">Reference assets for correlation</div>
          <div className="asset-chips">{[...new Set([...PAIRS, ...(draft?.referencePairs || [])])].filter(p => p !== primaryPair).map(pair => {
            const selected = (draft?.referencePairs || []).includes(pair);
            return <button key={pair} className={`asset-chip ${selected ? "selected" : ""}`} onClick={() => updateSetting("referencePairs", selected ? draft.referencePairs.filter(p => p !== pair) : [...(draft.referencePairs || []), pair].slice(0,5))}><span>{selected ? "✓" : "+"}</span>{pair}</button>;
          })}</div>
          <div className="settings-fields compact-fields"><SelectField label="Margin currency" value={draft?.marginCurrency || "INR"} onChange={v => updateSetting("marginCurrency", v)} options={["INR","USDT"]}/><SelectField label="Order preference" value={draft?.orderType || "market_order"} onChange={v => updateSetting("orderType", v)} options={[{value:"market_order",label:"Market"},{value:"limit_order",label:"Limit"}]}/></div>
          <div className="subsection-title">Pip target horizon</div>
          <div className="frequency-grid pip-grid">{[100,200,300].map(value => <button key={value} className={`frequency-button ${Number(draft?.targetPips) === value ? "selected" : ""}`} onClick={() => updateSetting("targetPips", value)}>{value} pips</button>)}</div>
          <NumberField label="Pair-specific pip size" value={draft?.pipSize ?? ""} onChange={v => updateSetting("pipSize", v === "" ? null : v)} min={0} help="Leave blank until the instrument's pip convention is confirmed. No generic pip conversion is assumed." />
          <div className="roe-note"><Activity size={16}/><span>One active position/order at a time is enforced. Session goals (Asia 2, New York 1) are targets for planning only—no trades are forced to meet a quota.</span></div>
          <div className="subsection-title">Session policy</div>
          <div className="session-row"><span>Asia · 05:30–14:30 IST</span><strong>Goal 2 / day</strong></div>
          <div className="session-row"><span>New York · 19:00–04:00 IST</span><strong>Goal 1 / day</strong></div>
          <div className="session-row disabled-row"><span>Auto-close at session end</span><StatusPill state="off">Not armed</StatusPill></div>
          <small className="muted-note">Session-end close and trailing/breakeven manager are defined as policies but are not auto-actuated in this starter; they need authenticated private position/order reconciliation and explicit VPS validation.</small>
        </article>
      </section>

      <section className="news-layout">
        <article className="panel news-panel">
          <SectionTitle eyebrow="ECONOMIC EVENTS" title="Forex Factory calendar" right={<div className="news-badges"><StatusPill state={staleNews ? "warning" : "success"}>{staleNews ? "STALE / CHECK SOURCE" : "CACHED FEED"}</StatusPill><span className="mini-label">±{draft?.newsBlackoutBeforeMinutes ?? 5}m / ±{draft?.newsBlackoutAfterMinutes ?? 5}m</span></div>} />
          <div className="news-guard"><div><strong>News trading guard</strong><small>{draft?.newsBlackoutEnabled ? "Entries blocked around matching high-impact USD events" : "News filter disabled; manual review required"}</small></div><Toggle checked={Boolean(draft?.newsBlackoutEnabled)} onChange={value => updateSetting("newsBlackoutEnabled", value)} /></div>
          <div className="news-controls"><NumberField label="Before" value={draft?.newsBlackoutBeforeMinutes ?? 5} onChange={v => updateSetting("newsBlackoutBeforeMinutes", v)} suffix="min" min={0} max={60}/><NumberField label="After" value={draft?.newsBlackoutAfterMinutes ?? 5} onChange={v => updateSetting("newsBlackoutAfterMinutes", v)} suffix="min" min={0} max={60}/><SelectField label="Minimum impact" value={draft?.newsImpactMinimum || "High"} onChange={v => updateSetting("newsImpactMinimum", v)} options={["High","Medium","Low"]}/></div>
          <div className="news-events">{(news?.data || []).slice(0, 8).map((event,index)=><div className="news-event" key={event.eventKey || `${event.title}-${index}`}><span className={`impact-dot ${(event.impact || "").toLowerCase()}`} /><div className="news-event-copy"><strong>{event.title}</strong><small>{event.currency || "—"} · {event.impact || "Unknown"}</small></div><time>{formatDate(event.eventTime, timezone)}</time></div>)}{!(news?.data || []).length && <div className="empty-state">No calendar events loaded. Check feed status or refresh the calendar endpoint.</div>}</div>
          <small className="muted-note">Calendar is a cached third-party weekly JSON feed, not a guaranteed official Forex Factory API. It may be stale or unavailable; when the blackout is ON, new entries fail closed if the feed is stale.</small>
        </article>

        <article className="panel analysis-panel">
          <SectionTitle eyebrow="LATEST MODEL OUTPUT" title="AI decision" right={<button className="button ghost small" onClick={runAiAnalysis} disabled={analyzing}><Sparkles size={14}/>{analyzing ? "Running" : "Analyze"}</button>} />
          <div className="decision-main"><div className={`decision-badge ${(aiDecision?.action || "HOLD").toLowerCase()}`}>{aiDecision?.action || "HOLD"}</div><div><strong>{aiDecision?.setup || "No fresh analysis"}</strong><small>{aiDecision?.confidencePct != null ? `${aiDecision.confidencePct}% model confidence score` : "Waiting for DeepSeek snapshot"}</small></div></div>
          <p className="decision-reason">{aiDecision?.reason || "The model will evaluate candle health, displacement, volume, EMA12/200, RSI, ATR, ADX, VWAP, structure, liquidity sweeps, BOS/CHoCH, FVG/IFVG retests, order-book imbalance, correlation, sessions and news."}</p>
          <div className="evidence-columns"><div><span className="eyebrow">SUPPORTING</span>{(aiDecision?.supportingEvidence || []).slice(0,4).map((item,i)=><small key={i}>+ {item}</small>)}{!(aiDecision?.supportingEvidence || []).length && <small>—</small>}</div><div><span className="eyebrow">CONTRADICTING</span>{(aiDecision?.contradictingEvidence || []).slice(0,4).map((item,i)=><small key={i}>− {item}</small>)}{!(aiDecision?.contradictingEvidence || []).length && <small>—</small>}</div></div>
          <div className="last-call-row"><span>Invalidation</span><strong>{aiDecision?.invalidation || "—"}</strong></div>
          <div className="last-call-row"><span>News risk</span><strong>{aiDecision?.newsRisk || news?.blackout?.reason || "Unknown"}</strong></div>
          <small className="muted-note">AI output is research support, not a promise of 100/200/300-pip performance. The backend never auto-submits this decision in this starter.</small>
        </article>
      </section>

      <section className="execution-grid">
        <article className="panel execution-panel">
          <SectionTitle eyebrow="MANUAL EXECUTION" title="Order ticket" right={<StatusPill state={liveExecutionGate && draft?.liveTradingEnabled ? "warning" : "off"}>{liveExecutionGate && draft?.liveTradingEnabled ? "GATES ARMED" : "DISARMED"}</StatusPill>} />
          <div className="execution-warning"><AlertTriangle size={17}/><span>Real CoinDCX Futures orders only. The server requires both live gates, a dashboard admin token, explicit confirmation, exchange instrument checks and no existing position/open order. Do not enable until the VPS integration verification passes.</span></div>
          <form onSubmit={submitOrder}>
            <div className="direction-switch"><button type="button" className={orderForm.direction === "LONG" ? "long active" : "long"} onClick={() => setOrderForm(v => ({...v,direction:"LONG"}))}>LONG / BUY</button><button type="button" className={orderForm.direction === "SHORT" ? "short active" : "short"} onClick={() => setOrderForm(v => ({...v,direction:"SHORT"}))}>SHORT / SELL</button></div>
            <div className="settings-fields"><SelectField label="Order type" value={orderForm.orderType} onChange={v => setOrderForm(f => ({...f,orderType:v}))} options={[{value:"market_order",label:"Market order"},{value:"limit_order",label:"Limit order"}]}/><NumberField label="Exchange quantity" value={orderForm.quantity} onChange={v=>setOrderForm(f=>({...f,quantity:v}))} min={0.00000001}/><NumberField label="Margin budget (INR)" value={orderForm.marginAmount} onChange={v=>setOrderForm(f=>({...f,marginAmount:v}))} suffix="INR" min={0.01}/><NumberField label="Leverage" value={orderForm.leverage} onChange={v=>setOrderForm(f=>({...f,leverage:v}))} suffix="×" min={1} max={150}/>{orderForm.orderType === "limit_order" && <NumberField label="Limit price" value={orderForm.limitPrice} onChange={v=>setOrderForm(f=>({...f,limitPrice:v}))} min={0.00000001}/>}<NumberField label="Stop loss (%ROE)" value={orderForm.stopLossRoePct} onChange={v=>setOrderForm(f=>({...f,stopLossRoePct:v}))} suffix="%" max={-0.1}/><NumberField label="Take profit (%ROE)" value={orderForm.takeProfitRoePct} onChange={v=>setOrderForm(f=>({...f,takeProfitRoePct:v}))} suffix="%" min={0.1}/></div>
            <label className="field reason-field"><span>Trade reason / setup notes</span><input value={orderForm.reason} onChange={e=>setOrderForm(f=>({...f,reason:e.target.value}))} maxLength={500}/></label>
            <label className="confirm-row"><input type="checkbox" checked={confirmedLive} onChange={e=>setConfirmedLive(e.target.checked)}/><span>I understand this sends a REAL order to CoinDCX, and I have verified the exchange instrument, quantity, margin, leverage and protection values.</span></label>
            <button className="button danger full" type="submit" disabled={orderBusy || !confirmedLive}><Zap size={15}/>{orderBusy ? "Submitting…" : `Submit ${orderForm.orderType === "market_order" ? "market" : "limit"} ${orderForm.direction.toLowerCase()}`}</button>
            <small className="muted-note">Margin budget is recorded for audit; CoinDCX calculates actual margin from contract quantity, leverage and instrument rules. The manual quantity is never inferred from a generic pip/contract multiplier.</small>
          </form>
          <div className="reconcile-row"><span>Pending limit fills / TP-SL attachment</span><button className="button ghost small" onClick={reconcileTpsl}><RefreshCw size={13}/>Reconcile TP/SL</button></div>
        </article>

        <article className="panel account-panel">
          <SectionTitle eyebrow="PRIVATE ACCOUNT SNAPSHOT" title="Balances & positions" right={<button className="icon-button" onClick={refreshAccount} disabled={refreshingAccount}>{refreshingAccount ? <Loader2 className="spin" size={16}/> : <RefreshCw size={16}/>}</button>} />
          <div className="account-connection"><span>CoinDCX private REST</span><StatusPill state={accountConnectionState}>{account?.connected ? "connected" : account ? "authentication / endpoint error" : "not checked"}</StatusPill></div>
          {accountError && <div className="inline-error"><AlertTriangle size={14}/>{accountError}</div>}
          <div className="balance-type-grid"><div><span>Spot</span><strong>{spot.length ? `${spot.length} assets` : "—"}</strong></div><div><span>Futures wallets</span><strong>{futures?.length || "—"}</strong></div><div><span>Options</span><strong>Not exposed</strong></div></div>
          <div className="subsection-title">Spot balance rows</div>
          <div className="table-wrap small-table"><table><thead><tr><th>Asset</th><th>Balance</th><th>Available</th><th>Locked</th></tr></thead><tbody>{spot.length ? spot.map((row,i)=><tr key={`${row.currency}-${i}`}><td>{row.currency}</td><td>{formatNumber(row.balance,6)}</td><td>{formatNumber(row.available,6)}</td><td>{formatNumber(row.locked,6)}</td></tr>) : <tr><td colSpan="4" className="empty-cell">Private Spot data unavailable</td></tr>}</tbody></table></div>
          <div className="subsection-title">Futures wallet rows</div>
          <div className="table-wrap small-table"><table><thead><tr><th>Currency</th><th>Wallet</th><th>Available</th><th>Locked</th></tr></thead><tbody>{futures?.length ? futures.map((row,i)=><tr key={`${row.currency}-${i}`}><td>{row.currency}</td><td>{formatNumber(row.balance,4)}</td><td>{formatNumber(row.available,4)}</td><td>{formatNumber(row.locked,4)}</td></tr>) : <tr><td colSpan="4" className="empty-cell">Private Futures data unavailable</td></tr>}</tbody></table></div>
          <div className="private-foot"><span>Snapshot time</span><strong>{account?.fetchedAt ? formatTime(account.fetchedAt,timezone) : "—"}</strong></div>
        </article>
      </section>

      <section className="panel history-panel">
        <SectionTitle eyebrow="MONGODB PERSISTED" title="Transaction history" right={<div className="pagination"><span>{tradeHistory?.total ?? 0} records</span><button className="icon-button" disabled={tradePage <= 1} onClick={() => setTradePage(p => Math.max(1,p-1))}><ChevronLeft size={16}/></button><span>Page {tradeHistory?.page || tradePage} / {tradeHistory?.pages || 1}</span><button className="icon-button" disabled={tradePage >= (tradeHistory?.pages || 1)} onClick={() => setTradePage(p => p+1)}><ChevronRight size={16}/></button></div>} />
        <div className="table-wrap"><table><thead><tr><th>Time</th><th>Pair</th><th>Type</th><th>Side</th><th>Margin</th><th>Leverage</th><th>Qty</th><th>Entry</th><th>SL / TP (%ROE)</th><th>PnL</th><th>Status / protection</th><th>Reason</th></tr></thead><tbody>{tradeHistory?.items?.length ? tradeHistory.items.map(trade=><tr key={trade._id}><td>{formatDate(trade.createdAt,timezone)}</td><td>{trade.pair}</td><td>{trade.orderType?.replace("_order","")}</td><td><span className={`side-tag ${trade.direction?.toLowerCase()}`}>{trade.direction}</span></td><td>{formatMoney(trade.marginAmount,"INR")}</td><td>{trade.leverage}×</td><td>{formatNumber(trade.quantity,6)}</td><td>{formatNumber(trade.entryPrice,4)}</td><td><span className="roe-negative">{formatNumber(trade.stopLossRoePct,1)}%</span> / <span className="roe-positive">+{formatNumber(trade.takeProfitRoePct,1)}%</span></td><td className={Number(trade.realizedPnl ?? trade.floatingPnl) >= 0 ? "pnl-positive" : "pnl-negative"}>{trade.realizedPnl == null && trade.floatingPnl == null ? "—" : formatMoney(trade.realizedPnl ?? trade.floatingPnl, "INR")}</td><td>{trade.status} · {trade.tpslStatus}</td><td className="reason-cell">{trade.reason || "—"}</td></tr>) : <tr><td colSpan="12" className="empty-cell">No trade records yet. Accepted/verified orders will be stored here.</td></tr>}</tbody></table></div>
      </section>

      <section className="panel logs-panel">
        <SectionTitle eyebrow="AUDIT TRAIL" title="API calls & outcomes" right={<button className="button ghost small" onClick={loadApiLogs}><RefreshCw size={13}/>Refresh logs</button>} />
        <div className="table-wrap"><table><thead><tr><th>Time</th><th>Provider</th><th>Action</th><th>Outcome</th><th>HTTP</th><th>Latency</th><th>Result</th><th>Message</th></tr></thead><tbody>{apiLogs?.items?.length ? apiLogs.items.map(log=><tr key={log._id}><td>{formatDate(log.createdAt,timezone)}</td><td>{log.provider}</td><td>{log.action}</td><td><span className={`outcome-tag ${String(log.outcome || "").toLowerCase()}`}>{log.outcome || (log.success ? "SUCCESS" : "ERROR")}</span></td><td>{log.httpStatus ?? "—"}</td><td>{log.durationMs == null ? "—" : `${log.durationMs}ms`}</td><td><span className={`result-dot ${log.success ? "ok" : "bad"}`} />{log.success ? "Success" : "Failed / skipped"}</td><td className="reason-cell">{log.message || "—"}</td></tr>) : <tr><td colSpan="8" className="empty-cell">No API log records yet.</td></tr>}</tbody></table></div>
      </section>

      <footer className="footer-note"><div><span className="footer-mark">DCX</span><span>DCX AI Bot-1 · modular control plane</span></div><div><span>MongoDB snapshots</span><span>•</span><span>Socket market stream</span><span>•</span><span>REST reconciliation</span></div></footer>
    </main>
  </div>;
}
