const db = require("./store");
const { symbols, minute, windowSize } = require("./market");

async function download(symbol, start, request = fetch) {
  const end = start + windowSize * minute;
  if (!Object.hasOwn(symbols, symbol) || !Number.isSafeInteger(start) || start < 0 ||
      start % minute || end > Date.now()) {
    throw new Error("지원 종목과 종료된 40시간 구간의 분 단위 시작 시각을 지정하세요.");
  }
  const candles = [];
  for (let time = start; time < end;) {
    const limit = Math.min(1000, (end - time) / minute);
    const params = new URLSearchParams({ symbol, interval: "1m", startTime: time, endTime: time + limit * minute - 1, limit });
    const [prices, marks] = await Promise.all(["klines", "markPriceKlines"].map(async endpoint => {
      const response = await request(`https://fapi.binance.com/fapi/v1/${endpoint}?${params}`, {
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`${endpoint} HTTP ${response.status}`);
      const rows = await response.json();
      if (!Array.isArray(rows) || rows.length !== limit) throw new Error("1분봉 개수가 부족합니다.");
      return rows;
    }));
    for (let i = 0; i < limit; i++, time += minute) {
      const p = prices[i], m = marks[i];
      for (const row of [p, m]) {
        if (!Array.isArray(row) || row[0] !== time || row[6] !== time + minute - 1 ||
            !row.slice(1, row === p ? 6 : 5).every(value => /^\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value)))) {
          throw new Error(`1분봉 형식 또는 시각 오류 ${time}`);
        }
      }
      candles.push({ ms: time, o: p[1], h: p[2], l: p[3], c: p[4], v: p[5],
        mo: m[1], mh: m[2], ml: m[3], mc: m[4] });
    }
  }
  return candles;
}

async function importWindow(symbol, start, request) {
  const candles = await download(symbol, start, request);
  await db.initialize();
  return db.inTransaction(async client => {
    const result = await client.query(`INSERT INTO binance_candles
      (symbol, open_ms, open, high, low, close, volume, mark_open, mark_high, mark_low, mark_close)
      SELECT $1, ms, o, h, l, c, v, mo, mh, ml, mc FROM jsonb_to_recordset($2::jsonb)
        AS x(ms bigint, o numeric, h numeric, l numeric, c numeric, v numeric,
             mo numeric, mh numeric, ml numeric, mc numeric)
      ON CONFLICT DO NOTHING`, [symbol, JSON.stringify(candles)]);
    await client.query("INSERT INTO market_windows (symbol, start_ms) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [symbol, start]);
    return result.rowCount;
  });
}

if (require.main === module) {
  const [, , symbol, date] = process.argv;
  importWindow(symbol, Date.parse(date))
    .then(count => console.log(`${symbol} 신규 1분봉 ${count}개 저장`))
    .catch(error => {
      console.error("시세 가져오기 실패", error.message, error.cause?.code ?? "");
      process.exitCode = 1;
    }).finally(db.close);
}

module.exports = { importWindow, download };
