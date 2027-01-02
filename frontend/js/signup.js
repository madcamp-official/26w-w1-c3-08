// 담당: A | 회원가입 화면의 동작

const $ = (id) => document.getElementById(id);

// 회원가입: 나중에 POST /api/signup 을 연결할 곳
$("signup-form").onsubmit = (e) => {
  e.preventDefault();
  if ($("signup-password").value !== $("signup-password-check").value) {
    $("message").textContent = "비밀번호가 서로 달라요. 다시 확인해 주세요.";
    $("signup-password-check").focus();
    return;
  }
  location.href = "login.html?joined=1";
};
