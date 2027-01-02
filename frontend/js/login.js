// 담당: A | 로그인 화면의 동작

const $ = (id) => document.getElementById(id);

// 회원가입 페이지에서 넘어온 경우
if (new URLSearchParams(location.search).has("joined")) {
  $("message").textContent = "가입이 완료됐어요. 로그인해 주세요. (시연)";
}

// 로그인: 나중에 POST /api/login 을 연결할 곳
$("login-form").onsubmit = (e) => {
  e.preventDefault();
  location.href = "main.html";
};
