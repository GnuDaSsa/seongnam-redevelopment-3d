# 07 자료 갱신 (`npm run data:update`)

소유자 결정: 매주 확인하고, 승인한 뒤 반영한다. `data:update` 는 작업 폴더까지만 바꾼다. PR 은 매주 도는 `scripts/weekly-update.mjs` 가 만들고, 병합은 사람이 한다.

## 소유 파일

`scripts/data/city-parse.ts`(HTML 읽기) · `fetch-city.ts`(받기) · `compare.ts`(비교·멈춤·보고) · `update.ts`(명령) · `update.test.ts`

## 하는 일

1. 시청 「도시사업 현황」(목록·상세)과 리모델링 표를 받는다. 1초 간격 한 번에 하나, 실패는 2번까지 다시. robots.txt 가 막은 경로와 넘겨 보내기는 따라가지 않는다. 원 HTML·추가정보·전화번호는 저장하지 않는다.
2. 임시 폴더에 두고 보관본과 견준다. 멈춤이 없고 바뀐 것이 있으면 이전 판을 `data/local/history/<날짜>/` 에 남기고 덮은 뒤 `data:normalize` → `data:build` → `font:build`.
3. 보고: `data/local/update/<날짜>.md`(원천 글 포함, 로컬 전용), `<날짜>.pr.md`(사실값과 링크만, PR 본문용).

## 옵션

- `-- --dry-run` 받고 비교만. 보고도 임시 폴더에만 쓴다.
- `-- --touch` 바뀐 것이 없을 때 「확인한 날」을 갱신한다.
- `-- --from <폴더>` 네트워크 없이 `projects.json`(과 `remodeling.json`, `problems.json`)으로 비교한다.

## 종료 코드

| 코드 | 뜻 |
|---|---|
| 0 | 바뀐 것 없음 |
| 10 | 바뀐 것 있음(dry-run 이 아니면 반영함) |
| 11 | 반영함. `qa/baseline.json` 과 다르므로 까닭을 적고 고쳐야 함 |
| 21 | 멈춤: 새 이력 줄을 분류하지 못함 |
| 22 | 멈춤: 단계 후퇴 |
| 23 | 멈춤: 사업이 사라짐 |
| 24 | 멈춤: 위치의 동이 바뀜 |
| 25 | 멈춤: 목록 건수가 20% 이상 다름 |
| 26 | 멈춤: 쪽 구조가 다르거나 있던 칸이 빔 |
| 30 | 반영 실패, 이전 판으로 되돌림 |
| 1 | 실행 오류(받기 실패, 로컬 원천 없음 등) |

멈춤이 여럿이면 가장 작은 번호. 보고에는 모두 적는다.

## 사람이 할 일

- 새 사업·새 단지는 `data/curated/` 에 넣어야 지도에 나온다.
- 건수가 바뀌면 `qa/baseline.json`, `src/model/expected.ts` 등 기대값과 문서를 함께 고치고 `npm run verify`.

## 매주 돌리기 (`node scripts/weekly-update.mjs`)

- 전용 사본 `UPDATE_DIR`(기본: 작업 폴더 옆 `.seongnam-redevelopment-update`)에서 `origin/main` 을 받아 돈다. 로컬 전용 원천만 `MAIN_DIR` 에서 복사한다. 기록은 `UPDATE_DIR/logs/`.
- 비교 기준은 마지막으로 승인된 판(`UPDATE_DIR/state/approved.json`, 처음 한 번 `MAIN_DIR` 에서 가져온다). PR 이 합쳐진 것을 확인하면 새 판을 승인 판으로 올리고 `MAIN_DIR` 의 시청 `projects.json` 하나를 바꾼다(옛 판은 `data/local/history/`). 닫힌 PR 의 판은 버린다. `data-update` PR 이 열려 있으면 「승인 대기」로 끝낸다.
- 0: 기록만. 10·11: `verify:quick` 뒤 `data-update/<날짜>` 브랜치와 PR(11·검사 실패는 draft). 21~26·30: 같은 까닭의 열린 이슈가 없으면 이슈. 그 밖의 실행 오류: 두 번 이어지면 이슈.
- 자동 병합·`main` push·force push 는 하지 않는다. 공개되는 글에서는 로컬 경로·전화번호·전자우편을 거른다.
- `--dry-run`: 비교까지만 하고 만들 PR·이슈를 보여 준다. 사본은 만들거나 맞춘다.
- `--print-plist`: 매주 월요일 10:00 launchd 설정을 출력한다(설치하지 않는다). 시험한 뒤 `~/Library/LaunchAgents/com.gnudassa.seongnam-redevelopment-update.plist` 에 저장하고 `launchctl bootstrap gui/$(id -u) <파일>`.
