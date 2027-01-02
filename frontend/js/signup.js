// 담당: A | 회원가입 화면의 동작

const $ = (id) => document.getElementById(id);

$("signup-form").onsubmit = async (e) => {
  e.preventDefault();
  if ($("signup-password").value !== $("signup-password-check").value) {
    $("message").textContent = "비밀번호가 서로 달라요. 다시 확인해 주세요.";
    $("signup-password-check").focus();
    return;
  }
  try {
    await api("/api/signup", { method: "POST", body: {
      username: $("signup-id").value, nickname: $("signup-nickname").value, password: $("signup-password").value,
    } });
    location.href = "login.html?joined=1";
  } catch (error) {
    $("message").textContent = error.message;
  }
};
