// 담당: A | 회원가입 화면의 동작

const $ = (id) => document.getElementById(id);

$("signup-form").onsubmit = async (e) => {
  e.preventDefault();
  $("message").textContent = "";
  if ($("signup-password").value !== $("signup-password-check").value) {
    $("message").textContent = "비밀번호가 서로 달라요. 다시 확인해 주세요.";
    $("signup-password-check").focus();
    return;
  }

  const button = e.target.querySelector("button");
  button.disabled = true; // 두 번 눌러 중복으로 보내지 않게 함
  try {
    await api("/api/signup", {
      method: "POST",
      body: {
        username: $("signup-id").value,
        nickname: $("signup-nickname").value,
        password: $("signup-password").value,
      },
    });
    location.href = "login.html?joined=1";
  } catch (error) {
    $("message").textContent = error.message;
    button.disabled = false;
  }
};
