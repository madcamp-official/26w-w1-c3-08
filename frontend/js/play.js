const gameId = sessionStorage.getItem("gameId"); // 메인에서 시작한 게임 번호
let game = null; // 서버가 알려준 게임 상태
let lost = false; // 서버에서 게임이 사라졌는지

const clock = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");

// ===== 서버에 요청하기 =====
// 게임 상태 가져오기
async function loadGame() {
  const before = game;
  try {
    game = await request("GET", `/api/games/${gameId}`);
  } catch (error) {
    if (error.status === 404) showLost(); // 서버를 껐다 켜서 게임이 사라진 경우
    throw error;
  }
  if (before && before.position && !game.position && game.status === "playing") {
    showMessage(`청산되었습니다. 담보금 ${number(before.position.margin)} G를 잃었습니다.`);
  }
  render();
}

// 주문
async function order(side) {
  await request("POST", `/api/games/${gameId}/order`, {
    side,
    leverage: $("leverage").valueAsNumber,
    size: $("size").valueAsNumber,
  });
  showMessage("");
  await loadGame();
}

// 정리
async function closePosition() {
  const result = await request("POST", `/api/games/${gameId}/close`);
  game.position = null; // 직접 정리했으니 청산 안내가 나오지 않게
  showMessage(`정리했습니다. 손익 ${signed(result.pnl)} G`);
  await loadGame();
}

// 전적 등록 후 랭킹으로 이동
async function register() {
  await request("POST", `/api/games/${gameId}/finish`);
  location.href = "ranking.html";
}

// ===== 화면에 그리기 =====
function drawChart(prices) {
  const right = 500, top = 8, bottom = 178; // 그래프가 그려지는 영역
  const low = Math.floor((Math.min(...prices) - 30) / 20) * 20;
  const high = low + Math.ceil((Math.max(...prices) - low) / 80) * 80;
  const x = (i) => (i / 300) * right;
  const y = (p) => bottom - ((p - low) / (high - low)) * (bottom - top);

  let svg = "";
  for (let i = 0; i <= 4; i++) { // 가로선과 가격
    const p = low + ((high - low) * i) / 4;
    svg += `<line x1="0" x2="${right}" y1="${y(p)}" y2="${y(p)}" stroke="#e4e8e4" stroke-dasharray="4 4"/>`;
    svg += `<text x="${right + 10}" y="${y(p) + 4}" font-size="11" fill="#626a65">${number(p)}</text>`;
  }
  for (let m = 0; m <= 5; m++) { // 시간
    const anchor = m === 0 ? "start" : m === 5 ? "end" : "middle";
    svg += `<text x="${(right * m) / 5}" y="202" font-size="11" fill="#626a65" text-anchor="${anchor}">0${m}:00</text>`;
  }
  const line = prices.map((p, i) => `${x(i)},${y(p)}`).join(" ");
  const last = prices.length - 1;
  svg += `<polygon points="0,${bottom} ${line} ${x(last)},${bottom}" fill="#e6f1e8" opacity="0.9"/>`;
  svg += `<polyline points="${line}" fill="none" stroke="#1d6647" stroke-width="2"/>`;
  svg += `<circle cx="${x(last)}" cy="${y(prices[last])}" r="3" fill="#1d6647"/>`;
  $("chart").innerHTML = svg;
}

// 예상 청산가와 필요 담보금: 미리 보여주는 값이라 화면에서 계산
function showPreview() {
  if (!game) return;
  const leverage = $("leverage").valueAsNumber;
  const size = $("size").valueAsNumber;
  const validLeverage = Number.isInteger(leverage) && leverage >= 1 && leverage <= 20;
  const validSize = Number.isInteger(size) && size >= 1;
  $("liquidation").textContent = validLeverage
    ? `${number(game.price * (1 - 1 / leverage))} / ${number(game.price * (1 + 1 / leverage))} G`
    : "1~20배로 입력";
  $("margin").textContent = validLeverage && validSize ? `${number((game.price * size) / leverage)} G` : "-";
}

function render() {
  const p = game.position;
  const ended = game.status === "ended";

  $("price").textContent = number(game.price);
  $("time").textContent = clock(game.timeLeft);
  $("asset").textContent = number(game.asset);
  $("round").textContent = 1; // 지금은 한 판만

  if (ended) {
    $("position").textContent =
      `게임이 끝났습니다. 최종 자산 ${number(game.asset)} G (${percent(game.returnRate)})` +
      (game.registered ? " · 전적 등록 완료" : "");
  } else if (p) {
    $("position").textContent =
      `${p.side === "long" ? "Long" : "Short"} ${p.leverage}배 · ${p.size}개 | 진입가 ${number(p.entryPrice)} | ` +
      `청산가 ${number(p.liquidationPrice)} | 담보금 ${number(p.margin)} | 손익 ${signed(p.pnl)} G`;
  } else {
    $("position").textContent = "열린 포지션이 없습니다. Long 또는 Short를 선택하세요.";
  }

  $("close").hidden = ended || !p;
  $("register").hidden = !ended || game.registered;
  $("home").hidden = !ended;
  $("long").disabled = $("short").disabled = ended || Boolean(p);
  drawChart(game.prices);
  showPreview();
}

function showLost() {
  lost = true;
  $("position").textContent = "게임을 찾을 수 없습니다. 메인에서 새로 시작하세요.";
  $("close").hidden = $("register").hidden = true;
  $("home").hidden = false;
  $("long").disabled = $("short").disabled = true;
}

// ===== 버튼 연결 =====
// 처리하는 동안 두 번 눌리지 않게 하고, 오류는 화면에 표시
let busy = false;
let offline = false;
async function run(action) {
  if (busy) return;
  busy = true;
  try {
    await action();
    if (offline) showMessage(""); // 다시 연결되면 안내 지우기
    offline = false;
  } catch (error) {
    offline = Boolean(error.offline);
    showMessage(error.message);
  }
  busy = false;
}

$("long").onclick = () => run(() => order("long"));
$("short").onclick = () => run(() => order("short"));
$("close").onclick = () => run(closePosition);
$("register").onclick = () => run(register);
$("leverage").oninput = showPreview;
$("size").oninput = showPreview;

// ===== 시작 =====
if (!gameId) {
  location.replace("main.html"); // 시작한 게임이 없으면 메인으로
} else {
  run(loadGame);
  setInterval(() => { // 1초마다 새 상태 가져오기
    if (!lost && (!game || game.status === "playing")) run(loadGame);
  }, 1000);
}
