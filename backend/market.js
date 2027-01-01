const symbols = {
  BTCUSDT: { baseAsset: "BTC", base: 49395, seed: 40847 },
  ETHUSDT: { baseAsset: "ETH", base: 2940, seed: 58317 },
};
const intervals = { "1m": 1, "5m": 5, "15m": 15, "1h": 60 };
const minute = 60_000;
const startTime = Date.UTC(2024, 2, 12, 8);
const round = (value, digits = 8) => Number(value.toFixed(digits));
const tick = value => round(value, 1);
const utc = time => new Date(time).toISOString();

function sampleCandles({ base, seed }) {
  let randomState = seed;
  function random() {
    randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0;
    return randomState / 4294967296;
  }
  let close = base;
  return Array.from({ length: 2400 }, (_, index) => {
    const open = close;
    const drift = Math.sin(index / 23) * 0.001 + Math.cos(index / 71) * 0.0009;
    close = tick(open * (1 + drift + (random() - 0.5) * 0.0055));
    const high = tick(Math.max(open, close) * (1 + random() * 0.0015));
    const low = tick(Math.min(open, close) * (1 - random() * 0.0015));
    const mark = tick(close * (1 + (random() - 0.5) * 0.0005));
    return {
      time: startTime + index * minute, open, high, low, close, mark,
      markLow: Math.min(mark, tick(low * 0.9999)), markHigh: Math.max(mark, tick(high * 1.0001)),
      volume: round((10 + random() * 55) * (1 + Math.abs(close / open - 1) * 250), 2),
    };
  });
}

const market = Object.fromEntries(Object.entries(symbols).map(([symbol, config]) => [symbol, sampleCandles(config)]));

function chart(session, interval, limit, before, from) {
  const size = intervals[interval] * minute;
  const buckets = new Map();
  for (const candle of market[session.symbol].slice(0, session.cursor + 1)) {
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
  const visibleThrough = market[session.symbol][session.cursor].time + minute - 1;
  return {
    interval, visibleThrough: utc(visibleThrough), hasMore: buckets.size > limit,
    candles: [...buckets.values()].slice(-limit).map(candle => ({
      openTime: utc(candle.time), closeTime: utc(Math.min(candle.time + size - 1, visibleThrough)),
      open: String(candle.open), high: String(candle.high), low: String(candle.low),
      close: String(candle.close), volume: String(round(candle.volume, 2)),
      complete: candle.count === intervals[interval],
    })),
  };
}

module.exports = { symbols, intervals, market, chart, round, utc, minute };
