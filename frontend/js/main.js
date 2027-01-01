let tokens = 0;

async function loadMe() {
  try {
    const me = await request("GET", "/api/me");
    tokens = me.tokens;
    $("nickname").textContent = me.nickname;
    $("name").textContent = me.nickname;
    $("tokens").textContent = tokens;
  } catch (error) {
    showMessage(error.message);
  }
}

// 게임 시작: 토큰이 있으면 확인 팝업, 없으면 부족 팝업
$("start").onclick = async () => {
  showMessage("");
  await loadMe();
  if ($("message").textContent) return; // 서버 오류
  $("confirm-tokens").textContent = tokens;
  $(tokens > 0 ? "confirm" : "no-token").showModal();
};

// 시작: 서버가 게임을 만들면 플레이 화면으로 이동
$("go").onclick = async () => {
  $("go").disabled = true;
  try {
    const game = await request("POST", "/api/games");
    sessionStorage.setItem("gameId", game.id);
    location.href = "play.html";
  } catch (error) {
    $("confirm").close();
    showMessage(error.message);
  }
  $("go").disabled = false;
};

// 뒤로 가기로 돌아와도 토큰을 새로 가져오기
window.addEventListener("pageshow", loadMe);
