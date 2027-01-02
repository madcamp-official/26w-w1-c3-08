const { randomUUID, randomInt } = require("node:crypto");
const { series, attachMarket, windowSize, round, utc, minute } = require("./market");

const durationSeconds = 300;
const feeRate = 0.0004;
const maintenanceRate = 0.005;
const step = 0.001;
const minimumNotional = 5;
const epsilon = 1e-8;
const decimal = value => String(round(value));
const candle = session => series(session)[session.cursor];
const simTime = session => utc(candle(session).time + minute - 1);
const wallet = session => round(session.seed + session.realized - session.fees - session.liquidationLoss);
const pnl = (position, price) => position.quantity * (price - position.entry);
const liquidation = ({ quantity, entry, margin }) => Math.max(0,
  (entry - margin / quantity) / (1 - Math.sign(quantity) * maintenanceRate));

class ApiError extends Error {
  constructor(status, code, message, details = {}) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

async function create(store, userId, symbol, seed) {
  const marketStart = await store.market.latest(symbol);
  if (marketStart == null) throw new ApiError(503, "MARKET_UNAVAILABLE", "바이낸스 1분봉 데이터가 필요합니다.");
  const startedAt = Date.now();
  const session = {
    id: randomUUID(), userId, symbol, seed, status: "RUNNING",
    marketStart, startedAt, expiresAt: startedAt + durationSeconds * 1000, elapsed: 0,
    version: 1, cursor: randomInt(600, windowSize - durationSeconds),
    speed: 1, leverage: 10, realized: 0, fees: 0, liquidationLoss: 0,
    position: null, ended: null,
  };
  await attachMarket(store, session);
  await store.sessions.add(session);
  return session;
}

async function state(store, session) {
  const current = candle(session);
  const openOrders = await store.orders.open(session.id);
  const reserved = openOrders.reduce((sum, order) => sum + Number(order.reservedAmount), 0);
  const position = session.position;
  const unrealized = position ? pnl(position, current.mark) : 0;
  const maintenance = position ? Math.abs(position.quantity) * current.mark * maintenanceRate : 0;
  const isolatedEquity = (position?.margin ?? 0) + unrealized;
  return {
    sessionId: session.id, symbol: session.symbol, status: session.status, version: session.version,
    marketSource: "BINANCE", expiresAt: utc(session.expiresAt), remainingSeconds: session.status === "ENDED" ? 0 : durationSeconds - session.elapsed,
    initialSeed: decimal(session.seed), marginMode: "ISOLATED", leverage: session.leverage,
    speed: session.speed, simulatedTime: simTime(session),
    market: { lastPrice: decimal(current.close), markPrice: decimal(current.mark), latestCandleOpenTime: utc(current.time) },
    account: {
      walletBalance: decimal(wallet(session)),
      availableBalance: decimal(Math.max(0, wallet(session) - (position?.margin ?? 0) - reserved)),
      equity: decimal(wallet(session) + unrealized), unrealizedPnl: decimal(unrealized),
      realizedPnl: decimal(session.realized), totalFees: decimal(session.fees), reservedMargin: decimal(reserved),
    },
    position: position ? {
      side: position.quantity > 0 ? "LONG" : "SHORT", quantity: decimal(Math.abs(position.quantity)),
      entryPrice: decimal(position.entry), margin: decimal(position.margin),
      liquidationPrice: decimal(liquidation(position)), unrealizedPnl: decimal(unrealized),
      roiPercent: decimal(100 * unrealized / position.margin),
      marginRatioPercent: decimal(isolatedEquity > 0 ? 100 * maintenance / isolatedEquity : 100),
      maintenanceMargin: decimal(maintenance),
    } : null,
    openOrders, ended: session.ended,
  };
}

function parseOrder(input) {
  const { type, side, reduceOnly = false } = input;
  if (!["BUY", "SELL"].includes(side) || !["MARKET", "LIMIT"].includes(type) || typeof reduceOnly !== "boolean") {
    throw new ApiError(400, "INVALID_ORDER", "주문 방향과 유형을 확인하세요.");
  }
  const quantity = parsePositive(input.quantity, step, 1_000_000, "수량은 0.001 단위로 입력하세요.");
  const limitPrice = type === "LIMIT" ? parsePositive(input.limitPrice, 0.1, 10_000_000, "지정가는 0.1 USDT 단위로 입력하세요.") : null;
  return { side, type, reduceOnly, quantity: decimal(quantity), limitPrice: limitPrice === null ? null : decimal(limitPrice) };
}

function parsePositive(value, increment, max, message) {
  if (!["string", "number"].includes(typeof value) || !/^\d+(\.\d+)?$/.test(String(value))) {
    throw new ApiError(400, "INVALID_INPUT", message);
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < increment || number > max || Math.abs(round(number / increment) - Math.round(number / increment)) > epsilon) {
    throw new ApiError(400, "INVALID_INPUT", message);
  }
  return round(number);
}

function fillPlan(session, order, price) {
  const current = session.position;
  const sign = order.side === "BUY" ? 1 : -1;
  const qty = Number(order.quantity);
  const held = Math.abs(current?.quantity ?? 0);
  const opposite = current && Math.sign(current.quantity) !== sign;
  if (order.reduceOnly && (!opposite || qty > held + epsilon)) {
    throw new ApiError(400, "INVALID_ORDER", "종료 주문은 보유 포지션의 반대 방향으로 보유 수량 이내에서 입력하세요.");
  }

  const closing = opposite ? Math.min(qty, held) : 0;
  const opening = round(qty - closing);
  const remaining = round(held - closing);
  const realized = closing ? closing * Math.sign(current.quantity) * (price - current.entry) : 0;
  const retainedMargin = remaining ? current.margin * remaining / held : 0;
  const requiredMargin = opening * price / session.leverage;
  const fee = qty * price * feeRate;
  const margin = round(retainedMargin + requiredMargin);
  const position = margin > 0 ? {
    quantity: round((remaining ? Math.sign(current.quantity) * remaining : 0) + sign * opening),
    entry: (remaining * (current?.entry ?? 0) + opening * price) / (remaining + opening),
    margin,
  } : null;
  return { position, realized, requiredMargin, fee, opening };
}

function immediate(order, price) {
  return order.type === "MARKET" || (order.side === "BUY" ? price <= Number(order.limitPrice) : price >= Number(order.limitPrice));
}

async function reservedByOthers(store, session, exceptId) {
  return (await store.orders.open(session.id)).reduce((total, order) => order.id === exceptId ? total : total + Number(order.reservedAmount), 0);
}

async function quote(store, session, input) {
  const order = parseOrder(input);
  const last = candle(session).close;
  const instant = immediate(order, last);
  const price = instant ? last : Number(order.limitPrice);
  const plan = fillPlan(session, order, price);
  const reserve = instant ? 0 : (order.reduceOnly ? 0 : Number(order.quantity) * price / session.leverage) + plan.fee;
  const available = wallet(session) - (session.position?.margin ?? 0) - await reservedByOthers(store, session);
  const max = Math.max(0, available) / (price * (1 / session.leverage + feeRate));
  return {
    estimatedFillPrice: decimal(price), requiredMargin: decimal(plan.requiredMargin),
    estimatedFee: decimal(plan.fee), reservedAmount: decimal(reserve),
    maxQty: decimal(Math.floor(max / step) * step),
    estimatedLiquidationPrice: plan.position ? decimal(liquidation(plan.position)) : null,
    valid: (order.reduceOnly || Number(order.quantity) * price >= minimumNotional)
      && (instant ? await canFill(store, session, order, plan) : reserve <= available + epsilon),
    asOfVersion: session.version,
  };
}

async function canFill(store, session, order, plan) {
  if (plan.opening === 0) return true;
  return wallet(session) + plan.realized - plan.fee - (plan.position?.margin ?? 0)
    - await reservedByOthers(store, session, order.id) >= -epsilon;
}

async function saveFill(store, session, order, price, forced = false) {
  const plan = fillPlan(session, order, price);
  if (!forced && !await canFill(store, session, order, plan)) {
    throw new ApiError(409, "INSUFFICIENT_BALANCE", "가용 잔고가 부족합니다.");
  }
  session.position = plan.position;
  session.realized = round(session.realized + plan.realized);
  session.fees = round(session.fees + plan.fee);
  Object.assign(order, {
    status: "FILLED", reservedAmount: "0", filledQty: order.quantity,
    averageFillPrice: decimal(price), updatedSimTime: simTime(session),
  });
  await store.orders.save(order);
  await store.trades.add(order, { price: decimal(price), fee: decimal(plan.fee), realizedPnl: decimal(plan.realized), time: simTime(session) });
  return order;
}

function newOrder(session, order) {
  return {
    ...order, id: randomUUID(), sessionId: session.id, status: "OPEN", reservedAmount: "0",
    filledQty: "0", averageFillPrice: null, cancellationReason: null,
    createdSimTime: simTime(session), updatedSimTime: simTime(session),
  };
}

async function submit(store, session, input) {
  const order = newOrder(session, parseOrder(input));
  const preview = await quote(store, session, order);
  if (!order.reduceOnly && Number(order.quantity) * Number(preview.estimatedFillPrice) < minimumNotional) {
    throw new ApiError(400, "INVALID_ORDER", "최소 주문 금액은 5 USDT입니다.");
  }
  if (immediate(order, candle(session).close)) {
    await saveFill(store, session, order, candle(session).close);
    await checkLiquidation(store, session, candle(session).mark);
  } else {
    if (!preview.valid) throw new ApiError(409, "INSUFFICIENT_BALANCE", "가용 잔고가 부족합니다.");
    order.reservedAmount = preview.reservedAmount;
    await store.orders.save(order);
  }
  return order;
}

async function cancel(store, session, order, reason) {
  Object.assign(order, { status: "CANCELLED", reservedAmount: "0", updatedSimTime: simTime(session), cancellationReason: reason });
  await store.orders.save(order);
  return order;
}

async function end(store, session, reason) {
  for (const order of await store.orders.open(session.id)) await cancel(store, session, order, reason);
  if (session.position && reason === "LIQUIDATED") {
    session.liquidationLoss = round(session.liquidationLoss + session.position.margin);
    session.position = null;
  } else if (session.position) {
    const qty = session.position.quantity;
    await saveFill(store, session, newOrder(session, {
      side: qty > 0 ? "SELL" : "BUY", type: "MARKET", quantity: decimal(Math.abs(qty)),
      reduceOnly: true, limitPrice: null,
    }), candle(session).close, true);
  }
  session.status = "ENDED";
  session.ended = { reason, endedAt: new Date().toISOString(), finalBalance: decimal(wallet(session)),
    profitRate: round((wallet(session) - session.seed) * 100 / session.seed) };
  await store.saveGameResult(session);
}

async function checkLiquidation(store, session, mark) {
  const position = session.position;
  if (position && position.margin + pnl(position, mark) <= Math.abs(position.quantity) * mark * maintenanceRate) {
    await end(store, session, "LIQUIDATED");
    return true;
  }
  return false;
}

async function tick(store, session, now = Date.now()) {
  const target = Math.floor((Math.min(now, session.expiresAt) - session.startedAt) / 1000);
  if (session.status !== "RUNNING" || target <= session.elapsed) return;
  while (session.elapsed < target && session.status === "RUNNING") {
    session.elapsed++;
    session.cursor++;
    const current = candle(session);
    if (await checkLiquidation(store, session, session.position?.quantity > 0 ? current.markLow : current.markHigh)) break;
    for (const order of await store.orders.open(session.id)) {
      const limit = Number(order.limitPrice);
      const touched = order.side === "BUY" ? current.low <= limit : current.high >= limit;
      if (!touched) continue;
      try {
        await saveFill(store, session, order, limit);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        await cancel(store, session, order, error.code);
      }
      if (await checkLiquidation(store, session, current.mark)) break;
    }
  }
  if (session.status === "RUNNING" && now >= session.expiresAt) await end(store, session, "TIME_EXPIRED");
  await save(store, session);
}

async function save(store, session) {
  session.version++;
  await store.sessions.save(session);
}

module.exports = { ApiError, create, state, parsePositive, quote, submit, cancel, end, tick, save };
