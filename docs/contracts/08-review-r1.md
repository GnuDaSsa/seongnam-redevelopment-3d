# 08 검토 r1 반영

agy 검토 1라운드의 이슈 12건을 세 묶음으로 고친다. 판정 이름은 `docs/REVIEW_LOOP.md` 의 것이다.

## 묶음과 순서

| 묶음 | 이슈 | 권장 모델 | 순서 |
|---|---|---|---|
| A 자료·모형 | #5 #6 #7 #8, #2 의 문장 자료 | sonnet | 07 계약(자료 갱신) 워커가 끝난 뒤 먼저 |
| B 화면 | #1 #2 #3 #4 #11 #12, #6 의 화면 쪽 | sonnet | A 뒤. C 와 같이 돌려도 된다 |
| C 검사 | #9 #10, 위 모든 항목의 자동 검사 | sonnet | A 뒤. `npm run verify` 전체 통과는 B 가 합쳐진 뒤 메인이 확인 |

### 소유 파일

| 묶음 | 파일 |
|---|---|
| A | `src/model/`, `scripts/data/`(07 이 끝난 뒤), `data/curated/texts.json`·`policies.json`·`project-overrides.json`, `data/normalized/`, `public/data/`, `qa/baseline.json` |
| B | `src/components/`(`Legend.tsx`·`MapControls.tsx` 제외), `src/App.tsx`, `src/state/`, `src/data/`, `src/format.ts`, `src/styles/app.css` |
| C | `qa/policy.mjs`, `qa/e2e.mjs`, `qa/shot.mjs`, `qa/screenshots/`, `qa/lib/`(새로) |

- `package.json`, `vite.config.ts`, `docs/` 는 아무도 고치지 않는다. 고쳐야 하면 멈추고 보고한다.
- B 와 C 가 약속하는 이름: `.now__plain`, `.timeline__glossary`, `.timeline__open`, `.panel__foot strong`, `.list__count`(tabIndex −1). 이 이름을 바꾸지 않는다.

## A. 자료·모형

### #5 주민대표회의 승인 — 판정: 수용(설계 변경)

근거: 도시정비법 제47조(주민대표회의)와 제26조(공공시행자 지정)는 다른 절차다. 공공주택 특별법 제40조의13 은 복합지구 지정 뒤 주민대표회의를 두고 시장 승인을 받게 한다(둘 다 2026-12-24 국가법령정보센터에서 조문 확인).

1. `StepId` 에 `council` 을 더한다. `PHASE_OF_STEP.council = 'body'`, 기본 이름 「주민대표회의 구성」.
2. `STEP_OF_KIND['residents-council-approved'] = 'council'`. `council` 칸은 도심복합의 칸 순서에만 있다. 다른 유형에서는 이 사건이 칸 없이 「그 밖의 일」로 간다(기존 규칙: 방식에 없는 칸으로 가는 사건).
3. 도심복합 칸 순서: `plan → zone → council → project-plan → construction → completion`. `STEP_BY_TYPE['urban-complex']` 는 `{ plan: '후보지', zone: '복합지구 지정', 'project-plan': '복합사업계획 승인' }` (`developer` 항목 삭제).

완료 조건

- c-27031 의 `developer` 칸 날짜 2024-04-29, c-27002 는 2026-03-11, c-27033·c-27029 는 2021-01-11.
- c-385971 의 현재 칸 `council`, 큰 단계 `body`(그대로).
- 큰 단계별 건수는 그대로다. 현재 칸별: developer 8 → 7, council 0 → 1.

추가 시험(`src/model/stage.test.ts`)

- 공공 재개발: zone-designated + residents-council-approved + developer-designated → developer 칸 날짜는 지정일.
- 재개발에 zone-designated + residents-council-approved 만 있으면 현재 칸 `zone`, 방식 `undecided`(#6).
- 도심복합: zone-designated + residents-council-approved → 현재 칸 `council`.

### #6 특별정비의 시행 방식 — 판정: 수용(설계 변경)

근거: 노후계획도시 특별법 제19조(시행 2026-08-04, 법률 제21322호, 2026-12-24 조문 확인). ① 관계 법령에 따른 사업시행자가 시행한다. ② 동의 요건을 채우면 지정권자가 지방자치단체·공공기관·지방공사·토지등소유자 또는 조합·신탁업자 등을 시행자로 지정할 수 있다. 조합도 된다.

1. `Track = 'association' | 'public' | 'undecided'`. 화면 이름 `undecided`: 「시행 방식 자료 없음」.
2. `trackOf` 를 이 순서로 판정한다.
   1. 도심복합·주거환경개선·관리지역 → `public`.
   2. developer-designated 사건이 있거나 `publicDeveloper` → `public`.
   3. 재개발·특별정비이고 promotion-committee-approved 또는 association-established 사건이 있다 → `association`.
   4. 재개발·특별정비의 나머지 → `undecided`.
   5. 그 밖의 유형 → `association`(그대로).
3. `stepsFor`
   - 재개발·특별정비 `undecided`: `plan → zone`. 그 뒤 칸은 만들지 않는다.
   - 특별정비 `association`: `plan → zone → association → project-plan → management-plan → relocation → construction → completion → transfer`.
   - 특별정비 `public`: 지금과 같다.
4. `scripts/data/build.ts`: `undecided` 사업에 `zone` 뒤 칸으로 갈 사건(project-plan-approved 이후)이 있으면 오류로 멈춘다(「방식을 모르는데 인가 뒤 사건이 있습니다: id」). `byTrack` 집계에 `undecided` 를 넣는다. `shared.ts` 의 `track` 타입도 맞춘다.
5. `project-overrides.json`: n-bd17·n-bd22·n-bd33·n-bd34·n-bd38 의 `track` 을 `undecided` 로.
6. `qa/baseline.json`: `"byTrack": { "association": 46, "public": 19, "undecided": 5 }`.

완료 조건

- n-bd 5건: `stage.track = 'undecided'`, 칸은 plan·zone 둘, 현재 칸 `plan`(그대로).
- c-14003·c-14002·c-14001·c-13074: `public`, 현재 칸 `developer`(그대로).
- 재개발 19건의 방식은 바뀌지 않는다(공공 10, 조합 9).

추가 시험: 특별정비에 committee-review 만 → `undecided`, 칸 2개. 특별정비에 association-established → `association`, 칸에 `developer` 없음. `undecided` 에 project-plan-approved 를 넣은 자료로 build 가 멈추는지.

### #2 의 문장 자료(`data/curated/texts.json`)

`steps.council` 을 더하고, 유형별로 다른 문장을 `stepsByType` 에 둔다(`{ [유형]: { [칸]: { plain } } }`, 없으면 `steps` 의 문장). 문장은 아래 그대로.

| 자리 | plain |
|---|---|
| `steps.council`(name 「주민대표회의 구성」) | 소유자들의 뜻을 모아 전하는 주민대표회의가 꾸려져 시의 승인을 받은 단계입니다. 사업은 공공주택사업자가 맡습니다. |
| `stepsByType.special-zone.plan` | 시의 노후계획도시 정비 계획에 따라 정비를 준비하는 단계입니다. 아직 특별정비구역이 지정된 것은 아닙니다. |
| `stepsByType.special-zone.developer` | 이 구역의 사업을 맡을 사업시행자가 지정된 단계입니다. |
| `stepsByType.urban-complex.plan` | 복합지구로 지정할지 살펴볼 후보지로 뽑힌 단계입니다. 아직 지구가 지정된 것은 아닙니다. |
| `stepsByType.urban-complex.zone` | 도심 공공주택 복합지구로 지정된 단계입니다. |
| `stepsByType.urban-complex.project-plan` | 무엇을 어떻게 지을지 정한 복합사업계획이 승인된 단계입니다. |
| `stepsByType.management-area.plan` | 관리지역 후보지로 뽑힌 단계입니다. 아직 관리계획이 승인된 것은 아닙니다. |
| `stepsByType.management-area.zone` | 작은 정비사업들을 묶어 추진할 지역과 계획이 승인된 단계입니다. |
| `stepsByType.remodeling.project-plan` | 무엇을 어떻게 고쳐 지을지 정한 계획을 시가 승인한 단계입니다. |
| `stepsByType.remodeling.completion` | 공사가 끝나 시의 사용검사를 받은 단계입니다. |

### #7 용적률 줄의 건폐율 — 판정: 수용

완료 조건: 하대원동 119 의 `farLimit`(값과 `alternates`)에 건폐율 30.96 이 없다. 건폐율은 담을 칸이 없으므로 싣지 않는다. 규모 글을 읽는 규칙이 「건폐율」 뒤의 숫자를 용적률로 가져가지 않는다는 단위 시험 1건.

### #8 근거 법령과 연결 — 판정: 수용(일부는 조건부)

1. **G 의 2030 기본계획**: `build.ts` 가 `planRef` 사건을 원천과 무관하게 잇는다. 연결의 `source` 는 그 사건의 원천. plan-2030 은 10 → 17건(g-seonkyung2·g-cheonggu·g-ilseong·g-hwangsong·g-doosan·g-hanshin·g-nongol 추가, `source: 'G'`).
2. **조례**: `ordinance-seongnam.appliesTo` 를 `['redevelopment', 'reconstruction', 'residential-environment']` 로. 유형 규칙으로 36건에 잇는다(`basis: 'type-rule'`, `source: 'L'`). 요약 문장은 「성남시가 재개발·재건축·주거환경개선의 세부 기준을 정한 조례입니다. 건물이 얼마나 오래되어야 노후·불량 건축물로 보는지가 여기에 있습니다.」 근거: 조례 제1조·제5조·제37조·제38조(시행 2026-09-28, 조례 제4426호, 2026-12-24 확인).
3. **법 카드 2개 추가**(`kind: 'law'`, 유형 규칙 연결).

   | id | 이름 | 주소 | 시행일 | 잇는 유형 |
   |---|---|---|---|---|
   | `law-public-housing` | 공공주택 특별법 | `https://www.law.go.kr/법령/공공주택특별법` | 2026-09-08(법률 제21895호, 확인) | urban-complex 1 |
   | `law-housing` | 주택법 | `https://www.law.go.kr/법령/주택법` | 아래 조건 | remodeling 7 |

   - `law-public-housing` 요약: 「공공이 짓는 주택에 관한 법입니다. 도심 공공주택 복합사업의 후보지와 지구 지정, 계획 승인 절차가 여기에 있습니다.」 facts: 「후보지와 지구 — 후보지를 뽑아 알리고 복합지구로 지정함」 제40조의7 / 「계획 — 복합사업계획을 승인받아야 함」 제40조의8 / 「주민대표회의 — 지구 지정 뒤 꾸리고 시장의 승인을 받음」 제40조의13.
   - `law-housing` 요약: 「아파트를 헐지 않고 고쳐 넓히는 리모델링의 조합 설립과 허가 절차가 들어 있는 법입니다.」 facts: 「조합 — 리모델링을 하려고 주택조합을 만들 때 시장의 인가를 받음」 제11조 / 「허가 — 리모델링은 시장의 허가를 받아야 함」 제66조 / 「안전진단 — 증축형 리모델링은 안전진단을 받음」 제68조.
   - **주택법 시행일 조건**: 국가법령정보센터 첫 화면은 「시행 2026. 9. 8., 법률 제21902호」로 적지만 본문은 2027-03-09 시행 예정 판이 함께 걸려 있다. 워커가 주소를 열어 현행 판의 시행일이 2026-09-08 로 보이면 그 값을, 아니면 `{ state: 'missing', reason: 'not-collected' }` 로 둔다. 어느 쪽으로 했는지 보고한다.
4. **`law-old-town` 의 facts**: 「순서」를 「기본계획, 특별정비구역 지정, 사업 시행」(제6조, 제11조~제13조)로 고치고, 「사업시행자 — 관계 법령에 따른 시행자가 맡음. 소유자 과반수 등이 동의하면 지방자치단체·공공기관·조합·신탁업자 등을 시행자로 지정할 수 있음」(제19조)을 더한다.
5. `qa/baseline.json`: `policies` 11 → 13, `policyLinks` 101 → 152(유형 규칙 62 + 8 + 36 = 106, 그 밖 39 + 7 = 46).

받지 않는 것: 조문을 길게 옮기기, 주택법 시행령의 동의 비율, 리모델링·도심복합 칸 순서를 조문에 맞춰 다시 짜기(원천에 나온 사건만으로 둔다. `project-plan` 이름만 위 #5 대로 고친다).

### A 검사 명령

`npx tsc -b`, `npx vitest run`, `npm run data:build`. 정책 검사(`qa/policy.mjs`)의 허용 칸 목록은 C 가 고치므로 A 단계에서는 `stepsByType`·`council`·`undecided` 때문에 나는 실패만 남아야 한다. 그 밖의 실패는 보고한다.

## B. 화면

### #2 현재 단계의 쉬운 설명 — 판정: 수용

1. `src/data/load.ts`: `Texts` 에 `stepsByType?` 를 더하고 `stepPlain(texts, step, type)` 을 둔다. `ProcedureGuide` 도 이것을 쓴다.
2. `ProjectDetail` 「지금」: 단계 이름 바로 아래에 `<p class="now__plain">` 으로 그 칸의 쉬운 설명(16px, 본문 색). 단계 자료가 없으면 내지 않는다.
3. 중간 시트(390×844)에서 자리 만들기: 「지금 어디까지 왔나」와 단계 칩을 한 줄에, 「최근 일」 꼬리표와 내용을 한 줄에 둔다. 글자를 14px 아래로 줄이거나 말줄임하지 않는다.
4. `StageTimeline`: 칸 목록 바로 아래, 「그 밖의 일」 위에 접이 하나 `<details class="fold fold--block timeline__glossary">`, 요약 글 「단계 이름 풀이」. 펼치면 이 사업의 칸마다 이름과 쉬운 설명(`dl`). 칸마다 따로 단추를 달지 않는다.

완료 조건(390×844 중간 시트, 스크롤하지 않고)

- 은행주공, 수진2 생활권, 청구아파트에서 단계 이름과 `.now__plain` 전체가 시트 안에 보인다.
- 청구아파트에서 「아직 구역이 정해진 것은 아닙니다.」가 보인다.
- 설명이 두 줄인 사업은 「최근 일」 첫 줄도 보인다. 세 줄이라 넘치면 줄이지 말고 그대로 두고 보고한다.
- 높은 시트와 데스크톱에서 「단계 이름 풀이」를 키보드로 펼칠 수 있다.

### #6 화면 쪽

- `StageTimeline`: 방식이 `undecided` 이면 칸 목록 아래에 `<p class="notice timeline__open">` 「구역 지정 뒤의 절차는 조합이 맡는지, 사업시행자를 지정하는지에 따라 달라집니다. 이 사업은 어느 쪽인지 자료에 아직 없어 여기까지만 적었습니다.」
- `ProcedureGuide`: `PUBLIC_ONLY` 에서 특별정비를 뺀다. 시행 방식 고르기를 재개발과 특별정비에 보인다(조합 방식 / 공공·지정 시행). 유형을 바꿨을 때 기본값은 재개발 「조합 방식」, 특별정비 「공공·지정 시행」. 「시행 방식 자료 없음」은 고르는 단추로 내지 않는다.
- 완료 조건: 17구역 이매촌1 상세의 타임라인이 두 칸이고 위 문장이 보이며 「사업시행자 지정」이 없다. 제도 탭 특별정비에서 「조합 방식」을 고르면 「조합설립인가」 칸이 나온다. 금광2 도심복합의 「지금」은 「주민대표회의 구성」과 그 설명.

### #3 「법정 경계 아님」 — 판정: 수용

지도 위에 새 글을 얹지 않는다. 패널 아래 고정 문장을 고쳐 쓴다(`Panel.tsx`, 데스크톱도 같다).

> **점선 윤곽은 법정 경계가 아닙니다.** 공개 자료를 모은 참고용 지도이며 투자 판단 자료가 아닙니다.

- 첫 문장은 `<strong>`, 본문 색(`--ink`), 굵기 600. 둘째 문장은 지금 색. 크기는 지금 그대로(낮은 시트 13px, 그 밖 14px).
- `SourcesDialog` 의 참고용 문장도 둘째 문장으로 바꾼다.
- 완료 조건: 390×844 의 세 시트 높이 모두에서 범례를 열지 않고 첫 문장이 보인다. 아래 문장은 두 줄을 넘지 않고, 낮은 시트에서 필터 줄이 가려지지 않는다.
- 빈 동그라미(어림 위치) 안내는 범례와 상세에 그대로 둔다. 아래 문장에 넣으면 세 줄이 된다.

### #4 「값 다름」 — 판정: 수용

- 단추의 보이는 글: 「자료마다 다름」. `aria-label`: 「자료마다 다름: 기관 자료끼리 값이 다른 사업만 보기」.
- 켰을 때 고른 조건 칩: 「기관 자료끼리 값이 다른 사업만」(`aria-label` 「기관 자료끼리 값이 다른 사업만 조건 빼기」).
- 완료 조건: 390px 와 360px 에서 유형·단계·구를 2개씩 고른 상태로 필터 줄이 한 줄이고 가로로 넘치지 않으며 단추 높이 44px 이상. 화면에 「값 다름」이 남아 있지 않다.

### 메인이 수용한 항목의 완료 조건

- **#1**: 390×844 에서 동 표지를 누른 뒤, 그리고 제도 탭의 「관련 사업 지도에서 보기」·「지금 이 단계인 사업 n곳」을 누른 뒤 중간 시트에 사업 카드 1장 이상이 잘리지 않고 보인다. 안내 문장과 「전체 보기」도 함께 보인다.
- **#11**: 동 목록에서 필터나 정렬을 바꾼 뒤 「전체 보기」를 누르면 동 좁히기만 풀리고 필터·정렬은 남는다. 필터를 바꾸지 않았을 때의 브라우저 뒤로 가기는 지금처럼 동 목록 이전 화면으로 간다. 어느 경우든 주소의 해시와 화면이 같다.
- **#12**: 낮은 시트에서 보이지 않거나 잘린 단추는 Tab 으로 닿지 않는다. 누르면 사라지는 단추 뒤의 초점: 고른 조건 칩 → 다음 칩, 없으면 앞 칩, 그것도 없으면 그 묶음의 펼침 단추(「자료마다 다름」 칩은 그 단추, 「완료 제외」 칩은 「단계」). 안내의 「전체 보기」 → 건수 줄(`.list__count`, `tabIndex={-1}`). 어느 경우에도 초점이 `body` 로 떨어지지 않는다.

### B 검사 명령

`npx tsc -b`, `npx vitest run`, `npm run build`, 그리고 `npm run dev` 로 390×844 에서 위 완료 조건을 눈으로 본다.

## C. 검사

### #9 글자 크기 정적 검사 — 판정: 수용

`qa/policy.mjs` 의 6.1 검사가 선언 값을 px 로 셈한다. 판정 함수는 `qa/lib/font-size.mjs` 에 순수 함수로 둔다.

- `rem` 은 ×16. `px` 와 단위 없는 지도 글자 크기는 그대로.
- `min(...)`: 모든 인자가 13px 이상이어야 한다. `max(...)`: 절대 길이 인자 하나가 13px 이상이면 된다. `clamp(a, b, c)`: `a` 가 13px 이상.
- `vw`·`vh`·`%`·`em` 인자는 값을 모르는 것으로 본다. `min()` 안에 있으면 실패, `max()`·`clamp()` 에서는 절대 길이 하한이 있어야 통과. 홀로 쓴 `em`·`%` 는 1em·100% 이상만 통과.
- `calc()` 와 셈하지 못한 값은 실패로 알린다(건너뛰지 않는다).
- `font` 줄임 속성과 `--text*` 변수 선언도 같은 함수로 본다.
- 시험: `0.75rem`, `min(0.75rem, 14px)`, `clamp(11px, 2vw, 16px)`, `font: 600 .8rem/1.2 x`, `2vw`, `0.9em` 은 실패. `0.8125rem`, `min(0.8125rem, 17px)`, `max(13px, 2vw)`, `clamp(13px, 2vw, 16px)` 는 통과. 지금 `src/` 는 통과해야 한다. 걸리면 값을 고치지 말고 보고한다.

### #10 원문 대조 — 판정: 수용

POLICY 5.2 를 「이력 한 줄의 어느 13자 연속」으로 바꿨다. 판정 함수는 `qa/lib/copy-check.mjs`.

1. **고르기**: 이력 줄과 견줄 문자열 양쪽에서 공백·숫자·문장부호를 빼고 한글과 로마자만 남긴다(날짜·번지·건수 때문에 걸리거나 빠져나가지 않게).
2. **견주기**: 고른 이력 줄의 길이 13 인 모든 조각 가운데 하나라도 견줄 문자열에 들어 있으면 걸린다. 견줄 곳은 지금과 같다(`data/normalized`, `data/curated`, `public/data` 의 모든 문자열).
3. **빼는 조각**: 조각 전체가 아래 「이름」 하나의 안에 들어가면 세지 않는다. 이름은 자료에서 읽는다 — 제도 이름(`Policy.name`), 원천 이름과 제공 기관(`sources.json`), 사업의 화면 이름·공식 이름, 주소 칸(`location.address.*`, 구·동 이름), 유형·칸의 화면 이름(`texts.json` 의 `name`).
4. **고정 허용 목록**: 그래도 걸리는 행정 용어는 `qa/lib/copy-check.mjs` 의 목록에 한 줄씩 까닭과 함께 둔다. 15개를 넘기지 않는다. 문장(서술어가 있는 글)은 넣지 못한다. 목록을 늘리는 변경은 `docs/decisions.md` 에 남긴다.
5. C 원본이 없으면 지금처럼 「원본 없음, 건너뜀」.

시험(지어낸 이력 줄로): 가운데 13자를 품은 문자열은 걸린다. 12자는 걸리지 않는다. 날짜만 바꾼 복사는 걸린다. 제도 이름 안에만 있는 13자는 걸리지 않는다. 지금 자료가 통과해야 한다. 걸리면 자료를 고치지 말고 걸린 곳과 길이만(원문 없이) 보고한다.

### A·B 변경에 따르는 검사

- `qa/policy.mjs`: 허용 칸에 `stepsByType`·`council`, 방식 값 `undecided`. 고정 문장 `FIXED` 를 「공개 자료를 모은 참고용 지도이며 투자 판단 자료가 아닙니다.」 로. 꼭 있어야 하는 글에 「점선 윤곽은 법정 경계가 아닙니다」(`Panel.tsx`).
- `qa/e2e.mjs`(390×844 터치, 필요한 것은 1440×900 도): B 의 완료 조건마다 시나리오 하나 — #1, #2(세 사업), #3(세 높이·두 줄 이하), #4(390·360), #6(이매촌1·금광2·제도 탭), #11, #12. 「값 다름」 6곳 시나리오는 새 글자로 고친다.
- 자료 검사: c-27031·c-27002 의 developer 칸 날짜, `byTrack`, plan-2030 17건, 하대원동 119 의 `farLimit`.
- `qa/shot.mjs`: 캡처에 `mobile-undecided-detail`(17구역 이매촌1), `mobile-lens-list` 를 더하고 전부 다시 찍는다.

### C 검사 명령

`node qa/policy.mjs`, 시험 파일(`node --test qa/lib/`), B 가 합쳐진 뒤 `npm run verify`.

## 하지 말 것

- 기대값이 실제와 다르면 기대값을 고치지 않는다. 어느 줄에서 갈렸는지 보고한다.
- 조문을 길게 옮기지 않는다. 원천 이력 문장을 시험·보고에 옮기지 않는다.
- 13px 아래 글자, 지도 위 안내 띠, 칸마다 달린 도움말 단추를 만들지 않는다.
- 커밋·push·이슈 댓글은 메인 세션이 한다.

## 보고에 적을 것

바꾼 것 / 돌린 검사와 결과 / 돌리지 못한 검사. A 는 주택법 시행일을 어느 쪽으로 했는지, C 는 고정 허용 목록에 넣은 낱말과 까닭.
