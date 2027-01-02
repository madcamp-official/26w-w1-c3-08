// 담당: B | 가상 종목과 가짜 일봉 넣기: npm run seed:charts
const { isProduction } = require("../env");

if (isProduction) {
  console.error("production에서는 seed를 실행할 수 없습니다.");
  process.exit(1);
}

const db = require("../db");
require("../tables/charts");

// 실제 회사가 아닌 가상 종목
const stocks = [
  { symbol: "0TEST1", name: "가상종목 하나", startPrice: 10000, randomSeed: 1 },
  { symbol: "0TEST2", name: "가상종목 둘", startPrice: 50000, randomSeed: 2 },
];
const CANDLE_COUNT = 100;

// 항상 같은 순서의 0~1 숫자를 만들어, 모두가 같은 차트를 갖게 함
function createRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };
}

function createCandles({ startPrice, randomSeed }) {
  const random = createRandom(randomSeed * 12345);
  const candles = [];
  const day = new Date("2020-01-01T00:00:00Z");
  let price = startPrice;

  while (candles.length < CANDLE_COUNT) {
    const isWeekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
    if (!isWeekend) {
      const open = price;
      const close = Math.round(open * (1 + (random() - 0.5) * 0.06));
      candles.push({
        date: day.toISOString().slice(0, 10),
        open,
        high: Math.round(Math.max(open, close) * (1 + random() * 0.02)),
        low: Math.round(Math.min(open, close) * (1 - random() * 0.02)),
        close,
        volume: Math.round(10000 + random() * 90000),
      });
      price = close;
    }
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return candles;
}

const insertStock = db.prepare("INSERT OR IGNORE INTO stocks (symbol, name) VALUES (?, ?)");
const findStock = db.prepare("SELECT id FROM stocks WHERE symbol = ?");
const insertCandle = db.prepare(
  "INSERT OR IGNORE INTO candles (stock_id, date, open, high, low, close, volume) VALUES (?, ?, ?, ?, ?, ?, ?)"
);

const seed = db.transaction(() => {
  let added = 0;
  for (const stock of stocks) {
    insertStock.run(stock.symbol, stock.name);
    const { id } = findStock.get(stock.symbol);
    for (const c of createCandles(stock)) {
      added += insertCandle.run(id, c.date, c.open, c.high, c.low, c.close, c.volume).changes;
    }
  }
  return added;
});

console.log(`일봉 ${seed()}개를 추가했습니다.`);
