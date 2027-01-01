// 모든 화면에서 함께 쓰는 코드

const $ = (id) => document.getElementById(id);
const number = (n) => Math.round(n).toLocaleString("ko-KR");
const signed = (n) => (n > 0 ? "+" : "") + number(n);
const percent = (n) => (n > 0 ? "+" : "") + n.toFixed(2) + "%";
const showMessage = (text) => { $("message").textContent = text; };

// 서버에 요청하고 결과 받기
async function request(method, url, data) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
    });
  } catch {
    const error = new Error("서버에 연결할 수 없습니다. 서버가 켜져 있는지 확인하세요.");
    error.offline = true;
    throw error;
  }
  const result = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(result.error || "요청을 처리하지 못했습니다.");
    error.status = res.status;
    throw error;
  }
  return result;
}

// data-close가 붙은 버튼은 자기가 들어 있는 팝업을 닫음
document.querySelectorAll("[data-close]").forEach((button) => {
  button.onclick = () => button.closest("dialog").close();
});
