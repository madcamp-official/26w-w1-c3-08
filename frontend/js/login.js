// 담당: A | 로그인 화면의 동작

const $ = (id) => document.getElementById(id);

// 회원가입 페이지에서 넘어온 경우
if (new URLSearchParams(location.search).has("joined")) {
  $("message").textContent = "가입이 완료됐어요. 로그인해 주세요.";
}

$("login-form").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await api("/api/login", { method: "POST", body: {
      username: $("login-id").value, password: $("login-password").value,
    } });
    location.href = "main.html";
  } catch (error) {
    $("message").textContent = error.message;
  }
};
