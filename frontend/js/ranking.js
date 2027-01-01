async function loadRankings() {
  try {
    const { rankings, myBest } = await request("GET", "/api/rankings");
    $("best").textContent = myBest ? percent(myBest.returnRate) : "아직 없음";

    rankings.forEach((record, i) => {
      const row = $("list").insertRow();
      for (const value of [i + 1, record.nickname, percent(record.returnRate), record.round]) {
        row.insertCell().textContent = value;
      }
    });
    showMessage(rankings.length ? "" : "아직 등록한 전적이 없어요. 게임을 끝내고 전적을 등록해 보세요.");
  } catch (error) {
    showMessage(error.message);
  }
}

loadRankings();
