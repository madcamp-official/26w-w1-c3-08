# PostgreSQL 배포

1. [설치 안내](../README.md)에 따라 의존성과 DB를 준비합니다. 서버 한 개를 실행합니다.
2. NODE_ENV=production, DATABASE_URL, PORT, 무작위 SESSION_SECRET(32자 이상)을 설정하고 DEV_USER_ID는 비웁니다.
3. 같은 호스트의 HTTPS 리버스 프록시가 127.0.0.1의 앱 포트로 연결하고 X-Forwarded-Proto를 https로 덮어쓰게 합니다.
4. npm run seed:charts로 바이낸스 USDⓈ-M의 2024-03-12 08:00 UTC부터 40시간을 수집합니다.
   다른 구간은 npm run db:import:binance -- BTCUSDT 2024-04-01T00:00:00Z 형식으로 지정합니다.
   ETHUSDT도 수집 가능하지만 게임 화면과 랭킹은 BTCUSDT 전용입니다.
5. npm start 후 GET /api/health를 확인합니다. 새 게임은 가장 최근 시작 구간에서 무작위로 시작합니다.
   시세가 비어 있으면 시작 요청은 503을 반환합니다.

PostgreSQL 클라이언트 도구를 PATH에 추가하고 backend에서 npm run backup을 실행하면
backups 폴더에 pg_dump 사용자 지정 형식의 백업이 생깁니다. 복구할 때는 별도 빈 DB에
pg_restore -d 대상DB 백업파일 명령을 실행하고 내용을 검증한 후 연결 주소를 바꿉니다.
DB 백업과 .env에는 비공개 정보가 있으므로 Git에 추가하지 않습니다.
