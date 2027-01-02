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
    location.replace("index.html");
  } catch (error) {
    report(error);
  }
};

async function refresh() {
  play.disabled = true;
  try {
    const user = await api("/api/me");
    for (const name of document.querySelectorAll(".nickname")) name.textContent = user.nickname;
    document.getElementById("best").textContent = user.bestRate == null ? "아직 없음" : user.bestRate.toFixed(2) + "%";
    const { data } = await api("/api/games/active");
    play.textContent = data ? "이어하기" : "게임 시작";
    play.disabled = false;
  } catch (error) {
    report(error);
  }
}
window.addEventListener("pageshow", refresh);

play.onclick = async () => {
  play.disabled = true;
  try {
    const { data } = await api("/api/games", { method: "POST", body: { requestId: crypto.randomUUID() } });
    openGame(data.sessionId);
  } catch (error) {
    if (error.details?.sessionId) return openGame(error.details.sessionId);
    report(error);
    play.disabled = false;
  }
};
