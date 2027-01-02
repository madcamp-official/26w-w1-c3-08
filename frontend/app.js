import { makeChart } from "./chart.js";

const el = id => document.getElementById(id);
const id = /^\/simulation\/([^/]+)$/.exec(location.pathname)?.[1];
const moneyFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = value => moneyFmt.format(Number(value));
const signed = value => (Number(value) > 0 ? "+" : "") + money(value);
const tone = value => Number(value) > 0 ? "up" : Number(value) < 0 ? "down" : "";
const path = id ? "/sessions/" + encodeURIComponent(id) : "";
const chart = makeChart(el("chart"), el("ohlc"), el("chart-live"));

let state;
let active;
let selectedSymbol;
let orderType = "MARKET";
let interval = "1m";
let tableTab = "positions";
let busy = false;
let connected = true;
let displayedResult = false;
let chartToken = 0;
let quoteToken = 0;
let quoteTimer;
let dialogAction;
let pendingResult;

function uuid() { return crypto.randomUUID(); }
async function api(url, method = "GET", body) {
  const response = await fetch("/api/v1" + url, {
    method,
    ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw Object.assign(new Error(payload.error?.message ?? "요청에 실패했습니다."), {
      code: payload.error?.code, details: payload.error?.details,
    });
  }
  return payload.data;
}

function setText(id, value) { el(id).textContent = value; }
function pressed(container, key, value) {
  for (const button of el(container).querySelectorAll("button")) {
    button.setAttribute("aria-pressed", button.dataset[key] === String(value));
  }
}
function errorMessage(error) {
  return error instanceof TypeError ? "서버에 연결할 수 없습니다. 서버 실행 상태를 확인하세요." : error.message;
}
function orderMessage(text, error = false) {
  el("order-message").classList.toggle("error", error);
  setText("order-message", text);
}
function connectMessage(text) {
  el("connection").hidden = !text;
  setText("connection", text);
}

async function showHome() {
  el("home").hidden = false;
  el("play").disabled = true;
  const [, symbols] = await Promise.all([api("/users/guest", "POST", {}), api("/symbols")]);
  const pairs = symbols.map(item => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.symbol;
    button.dataset.symbol = item.symbol;
    return button;
  });
  el("pairs").replaceChildren(...pairs);
  selectedSymbol = symbols[0]?.symbol;
  pressed("pairs", "symbol", selectedSymbol);
  active = await api("/sessions/active");
  if (active) showResume(active.sessionId);
  else el("play").disabled = !selectedSymbol;
}

function showResume(sessionId) {
  el("active").hidden = false;
  el("play").disabled = true;
  el("resume").onclick = () => { location.href = "/simulation/" + sessionId; };
}

el("pairs").addEventListener("click", event => {
  const button = event.target.closest("button[data-symbol]");
  if (!button) return;
  selectedSymbol = button.dataset.symbol;
  pressed("pairs", "symbol", selectedSymbol);
});

el("start-form").addEventListener("submit", async event => {
  event.preventDefault();
  el("play").disabled = true;
  setText("home-error", "");
  try {
    const result = await api("/sessions", "POST", { requestId: uuid(), symbol: selectedSymbol, initialSeed: el("seed").value });
    location.href = "/simulation/" + result.sessionId;
  } catch (error) {
    setText("home-error", errorMessage(error));
    if (error.details?.sessionId) showResume(error.details.sessionId);
    else el("play").disabled = false;
  }
});

function toggleControls() {
  const isEnded = !state || state.status === "ENDED";
  const disabled = busy || isEnded || !connected;
  for (const button of document.querySelectorAll("#order-form button, #speeds button, #table button, #pause, #end")) button.disabled = disabled;
  el("leverage").disabled = disabled;
  el("leverage").title = state?.position || state?.openOrders.length ? "포지션과 미체결 주문이 없을 때 변경 가능합니다." : "";
}

function accept(next) {
  if (state && next.version < state.version) return;
  const chartChanged = next.market.latestCandleOpenTime !== state?.market.latestCandleOpenTime;
  const quoteChanged = next.version !== state?.version;
  state = next;
  render();
  if (chartChanged) void loadChart();
  if (quoteChanged) scheduleQuote();
}

function render() {
  const { account, market, position, openOrders, symbol, status, speed, leverage } = state;
  setText("symbol", symbol + " Perp");
  setText("last", money(market.lastPrice));
  setText("mark", money(market.markPrice));
  const source = state.marketSource === "BINANCE" ? "Binance" : "샘플";
  setText("time", source + " · " + state.simulatedTime.slice(0, 16).replace("T", " ") + " UTC");
  el("time").dateTime = state.simulatedTime;
  setText("replay-status", status === "PAUSED" ? "Paused" : status === "ENDED" ? "Ended" : "Replay");
  setText("pause", status === "PAUSED" ? "▶ Resume" : "Ⅱ Pause");
  pressed("speeds", "speed", speed);
  setText("leverage", leverage + "×  ▾");
  setText("base-asset", symbol.replace("USDT", ""));
  for (const [id, value] of Object.entries({
    wallet: account.walletBalance, available: account.availableBalance,
    "order-available": account.availableBalance, equity: account.equity,
  })) setText(id, money(value) + " USDT");
  setText("pnl", signed(account.unrealizedPnl) + " USDT");
  el("pnl").className = tone(account.unrealizedPnl);
  setText("positions-tab", "Positions (" + Number(Boolean(position)) + ")");
  setText("orders-tab", "Open Orders (" + openOrders.length + ")");
  renderTable();
  toggleControls();
  if (status === "ENDED" && !displayedResult) {
    if (busy && el("dialog").open) pendingResult = true;
    else showResult();
  }
}

function addTable(headers, rows) {
  const table = document.createElement("table");
  const header = table.createTHead().insertRow();
  for (const label of headers) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    header.append(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const value of row) {
      const cell = tr.insertCell();
      cell.append(value);
    }
  }
  const container = el("table");
  const focused = container.contains(document.activeElement) ? document.activeElement.dataset.action : null;
  const prior = container.querySelector("table");
  if (prior?.innerHTML === table.innerHTML) return;
  container.replaceChildren(table);
  if (focused) Array.from(container.querySelectorAll("button")).find(button => button.dataset.action === focused)?.focus();
}
function colored(text, className) {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}
function tableButton(label, action) {
  const button = document.createElement("button");
  button.textContent = label;
  button.dataset.action = action;
  return button;
}
function emptyTable(message) {
  if (el("table").textContent === message) return;
  const p = document.createElement("p");
  p.className = "empty";
  p.textContent = message;
  el("table").replaceChildren(p);
}
function renderTable() {
  if (!state) return;
  const { position, openOrders, market, symbol, leverage } = state;
  for (const name of ["positions", "orders"]) el(name + "-tab").setAttribute("aria-pressed", name === tableTab);
  if (tableTab === "positions") {
    if (!position) return emptyTable("열린 포지션이 없습니다.");
    addTable(["Symbol", "Side", "Size", "Entry", "Mark", "Liq. Price", "Margin", "PNL / ROI", "Risk", ""], [[
      symbol, colored(position.side + " " + leverage + "×", position.side === "LONG" ? "up" : "down"),
      position.quantity, money(position.entryPrice), money(market.markPrice),
      money(position.liquidationPrice), money(position.margin) + " USDT",
      colored(signed(position.unrealizedPnl) + " / " + signed(position.roiPercent) + "%", tone(position.unrealizedPnl)),
      money(position.marginRatioPercent) + "%", tableButton("Close", "close"),
    ]]);
  } else {
    if (!openOrders.length) return emptyTable("미체결 주문이 없습니다.");
    addTable(["Symbol", "Side", "Type", "Size", "Price", "Reserved", "Created (UTC)", ""], openOrders.map(order => [
      symbol, colored(order.side, order.side === "BUY" ? "up" : "down"), order.type + (order.reduceOnly ? " · Reduce Only" : ""),
      order.quantity, money(order.limitPrice), money(order.reservedAmount) + " USDT",
      order.createdSimTime.slice(11, 16), tableButton("Cancel", order.id),
    ]));
  }
}
for (const name of ["positions", "orders"]) el(name + "-tab").addEventListener("click", () => {
  tableTab = name;
  renderTable();
  toggleControls();
});
el("table").addEventListener("click", event => {
  const action = event.target.closest("button")?.dataset.action;
  if (action === "close") closePosition();
  else if (action) void command("/orders/" + action + "/cancel", "POST", {}, "주문을 취소했습니다.");
});

async function loadChart() {
  const token = ++chartToken;
  const requestedInterval = interval;
  try {
    const data = await api(path + "/candles?limit=1000&interval=" + requestedInterval);
    if (token === chartToken) chart.update(data.candles);
  } catch (error) {
    if (token === chartToken) connectMessage(errorMessage(error));
  }
}
el("intervals").addEventListener("click", event => {
  const button = event.target.closest("button[data-interval]");
  if (!button || button.dataset.interval === interval) return;
  interval = button.dataset.interval;
  pressed("intervals", "interval", interval);
  chart.reset();
  void loadChart();
});

function orderDraft(side) {
  return {
    side, type: orderType, quantity: el("quantity").value,
    ...(orderType === "LIMIT" ? { limitPrice: el("price").value } : {}),
  };
}
function scheduleQuote() {
  clearTimeout(quoteTimer);
  const token = ++quoteToken;
  quoteTimer = setTimeout(async () => {
    if (!state || state.status === "ENDED" || !connected || Number(el("quantity").value) <= 0 ||
        (orderType === "LIMIT" && Number(el("price").value) <= 0)) {
      if (token === quoteToken) showQuote(null, null);
      return;
    }
    try {
      const [long, short] = await Promise.all(["BUY", "SELL"].map(side => api(path + "/orders/quote", "POST", orderDraft(side))));
      if (token === quoteToken) showQuote(long, short);
    } catch {
      if (token === quoteToken) showQuote(null, null);
    }
  }, 130);
}
function showQuote(long, short) {
  const pair = key => [long?.[key], short?.[key]].map(value => value == null ? "—" : money(value)).join(" / ");
  setText("quote-liq", pair("estimatedLiquidationPrice"));
  setText("quote-cost", pair("requiredMargin"));
  setText("quote-fee", pair("estimatedFee"));
}

el("order-types").addEventListener("click", event => {
  const button = event.target.closest("button[data-type]");
  if (!button) return;
  orderType = button.dataset.type;
  pressed("order-types", "type", orderType);
  el("price-field").hidden = orderType !== "LIMIT";
  el("price").required = orderType === "LIMIT";
  if (orderType === "LIMIT" && !el("price").value && state) el("price").value = state.market.lastPrice;
  scheduleQuote();
});
for (const field of ["price", "quantity"]) el(field).addEventListener("input", () => {
  if (field === "quantity") el("size-range").value = 0;
  scheduleQuote();
});
el("size-range").addEventListener("input", () => {
  if (!state) return;
  const last = Number(state.market.lastPrice);
  const price = orderType === "LIMIT" ? Math.max(last, Number(el("price").value)) : last;
  const max = Number(state.account.availableBalance) / (price * (1 / state.leverage + 0.0004));
  const steps = Math.floor(max * Number(el("size-range").value) * 10);
  el("quantity").value = steps ? (steps / 1000).toFixed(3) : "";
  scheduleQuote();
});
el("quantity").required = true;

async function command(url, method, payload, success, inDialog = false) {
  if (busy || !connected || !state || state.status === "ENDED") return false;
  busy = true;
  toggleControls();
  try {
    const response = await api(path + url, method, { ...payload, requestId: uuid() });
    accept(response.state ?? response);
    if (success) orderMessage(response.order?.status === "OPEN" ? "지정가 주문이 등록되었습니다." : success);
    return true;
  } catch (error) {
    if (inDialog) setText("dialog-error", errorMessage(error));
    else orderMessage(errorMessage(error), true);
    return false;
  } finally {
    busy = false;
    toggleControls();
  }
}
el("order-form").addEventListener("submit", event => {
  event.preventDefault();
  if (event.submitter?.value) void command("/orders", "POST", orderDraft(event.submitter.value), "주문이 체결되었습니다.");
});
el("pause").addEventListener("click", () => void command("/playback", "PATCH", { action: state.status === "PAUSED" ? "RESUME" : "PAUSE" }));
el("speeds").addEventListener("click", event => {
  const button = event.target.closest("button[data-speed]");
  if (button) void command("/playback", "PATCH", { action: "SET_SPEED", speed: Number(button.dataset.speed) });
});

const dialog = el("dialog");
function showDialog(title, content, button, action, { cancel = true, cancelLabel = "Cancel" } = {}) {
  setText("dialog-title", title);
  el("dialog-content").innerHTML = content;
  setText("dialog-error", "");
  setText("dialog-submit", button);
  setText("dialog-cancel", cancelLabel);
  el("dialog-cancel").hidden = !cancel;
  el("dialog-x").hidden = !cancel;
  dialogAction = action;
  if (!dialog.open) dialog.showModal();
}
for (const id of ["dialog-x", "dialog-cancel"]) el(id).addEventListener("click", () => { if (!busy) dialog.close(); });
dialog.addEventListener("cancel", event => { if (busy || displayedResult) event.preventDefault(); });
el("dialog-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (busy || !dialogAction) return;
  const button = el("dialog-submit");
  button.disabled = true;
  try {
    if (await dialogAction()) dialog.close();
    if (pendingResult) { pendingResult = false; showResult(); }
  } finally {
    button.disabled = false;
  }
});

el("isolated").addEventListener("click", () => showDialog("Isolated Margin",
  "<p>격리 모드에서는 포지션에 배정한 증거금을 기준으로 청산을 판정합니다.</p>", "확인", () => true, { cancel: false }));
el("leverage").addEventListener("click", () => {
  if (state.position || state.openOrders.length) {
    orderMessage("포지션과 미체결 주문을 정리한 뒤 배율을 변경하세요.", true);
    return;
  }
  showDialog("Leverage", `<label>배율 <input id="leverage-value" type="number" min="1" max="50" step="1" value="${state.leverage}" required></label>
    <label><span class="visually-hidden">레버리지 배율</span><input id="leverage-range" type="range" min="1" max="50" value="${state.leverage}"></label>
    <div class="range-labels"><span>1×</span><span>25×</span><span>50×</span></div>`,
  "Confirm", () => command("/settings", "PATCH", { marginMode: "ISOLATED", leverage: Number(el("leverage-value").value) }, "배율을 변경했습니다.", true));
  el("leverage-range").oninput = event => { el("leverage-value").value = event.target.value; };
  el("leverage-value").oninput = event => { el("leverage-range").value = event.target.value; };
});

function closePosition() {
  if (!state.position) return;
  const side = state.position.side === "LONG" ? "SELL" : "BUY";
  showDialog("Close Position", `<label>수량 <input id="close-quantity" type="number" min="0.001" max="${Number(state.position.quantity)}" step="0.001" value="${Number(state.position.quantity)}" required></label>
    <label>주문 유형 <select id="close-type"><option value="MARKET">Market</option><option value="LIMIT">Limit</option></select></label>
    <label id="close-price-field" hidden>지정가 (USDT) <input id="close-price" type="number" min="0.1" step="0.1" value="${Number(state.market.lastPrice)}"></label>`,
  "Close Position", () => {
    const type = el("close-type").value;
    return command("/orders", "POST", {
      side, type, quantity: el("close-quantity").value, reduceOnly: true,
      ...(type === "LIMIT" ? { limitPrice: el("close-price").value } : {}),
    }, "포지션 종료 주문이 체결되었습니다.", true);
  });
  el("close-type").onchange = event => {
    const limit = event.target.value === "LIMIT";
    el("close-price-field").hidden = !limit;
    el("close-price").required = limit;
  };
}
el("end").addEventListener("click", () => showDialog("End Simulation",
  "<p>미체결 주문은 취소되고 열린 포지션은 현재 가격으로 정리됩니다.</p>",
  "Confirm End", () => command("/end", "POST", {}, "", true), { cancelLabel: "Continue Trading" }));

function showResult() {
  displayedResult = true;
  const reason = { USER_ENDED: "사용자 종료", LIQUIDATED: "강제 청산", DATA_END: "시장 데이터 소진" }[state.ended.reason];
  showDialog("Simulation Ended", `<p>${reason}</p>
    <p class="result"><span>Initial Seed</span><strong>${money(state.initialSeed)} USDT</strong></p>
    <p class="result"><span>Final Balance</span><strong>${money(state.ended.finalBalance)} USDT</strong></p>`,
  "Back to Home", () => { location.href = "/"; return true; }, { cancel: false });
}

async function poll() {
  try {
    const next = await api(path + "/state");
    const restored = !connected;
    connected = true;
    connectMessage("");
    accept(next);
    if (restored) { void loadChart(); scheduleQuote(); }
  } catch (error) {
    connected = false;
    connectMessage(errorMessage(error));
    toggleControls();
  }
  if (state?.status !== "ENDED") setTimeout(poll, state?.status === "PAUSED" ? 1200 : 850);
}

async function init() {
  if (!id) {
    try { await showHome(); } catch (error) { setText("home-error", errorMessage(error)); }
    return;
  }
  el("simulation").hidden = false;
  el("header-market").hidden = false;
  toggleControls();
  try {
    await api("/users/guest", "POST", {});
    accept(await api(path + "/state"));
    if (state.status !== "ENDED") setTimeout(poll, 850);
  } catch (error) {
    connectMessage(errorMessage(error));
    if (error.code !== "NOT_FOUND") setTimeout(poll, 1200);
  }
}

void init();
