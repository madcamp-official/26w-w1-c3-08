const symbols = {
  BTCUSDT: { baseAsset: "BTC" },
  ETHUSDT: { baseAsset: "ETH" },
};
const intervals = { "1m": 1, "5m": 5, "15m": 15, "1h": 60 };
const minute = 60_000;
const windowSize = 2400;
const round = (value, digits = 8) => Number(value.toFixed(digits));
const utc = time => new Date(time).toISOString();

const windows = new Map();
async function attachMarket(store, session) {
  if (!session || session.marketStart == null) return session;
  const key = [session.symbol, session.marketStart].join("/");
  let data = windows.get(key);
  if (!data) {
    data = await store.market.load(session.symbol, session.marketStart);
    if (data.length !== windowSize || data.some((c, i) => c.time !== session.marketStart + i * minute)) {
      throw new Error("저장된 시세 구간이 불완전합니다.");
    }
  }
  windows.delete(key);
  windows.set(key, data);
  if (windows.size > 16) windows.delete(windows.keys().next().value);
  // Keep candles out of the JSONB snapshot and API responses.
  Object.defineProperty(session, "candles", { value: data });
  return session;
}

function series(session) {
  return session.candles;
}

function chart(session, interval, limit, before, from) {
  const size = intervals[interval] * minute;
  const buckets = new Map();
  for (const candle of series(session).slice(0, session.cursor + 1)) {
    const time = Math.floor(candle.time / size) * size;
    if (time >= before || time < from) continue;
    const bucket = buckets.get(time);
    if (!bucket) {
      buckets.set(time, { ...candle, time, count: 1 });
      continue;
    }
    bucket.high = Math.max(bucket.high, candle.high);
    bucket.low = Math.min(bucket.low, candle.low);
    bucket.close = candle.close;
    bucket.volume += candle.volume;
    bucket.count++;
  }
  const visibleThrough = series(session)[session.cursor].time + minute - 1;
  return {
    interval, visibleThrough: utc(visibleThrough), hasMore: buckets.size > limit,
    candles: [...buckets.values()].slice(-limit).map(candle => ({
      openTime: utc(candle.time), closeTime: utc(Math.min(candle.time + size - 1, visibleThrough)),
      open: String(candle.open), high: String(candle.high), low: String(candle.low),
      close: String(candle.close), volume: String(round(candle.volume)),
      complete: candle.count === intervals[interval],
    })),
  };
}

module.exports = { symbols, intervals, series, attachMarket, windowSize, chart, round, utc, minute };
