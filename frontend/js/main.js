const play = document.getElementById("play");
const message = document.getElementById("message");
const openGame = id => location.assign("game.html?id=" + encodeURIComponent(id));

function report(error) {
  if (error.status === 401) location.replace("login.html");
  else message.textContent = error.message;
}

document.getElementById("logout").onclick = async event => {
  event.preventDefault();
  try {
    await api("/api/logout", { method: "POST" });
    applyTheme(null);
    location.replace("index.html");
  } catch (error) {
    report(error);
  }
};

const freeToken = document.getElementById("free-token");
function showTokens(count) {
  document.getElementById("tokens").textContent = count + "개";
  freeToken.hidden = count !== 0;
}
freeToken.onclick = async () => {
  const notice = document.getElementById("token-message");
  freeToken.disabled = true;
  notice.textContent = "";
  try {
    showTokens((await api("/api/me/free-token", { method: "POST" })).tokenBalance);
    notice.textContent = "무료 토큰을 받았습니다.";
    await refresh();
  } catch (error) {
    if (error.status === 401) report(error);
    else notice.textContent = error.message;
  }
  freeToken.disabled = false;
};

const el = id => document.getElementById(id);
let run = null;
let tokens = 0;
let cost = 1;
let busy = false;
let timer;

function toggle() {
  const waiting = run?.status === "round_cleared";
  play.disabled = busy || waiting || (!run && tokens < cost);
  el("cash-out").disabled = el("next-round").disabled = busy;
}

function renderRun(lastDeath) {
  const cleared = run?.status === "round_cleared";
  el("run").hidden = !run && !lastDeath;
  el("run").classList.toggle("dead", !run);
  el("choices").hidden = el("risk").hidden = !cleared;
  if (cleared) {
    const next = run.nextRound;
    el("run-title").textContent = `라운드 ${run.round} 성공! 수익률 ${run.profitRate.toFixed(2)}%`;
    el("run-text").textContent = `이번 보상 ${run.reward}개 · 세션 토큰 합계 ${run.tokenCount}개 · ` +
      `다음 라운드 ${next.round}: 목표 ${next.targetRate}%, 보상 ${next.reward}개`;
    el("cash-out").textContent = `기록하고 토큰 ${run.tokenCount}개 가져가기`;
    el("risk").textContent = `실패하면 토큰 ${run.tokenCount}개를 모두 잃고 기록되지 않습니다.`;
  } else if (run) {
    el("run-title").textContent = `라운드 ${run.round} 진행 중`;
    el("run-text").textContent = `목표 수익률 ${run.targetRate}% · 성공 보상 ${run.reward}개 · 걸려 있는 세션 토큰 ${run.tokenCount}개`;
  } else if (lastDeath) {
    el("run-title").textContent = `라운드 ${lastDeath.round}에서 실패했습니다`;
    el("run-text").textContent = `잃은 세션 토큰 ${lastDeath.lostTokens}개 · 이 게임은 기록되지 않았습니다.`;
  }
  play.dataset.state = cleared ? "waiting" : run ? "continue" : "start";
  play.textContent = cleared ? "선택 대기 중" : run ? "이어하기" : `게임 시작 (토큰 ${cost}개 사용)`;
}

async function refresh() {
  clearTimeout(timer);
  try {
    const [user, game] = await Promise.all([api("/api/me"), api("/api/games/current")]);
    for (const name of document.querySelectorAll(".nickname")) showNickname(name, user.nickname, user.nicknameColor);
    el("best").textContent = user.bestRound == null ? "아직 없음" : `라운드 ${user.bestRound} · ${user.bestRate.toFixed(2)}%`;
    applyTheme(user.theme);
    run = game.data;
    tokens = user.tokenBalance;
    cost = game.start.cost;
    showTokens(tokens);
    if (run) freeToken.hidden = true;
    el("start-info").textContent = `라운드 1 목표는 ${game.start.targetRate}%입니다.`;
    renderRun(game.lastDeath);
    toggle();
    // 메인에 있는 동안 5분이 지나면 결과를 보여 줍니다.
    if (run?.status === "playing") timer = setTimeout(refresh, 3000);
  } catch (error) {
    report(error);
  }
}
window.addEventListener("pageshow", refresh);

async function act(work) {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  message.textContent = "";
  toggle();
  try {
    await work();
  } catch (error) {
    report(error);
  }
  busy = false;
  await refresh();
}

play.onclick = () => act(async () => {
  if (run) return openGame(run.id);
  const { data } = await api("/api/games", { method: "POST", body: {} });
  if (data.run?.status !== "round_cleared") openGame(data.sessionId);
});
el("next-round").onclick = () => act(async () => {
  const { data } = await api(`/api/games/${run.id}/next-round`, { method: "POST" });
  openGame(data.sessionId);
});
el("cash-out").onclick = () => act(async () => {
  const { data } = await api(`/api/games/${run.id}/cash-out`, { method: "POST" });
  message.textContent = `기록했습니다. 토큰 ${data.run.tokenCount}개를 받아 지갑에 ${data.tokenBalance}개가 있습니다.`;
});
