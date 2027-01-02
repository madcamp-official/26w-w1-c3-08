// 담당: B | 게임 화면의 동작

// ===== 가짜 데이터: 나중에 서버에서 받을 부분 =====
const balance = 1000;   // USDT
const FEE_RATE = 0.0005; // 수수료 0.05%
const candles = [];      // 1분 막대: { time, open, high, low, close, volume }

function addCandle() {
  const before = candles[candles.length - 1];
  const open = before ? before.close : 55000;
  let price = open, high = open, low = open;
  for (let i = 0; i < 8; i++) {
    price *= 1 + (Math.random() - 0.5) * 0.002;
    high = Math.max(high, price);
    low = Math.min(low, price);
  }
  const time = before ? before.time + 60000 : Date.UTC(2024, 2, 11);
  candles.push({ time, open, high, low, close: price, volume: 8 + Math.random() * 30 });
}
for (let i = 0; i < 3000; i++) addCandle();

// ===== 도우미 =====
const $ = (id) => document.getElementById(id);
const money = (n, digits = 2) => n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const timeText = (t) => new Date(t).toISOString().slice(0, 16).replace("T", " ");
const lastPrice = () => candles[candles.length - 1].close;

// 여러 버튼 중 하나만 선택
function choose(name, action) {
  document.querySelectorAll("." + name).forEach((button) => {
    button.onclick = () => {
      document.querySelectorAll("." + name).forEach((b) => b.classList.toggle("on", b === button));
      action(button.dataset);
    };
  });
}

// ===== 차트 =====
let minutes = 1;

// 1분 막대를 5분, 15분, 1시간 막대로 합치기
function grouped(count) {
  const unit = minutes * 60000, result = [];
  for (const c of candles.slice(-(count + 1) * minutes)) {
    const time = Math.floor(c.time / unit) * unit;
    const bar = result[result.length - 1];
    if (!bar || bar.time !== time) result.push({ ...c, time });
    else {
      bar.high = Math.max(bar.high, c.high);
      bar.low = Math.min(bar.low, c.low);
      bar.close = c.close;
      bar.volume += c.volume;
    }
  }
  return result.slice(-count);
}

function drawChart() {
  const width = $("chart").clientWidth, height = $("chart").clientHeight;
  const right = width - 76, bottom = height - 110, base = height - 28;
  const bars = grouped(Math.max(15, Math.floor(right / 12)));
  const step = right / bars.length;
  const max = Math.max(...bars.map((b) => b.high)), min = Math.min(...bars.map((b) => b.low));
  const pad = (max - min) * 0.06, top = max + pad, low = min - pad;
  const y = (p) => 12 + ((top - p) / (top - low)) * (bottom - 12);
  const maxVolume = Math.max(...bars.map((b) => b.volume));
  const text = (x, ty, value, more = "") => `<text x="${x}" y="${ty}" fill="#93a3bb" font-size="11" font-family="monospace" ${more}>${value}</text>`;

  let svg = "";
  for (let i = 0; i <= 5; i++) { // 가로선과 가격
    const p = low + ((top - low) * i) / 5;
    svg += `<path d="M0 ${y(p)}H${right}" stroke="#1d2b42"/>` +
      (Math.abs(y(p) - y(lastPrice())) < 16 ? "" : text(right + 6, y(p) + 4, money(p, 1))); // 현재 가격표와 겹치면 생략
  }
  svg += text(8, bottom + 16, "Vol");
  const every = Math.ceil(80 / step);
  bars.forEach((b, i) => {
    const x = i * step + step / 2, color = b.close >= b.open ? "#22d3a6" : "#f6707b";
    const bodyTop = y(Math.max(b.open, b.close)), bodyHeight = Math.max(1, y(Math.min(b.open, b.close)) - bodyTop);
    const volume = (b.volume / maxVolume) * 52;
    if (i % every === 0 && x > 20 && x < right - 20) { // 세로선과 시간
      svg += `<path d="M${x} 0V${base}" stroke="#1d2b42"/>` + text(x, height - 10, timeText(b.time).slice(11), 'text-anchor="middle"');
    }
    svg += `<path d="M${x} ${y(b.high)}V${y(b.low)}" stroke="${color}"/>`;
    svg += `<rect x="${x - step * 0.35}" y="${bodyTop}" width="${step * 0.7}" height="${bodyHeight}" fill="${color}"/>`;
    svg += `<rect x="${x - step * 0.35}" y="${base - volume}" width="${step * 0.7}" height="${volume}" fill="${color}" opacity="0.45"/>`;
  });
  const now = lastPrice(); // 현재 가격 표시
  svg += `<path d="M0 ${y(now)}H${right}" stroke="#22e0bd" stroke-dasharray="3 3"/>`;
  svg += `<rect x="${right}" y="${y(now) - 10}" width="76" height="20" rx="2" fill="#0f5f54"/>`;
  svg += `<text x="${right + 6}" y="${y(now) + 4}" fill="#fff" font-size="11" font-weight="700" font-family="monospace">${money(now, 1)}</text>`;
  $("chart").innerHTML = svg;

  const b = bars[bars.length - 1];
  $("ohlc").textContent = `O ${money(b.open, 1)} · H ${money(b.high, 1)} · L ${money(b.low, 1)} · C ${money(b.close, 1)} · V ${money(b.volume)}`;
}

// ===== 주문 미리보기 =====
let type = "market";

const orderPrice = () => (type === "limit" ? $("price").valueAsNumber || 0 : lastPrice());

function showPreview() {
  const leverage = Number($("leverage").value), price = orderPrice(), size = $("size").valueAsNumber || 0;
  const valid = price > 0 && size > 0;
  $("liq").textContent = valid ? `${leverage === 1 ? "—" : money(price * (1 - 1 / leverage), 1)} / ${money(price * (1 + 1 / leverage), 1)}` : "— / —";
  $("margin").textContent = valid ? money((price * size) / leverage) : "—";
  $("fee").textContent = valid ? money(price * size * FEE_RATE) : "—";
}

// 막대를 움직이면 잔액의 몇 %인지에 맞춰 수량 계산
$("slider").oninput = () => {
  const price = orderPrice();
  const most = price > 0 ? balance / (price * (1 / Number($("leverage").value) + FEE_RATE)) : 0;
  $("size").value = (Math.floor(most * $("slider").value * 10) / 1000).toFixed(3);
  showPreview();
};
$("leverage").onchange = () => ($("slider").value > 0 ? $("slider").oninput() : showPreview());
$("size").oninput = () => { $("slider").value = 0; showPreview(); };
$("price").oninput = showPreview;

choose("type", (data) => {
  type = data.type;
  $("price-row").hidden = type !== "limit";
  if (type === "limit") $("price").value = lastPrice().toFixed(1);
  showPreview();
});
choose("frame", (data) => { minutes = Number(data.minutes); drawChart(); });
choose("tab", (data) => { $("empty").textContent = data.empty; });

// 아직 주문은 되지 않음: 나중에 주문 API를 연결할 곳
$("long").onclick = $("short").onclick = () => { $("message").textContent = "주문 기능은 아직 연결되지 않았습니다."; };

// ===== 재생과 일시정지 =====
let timer = null, speed = 1;

function render() {
  const last = candles[candles.length - 1];
  $("last").textContent = money(last.close);
  $("mark").textContent = money(last.close * 0.99996);
  $("clock").textContent = timeText(last.time) + " UTC";
  drawChart();
  showPreview();
}

function play(on) {
  clearInterval(timer);
  timer = on ? setInterval(() => { addCandle(); render(); }, 1000 / speed) : null;
  $("state").textContent = on ? "Playing" : "Paused";
  $("resume").textContent = on ? "❚❚ Pause" : "▶ Resume";
}
$("resume").onclick = () => play(!timer);
choose("speed", (data) => { speed = Number(data.speed); if (timer) play(true); });

// ===== 시작 =====
$("available").textContent = money(balance) + " USDT";
document.querySelectorAll(".money").forEach((b) => { b.textContent = money(balance) + " USDT"; });
window.addEventListener("resize", drawChart);
render();
