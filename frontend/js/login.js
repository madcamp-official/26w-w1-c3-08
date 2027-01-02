// 담당: A | 로그인 화면의 동작

const $ = (id) => document.getElementById(id);

function showMessage(text, isError) {
  $("message").textContent = text;
  $("message").classList.toggle("error", isError);
}

// 회원가입 페이지에서 넘어온 경우
if (new URLSearchParams(location.search).has("joined")) {
  showMessage("가입이 완료됐어요. 로그인해 주세요.", false);
}

$("login-form").onsubmit = async (e) => {
  e.preventDefault();
  showMessage("", false);

  const button = e.target.querySelector("button");
  button.disabled = true;
  try {
    await api("/api/login", {
      method: "POST",
      body: { username: $("login-id").value, password: $("login-password").value },
    });
    location.href = "main.html";
  } catch (error) {
    showMessage(error.message, true);
    button.disabled = false;
  }
};
