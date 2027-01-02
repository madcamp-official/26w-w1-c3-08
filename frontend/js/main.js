// 담당: A | 메인 화면: 내 정보, 로그아웃

// 로그인하지 않았으면 로그인 화면으로 보냅니다.
async function showMe() {
  try {
    const me = await api("/api/me");
    document.querySelectorAll(".nickname").forEach((el) => { el.textContent = me.nickname; });
    document.querySelector(".tokens").textContent = me.coins;
  } catch (error) {
    if (error.status === 401) location.replace("login.html");
    else alert(error.message);
  }
}

document.getElementById("logout").onclick = async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } catch (error) {
    if (error.status !== 401) return alert(error.message); // 401은 이미 로그아웃된 상태
  }
  location.href = "index.html";
};

showMe();
