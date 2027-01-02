// 담당: 공통 | 로그인 확인. 통과하면 req.userId를 사용합니다.
function requireLogin(req, res, next) {
  if (req.session.userId) {
    req.userId = req.session.userId;
    return next();
  }

  // 로그인 완성 전 개발용 (.env의 DEV_USER_ID)
  const devUserId = Number(process.env.DEV_USER_ID);
  if (process.env.NODE_ENV !== "production" && Number.isInteger(devUserId) && devUserId > 0) {
    req.userId = devUserId;
    return next();
  }

  res.status(401).json({ error: "로그인이 필요합니다." });
}

module.exports = requireLogin;
