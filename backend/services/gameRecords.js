// Called inside the same transaction that settles orders and closes a game.
function saveGameResult(client, session) {
  return client.query(`INSERT INTO game_records (game_session_id,user_id,stock_symbol,profit_rate)
    VALUES ($1,$2,$3,$4) ON CONFLICT (game_session_id) DO NOTHING`,
    [session.id, session.userId, session.symbol, session.ended.profitRate]);
}
module.exports = { saveGameResult };
