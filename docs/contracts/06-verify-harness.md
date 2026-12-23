# 06 검사 하네스

권장 모델: **sonnet** · 묶음 4 · 04, 05 가 끝난 뒤

## 목표

`npm run verify` 하나로 타입·린트·테스트·빌드·정책·브라우저를 돌리고, `docs/POLICY.md` 에서 「자동」이라고 적은 규칙을 실제로 막는다. agy 검토 스크립트와 화면 캡처, CI 를 갖춘다.

## 읽을 파일

- `AGENTS.md`, `docs/POLICY.md` **전부**, `docs/REVIEW_LOOP.md`, `docs/harness-config.json`
- `docs/DATA_MODEL.md` 3절·11절, `docs/DESIGN.md` 3~9절
- 원본(읽고 복사만): 대피지도의 `qa/verify.mjs`, `qa/policy.mjs`, `qa/e2e.mjs`, `qa/review.mjs`, `qa/shot.mjs`, `.github/workflows/ci.yml`

## 소유 파일

`qa/policy.mjs`, `qa/e2e.mjs`, `qa/review.mjs`, `qa/shot.mjs`, `qa/verify.mjs`(이어받음), `qa/screenshots/`, `.github/workflows/ci.yml`, `README.md`(이어받음), `src/assets/pretendard-subset.woff2`(다시 만들기만)

## 할 일

### 1. `qa/verify.mjs`

대피지도와 같은 구조: ① 타입·린트·단위 테스트(동시에) → ② 빌드 → ③ 정책 검사와 브라우저 검사. `--quick` 은 브라우저를 뺀다. 포트 `QA_PORT` 기본 48290. 결과는 `qa/verify.json`(커밋하지 않는다). 먼저 실패한 묶음에서 멈춘다.

### 2. `qa/policy.mjs` — POLICY 의 「자동」

읽기만 한다. 실패는 모아 한꺼번에 보여 준다.

| 규칙 | 검사 |
|---|---|
| 1.1 · 1.2 | 모든 사업에 `links` 하나 이상. 모든 `known` 값에 `source` 와 `asOf`. `sources.json` 열 건 모두 제공 기관·https 주소·받은 날·이용 조건 |
| 1.3 | 숫자 칸이 `Maybe` 모양. `known` 인데 값이 0 인 세대수·면적 없음 |
| 1.4 | 충돌 6건(c-27033·c-27003 세대, c-27002 면적, c-27028·c-27030 위치, c-27006 준공) |
| 1.5 | 날짜 값의 글자 수와 `precision` 이 맞는다 |
| 1.6 · 3.x | 금지 낱말(POLICY 3절 목록)을 `src/`, `public/data/`, `data/curated/`, `data/normalized/` 에서 찾는다. 3.5 의 고정 문장은 예외. 자료에 추정 칸(`estimated`, `forecast`, `progress`) 없음 |
| 1.9 | `public/data/projects.json` 의 건수 = `qa/baseline.json` |
| 1.10 | 받은 지 120일 넘은 원천은 경고(실패 아님) |
| 1.12 · 2.1 · 3.3 · 3.5 | 꼭 있어야 하는 글: 「법정 경계 아님」, 「투자 판단 자료가 아닙니다」, 조례 표의 주의 문장, 「OpenStreetMap」, 자료 안내의 「모든 정비사업이 들어 있다는 보장이 없습니다」 |
| 2.2 · 2.4 · 2.5 | `project-shapes.geojson` 의 도형은 모두 outline 사업의 것이고 `id` 가 `way/` 또는 `relation/` 로 시작. dong 등급에 `anchor`·`shapeIds`·`buildingIds` 없음. point 등급에 `shapeIds`·`buildingIds` 없음 |
| 2.3 | 윤곽 레이어 정의에 `line-dasharray` 가 있다(`src/map/ProjectLayers.ts`) |
| 2.7 · 2.8 | outline 의 `areaCheck.ratio` 가 0.60~1.25(면적이 없는 단일 단지는 예외). 모든 좌표가 성남 범위 `[127.02, 37.33, 127.2, 37.482]` 안 |
| 4.1 | 전화·이메일 모양, 「담당자」「조합장」「위원장」「성명」「대표자」 칸 |
| 5.1 · 5.5 · 5.6 | `git ls-files` 에 금지 경로 없음: `data/source/seongnam-city-projects/projects.json`, `data/source/gg-general-redevelopment/seongnam.csv`, `data/local/`, `public/data-local/`, `minslab`, `.env`, `qa/reviews/`. git 저장소가 아니거나 커밋이 없으면 `git status --porcelain --ignored` 로 무시되는지 본다 |
| 5.2 | C 원본이 로컬에 있으면 이력 줄마다 날짜를 뗀 글이 12자를 넘을 때 그 글이 `data/normalized`·`data/curated`·`public/data` 의 어느 문자열에도 들어 있지 않은지. 없으면 「원본 없음, 건너뜀」 |
| 5.3 · 5.4 | 자료의 칸 이름이 허용 목록 안(DATA_MODEL 3절). `attachments` 칸과 이미지·hwp·pdf 파일이 `public/` 에 없음 |
| 6.9 | 첫 화면 JS 압축 뒤 450KB 이하 |

### 3. `qa/e2e.mjs` — 실제 Chrome

1440×900 과 390×844(터치). 시나리오마다 이름을 찍고, 실패해도 나머지를 돌린 뒤 모아서 알린다.

1. 첫 화면: 지도와 패널이 뜨고 「70곳」. 콘솔 오류 없음.
2. **바깥 요청 0건**: 페이지가 뜬 뒤 같은 출처가 아닌 요청을 모두 센다(POLICY 4.3).
3. 등급별 표현: 지도에 점선 윤곽이 있는 사업 19(단지 면 31), 원 48(빈 원 14), 동 표지 3(합 3). 지도 상태를 읽을 수 있게 `window.__map` 같은 확인용 문은 개발·미리보기에서만 열려 있어야 한다. 없으면 `dev-map.html` 로 센다.
4. 필터: 재건축 + 이주·공사 → 2곳. 가로주택정비 → 14곳, 동 표지 숫자 변화.
5. 상세: 은행주공, 수진2 생활권, 양지동 427, 상대원2 를 05 계약의 완료 기준대로.
6. 동 표지 누르기 → 목록이 그 동으로 좁혀지고 안내 문장.
7. 제도 탭: 카드 11, 「관련 사업 지도에서 보기」로 넘어가기, 기간 표 위 주의 문장.
8. 자료 안내: 열기, 원천 10건, Esc 닫기, 초점 되돌아옴.
9. **글자 크기**: 보이는 모든 글 요소의 계산된 크기가 13px 이상. 출처·기준일 글은 14px 이상(POLICY 6.1, 6.2).
10. 390px: `document.documentElement.scrollWidth <= 390`. 아래 시트 세 높이. 누르는 곳 44px 이상.
11. 키보드: Tab 과 Enter 만으로 사업 고르기 → 상세 → 목록 → 제도 → 자료 안내.
12. 화면 글에 `N/A`·`null`·`undefined`·`NaN` 없음. 금지 낱말 없음.
13. 저작권 표시와 「자료 안내」가 지도 위에 늘 보인다(상세를 열어도, 시트를 올려도).
14. 움직임 줄이기 설정에서 사업을 골라도 오류 없이 옮겨진다.

**UI 감사 회귀 검사**([audit-ui.md](../research/audit-ui.md) 의 H1~H3, M1~M3, M7~M11, L1·L2·L8). 앱에 확인용 문을 두지 않고, 시험이 React 의 ref 에서 지도를 읽는다.

- R1 검색 「정자동」 → 5곳의 표시가 패널·시트에 가리지 않은 지도 안(1440·390). 지우면 첫 화면 자리.
- R2 390px: 지도 단추 사이 빈 곳은 지도가 누름을 받는다.
- R3 새로고침해도 같은 상세, 뒤로 가기는 상세→목록·제도→사업, 없는 id 주소는 첫 화면, 글자를 쳐도 기록이 늘지 않고 검색어가 주소에 없다(POLICY 4.4).
- R4 「분당」 16곳, 「중원구」 32곳, 「값 다름」 6곳, 빈 결과의 「모두 지우기」.
- R5 루트 글자 200%(1440·390)와 960×640, 320×568, 844×390, 720×450: 가로 넘침 없음, 출처·범례·고정 문장이 서로 덮지 않음, 첫 화면에 카드 하나 이상 온전히.
- R6 입체→탑뷰 뒤 확대 유지, 겹친 점 고르기(화살표·Enter·Esc).
- R7 첫 Tab 은 건너뛰기, 상세에서 Esc 는 목록, 바탕 타일 실패 안내와 「다시 시도」.

캡처를 `qa/screenshots/` 에 남긴다: 첫 화면, 원도심 확대(탑뷰·입체), 은행주공 상세, 동 표지 목록, 제도 탭, 자료 안내를 데스크톱과 휴대전화로. 파일 이름은 뜻이 드러나게.

### 4. `qa/review.mjs`

대피지도 것을 복사해 바꾼다.

- `AGY` 는 `process.env.AGY_BIN ?? '/opt/homebrew/bin/agy'` 그대로.
- 관점 셋을 `docs/REVIEW_LOOP.md` 의 표대로: `citizen`, `officer`, `engineer`.
- 임시 사본 폴더 이름 `redev-review-`. 사본은 `git clone` 한 것이라 로컬 전용 파일이 들어가지 않는다. 그 사실을 주석에 적는다.
- 지시문에 한 줄 더: 「저장소는 공개다. 지적에 사람 이름이나 원천의 긴 문장을 옮겨 적지 않는다.」
- `post` 는 표시에 `lens:<관점>` 도 붙인다.
- 이 계약에서는 `run`·`post` 를 **돌리지 않는다**(저장소가 아직 없고 agy 호출은 메인 세션의 일이다). `node qa/review.mjs` 를 인자 없이 돌려 사용법이 나오는지만 본다.

### 5. 그 밖

- `npm run font:build` 로 글꼴을 다시 추린다(화면·자료의 글자가 모두 들어가야 한다).
- `.github/workflows/ci.yml`: push·PR 에 `npm ci` → `npm run verify:quick`. 바탕 건물 타일이 없어도 통과해야 한다.
- `README.md` 마무리: 실행, 검사, 자료 갱신 순서(`data:normalize` → `data:build` → `map:build`), 폴더 표, 저작권 표시, 참고용 안내, 문서 링크.
- `docs/DATA.md` 의 「갱신 방법」 자리는 고치지 않는다(02 의 파일). 적을 내용을 보고에 넣는다.

## 하지 말 것

- 검사를 통과시키려고 규칙을 느슨하게 하거나 예외를 늘리기. 걸리면 무엇이 걸렸는지 보고한다.
- `src/`(글꼴 파일 제외), `public/data/`, `scripts/`, `docs/` 고치기. 앱의 결함을 찾으면 고치지 말고 적는다.
- agy 실행, `gh` 명령, 저장소 만들기, 커밋·push.
- 로컬 전용 원천의 문장을 검사 출력에 찍기(걸린 사업 id 와 글자 수만).
- 대피지도 폴더에서 실행.

## 완료 기준

- `npm run verify` 가 여섯 단계를 모두 돌고 「전체 통과」.
- 일부러 어겨 보면 막힌다(확인 뒤 되돌린다): ① `src` 어딘가에 「재건축 가능」을 넣는다 ② dong 등급 사업에 `anchor` 를 넣는다 ③ 글자 크기 12px 를 하나 넣는다 ④ `qa/baseline.json` 의 총 건수를 71 로 바꾼다 ⑤ 바깥 주소로 가는 `fetch` 를 하나 넣는다. 다섯 가지 모두 실패로 잡힌다.
- `qa/screenshots/` 에 캡처가 있다.
- `npm run verify:quick` 가 `public/tiles/city` 없이도 통과한다(폴더 이름을 잠시 바꿔 확인하고 되돌린다).

## 검사 명령

```sh
npm run font:build
npm run verify
npm run verify:quick
node qa/review.mjs   # 사용법만
```

## 보고에 적을 것

바꾼 파일, `verify` 단계별 결과와 걸린 시간, 일부러 어긴 다섯 가지의 결과, 찾은 앱 결함(고치지 않은 것), 자동으로 잡지 못해 「검토」로 남는 규칙, 못 돌린 검사.
