# 계약

계약 하나가 워커 하나의 일이다. 워커는 계약에 적힌 **소유 파일만** 만들고 고친다. 공통 규칙은 `AGENTS.md`, 우선하는 규칙은 `docs/POLICY.md`.

## 묶음과 순서

워커는 모두 여섯, 한 번에 둘까지 돌린다.

| 묶음 | 계약 | 권장 모델 | 앞서 끝나야 하는 것 | 같이 돌려도 되는 것 |
|---|---|---|---|---|
| 1 | [01 뼈대와 바탕 지도](01-scaffold-basemap.md) | sonnet | 없음 | 02 |
| 1 | [02 손으로 옮기는 자료](02-curated-content.md) | haiku | 없음 | 01 |
| 2 | [03 자료 변환](03-data-pipeline.md) | sonnet | 01, 02 | 없음 |
| 3 | [04 지도 표현](04-map-layers.md) | sonnet | 01, 03 | 05 |
| 3 | [05 패널](05-panels.md) | sonnet | 01, 03 | 04 |
| 4 | [06 검사 하네스](06-verify-harness.md) | sonnet | 04, 05 | 없음 |
| 5 | [07 자료 갱신](07-data-update.md) | sonnet | 06 | 없음 |
| 6 | [08 검토 r1 반영](08-review-r1.md) A 자료·모형 | sonnet | 07 | 없음 |
| 6 | 08 B 화면 · C 검사 | sonnet | 08 A | 서로 |

```
01 ─┐
    ├─▶ 03 ─┬─▶ 04 ─┐
02 ─┘       └─▶ 05 ─┴─▶ 06 ─▶ 소유자에게 로컬 화면
```

## 파일 소유

겹치지 않는다. 「이어받음」은 앞 계약이 끝난 뒤에만 넘어간다.

| 경로 | 소유 |
|---|---|
| `package.json`, `package-lock.json`, `tsconfig*.json`, `.oxlintrc.json`, `vite.config.ts`, `index.html`, `public/icon.svg` | 01 |
| `src/main.tsx`, `src/config/`, `src/styles/tokens.css`, `src/styles/tokens.test.ts`, `src/assets/` | 01 (글꼴 파일은 06 이 마지막에 다시 만든다) |
| `src/map/palette.ts` | 01 |
| `src/map/api.ts` | 03 (계약에 적힌 글자 그대로) |
| `src/map/style.ts`, `src/map/MapController.ts`, `src/map/icons.ts` | 01 → 04 이어받음 |
| `src/App.tsx` | 01(빈 지도만) → 05 이어받음 |
| `scripts/lib/`, `scripts/types.d.ts`, `scripts/build-map.ts`, `scripts/build-font.ts` | 01 |
| `data/source/basemap/`, `public/tiles/` | 01 |
| `qa/verify.mjs`, `README.md` | 01 → 06 이어받음 |
| `data/curated/extra-projects.json`, `policies.json`, `sources.json`, `texts.json`, `docs/DATA.md`, `LICENSE-DATA.md` | 02 |
| `src/model/`, `scripts/data/`, `data/curated/location-links.json`, `data/curated/project-overrides.json`, `data/normalized/`, `public/data/`, `qa/baseline.json` | 03 |
| `src/map/ProjectLayers.ts`, `src/map/*.test.ts`, `src/components/Legend.tsx`, `src/components/MapControls.tsx`, `dev-map.html`, `src/dev/` | 04 |
| `src/components/` 의 나머지, `src/data/`, `src/state/`, `src/format.ts`, `src/styles/app.css` | 05 |
| `qa/policy.mjs`, `qa/e2e.mjs`, `qa/review.mjs`, `qa/shot.mjs`, `qa/screenshots/`, `.github/` | 06 |
| `docs/`(위 표에 없는 것), `AGENTS.md`, `.gitignore` | 메인 세션·설계 |

- `package.json` 의 스크립트 이름은 01 이 한꺼번에 정해 둔다. 뒤 계약은 `package.json` 을 고치지 않는다. 새 의존성이 필요하면 멈추고 메인 세션에 알린다.
- 워커는 커밋하지 않는다. 메인 세션이 계약의 검사 명령을 다시 돌려 본 뒤 합치고 `docs/harness-state.json` 을 고친다.
- 무거운 명령(빌드, 브라우저 검사)은 동시에 둘까지.

## 계약의 모양

목표 / 읽을 파일 / 소유 파일 / 할 일 / 하지 말 것 / 완료 기준 / 검사 명령 / 권장 모델 / 보고에 적을 것.
