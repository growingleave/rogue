# 사이보그 파츠 로그라이크 (초안)

파츠 판에 파츠를 배치해 무기를 만드는 웹 액션 로그라이크 초안. 처음 화면에서 웨이브 방어 게임과 허수아비 테스트 모드를 고른다.
기획은 `docs/GAME_DESIGN.md`, 개발 계획은 `docs/DEVELOPMENT_PLAN.md`에 있다.

## 바로 플레이

https://growingleave.github.io/rogue/

`main` 브랜치에 올라가면 GitHub Actions가 자동으로 빌드·테스트 후 위 주소에 배포한다.

## 로컬 실행

Node.js가 필요하다.

```bash
npm install
```

```bash
npm run dev
```

터미널에 나오는 주소(기본 `http://localhost:5173`)를 브라우저로 연다.

## 검증

```bash
npm test
```

```bash
npm run build
```

밸런스 측정(실제 전투 코드를 화면 없이 돌림):

```bash
npm run values
```

```bash
npm run waves
```

```bash
npm run playtest
```

- `values`: 파츠마다 DPS 증가율을 재서 `src/values.ts`를 다시 만든다. 상점 가격이 여기서 나온다.
- `waves`: 웨이브마다 필요한 DPS와 기준 빌드의 DPS를 비교한다.
- `playtest`: 피하는 봇으로 웨이브 1~20을 돌며 받은 피해를 센다.

## 구조

- `src/parts.ts`: 파츠 목록, 파츠별 수치와 화면에 보여줄 수치 설명.
- `src/tuning.ts`: 공통 임시 수치(이동속도, 레이저, 폭발·분열 비율 등).
- `src/laser.ts`: 레이저 경로(유도로 구부러짐, 분열로 갈라짐).
- `src/board.ts`: 판, 와이어 규칙, 자동 연계, 발동 간격.
- `src/game.ts`: 이동, 체력, 투사체·레이저·충격파, 폭발·분열·화상·관통·유도, 적 탄. 무엇이 나오는지는 Director가 정한다.
- `src/field.ts`: 테스트 모드 허수아비.
- 맵·카메라: `src/game.ts`(맵 크기와 카메라), `src/waves.ts`(맵 장식, 작은 지도).
- `src/waves.ts`: 적 종류와 패턴, 웨이브 구성, 난이도 곡선.
- `src/shop.ts`: 가격, 상점, 보유 파츠, 판 확장. `src/shopui.ts`: 상점 화면.
- `src/values.ts`: 측정으로 만든 파츠 가치(직접 고치지 않음).
- `src/ui.ts`: 판 화면, 파츠 고르기, 와이어 긋기, 게임 모드의 보유 파츠와 잠금.
- `scripts/`: 밸런스 측정 스크립트.
