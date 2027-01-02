// 담당: 공통 | 서버에 요청하는 공통 함수. 수정 전에 서로 말하기

// 사용 예: const user = await api("/api/login", { method: "POST", body: { username, password } });
// 실패하면 서버가 보낸 문구를 담은 Error를 던집니다. 상태 코드는 error.status에 있습니다.
async function api(path, { method = "GET", body } = {}) {
  const options = { method };
  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(path, options);
  } catch {
    throw new Error("서버에 연결할 수 없습니다.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(data?.error?.message || data?.error || "요청을 처리하지 못했습니다.");
    error.status = res.status;
    error.details = data?.error?.details;
    throw error;
  }
  return data;
}
