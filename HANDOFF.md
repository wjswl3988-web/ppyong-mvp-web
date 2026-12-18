# 냥아치 vs 개야치 — 인수인계 (Antigravity용)

## 저장소 / 브랜치
- 게임: `wjswl3988-web/ppyong-mvp-web` — 작업 브랜치 `claude/game-apply-board-1797064171` (main보다 50커밋 앞)
- 티어표: `wjswl3988-web/ppyong-tierlist` — 작업 브랜치 `claude/tierlist-default-layout-179697419412091` (main보다 36커밋 앞)
- 실행: 정적 사이트. `python3 -m http.server 8765` 후 `http://localhost:8765/` (`?dbg=1` 이면 `window.__game` 노출)

## 구조 (바닐라 JS 캔버스 타워디펜스, `src/`)
roster(유닛·레시피·사거리표 `RANGE_BY_ID`), game(메인 루프·튜토리얼/스토리·결과화면), unit, enemy(웨이브 HP/보스 특성), skills, renderer(사거리 원 포함), track, lobby(로비·도감·신화 배경), meta(모드·일일규칙·도감 수집), story(3분 튜토리얼), sfx(WebAudio 효과음), main 등.

## 핵심 규칙
18슬롯(세로 3×6), 소환 50G, 처치 5G/보스 200G, 웨이브 30초, 10웨이브마다 보스(60초), 3합성(같은 유닛 3→다음 등급 랜덤 1), 레시피 74종, 모드(20/40웨이브), 난이도 4단계, 일일 규칙 7종, 리롤, 연구소, 창고, 1회 이어하기.

## 최근 변경
유닛별 사거리(근접 ×0.75~0.9 + 피해 15%, 저격/마법 ×1.2~1.6, 초월 ×1.5, 백구 대장군 ×4.5) / 선택 시 사거리 원 / 도감 사거리 표기 / 로비 신화 배경(세로 화면은 머리 위 한 줄).

## 테스트 도구 (`tools/`)
Playwright 봇·UI 스크립트(원래 위치 기준 경로·`S` 환경변수 사용: `S=<출력폴더> NODE_PATH=$(npm root -g) node tools/bot5.js normal smart 8 0 full`).

## 미해결 / 아이디어
짧은 모드(20웨이브) 난이도 하향 조정 필요, 일일 보상·업적, 공유 결과 카드, 서버 기능(랭킹/친구/계정) 미구현, 실기기 검증 안 함, 이름·로고는 임시, 효과음은 합성음(교체 예정).
