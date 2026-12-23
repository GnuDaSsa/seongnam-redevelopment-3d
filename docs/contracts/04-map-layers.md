# 04 지도 표현

권장 모델: **sonnet** · 묶음 3 · 01, 03 이 끝난 뒤 · 05 와 동시에 가능

## 목표

사업 70건을 지도에 그린다. 위치 정확도 세 등급이 **서로 다른 모양**으로 보이고, 단계가 색과 글로 읽히고, 경계처럼 보이는 것은 하나도 없다.

## 읽을 파일

- `AGENTS.md`, `docs/POLICY.md` 2절·6절
- `docs/DESIGN.md` 4절 전부, 9절
- `docs/DATA_MODEL.md` 3절(`ProjectLocation`, `StageState`), 8.2~8.4
- `src/map/api.ts`(바꾸지 않는다), `src/map/MapController.ts`·`style.ts`·`palette.ts`(01 의 결과), `public/data/*`(03 의 결과)
- 참고: 대피지도의 `src/map/MapController.ts`(건물 `feature-state`, 눌림 처리, 묶음 표시)

## 소유 파일

`src/map/ProjectLayers.ts`, `src/map/MapController.ts`(이어받음), `src/map/style.ts`(이어받음), `src/map/icons.ts`(이어받음), `src/map/*.test.ts`, `src/components/Legend.tsx`, `src/components/MapControls.tsx`, `dev-map.html`, `src/dev/map-preview.tsx`

## 할 일

1. `MapController` 가 `MapApi` 를 모두 구현한다. 사업 레이어는 `ProjectLayers.ts` 로 나눈다.
2. 등급별 표현(DESIGN 4.3).
   - `outline`: `project-shapes.geojson` 의 면을 단계 색 35% 로 칠하고 남색(`#17305c`) **점선** 테두리(`line-dasharray`). 면 안의 건물은 `buildingIds` 로 `feature-state` 의 `phase` 를 주어 단계 색으로 세운다.
   - `point`: `anchor` 에 지름 22px 원(단계 색, 남색 테두리 1.5px)과 둘레의 옅은 테 44px. 화면 크기 고정. 건물 강조 없음. `method` 가 `lot-near` 인 13건은 속을 비우고 단계 색 테두리 4px 로 그린다(DESIGN 4.3).
   - `dong`: 사업별 표시 없음. `dongs` 의 점마다 묶음 표지 하나(「금광동 1곳」, 흰 바탕·남색 테두리·남색 글자, 14px 이상).
3. 이름표: outline·point 에 화면 이름과 단계 이름 두 줄, 13px 이상, 흰 테두리. 확대 11.5 미만에서는 감춘다. 겹치면 이름표만 솎고 도형은 남긴다.
4. `setVisible`: 빠진 사업의 도형·점·건물 색을 지우고, 동 표지의 숫자를 다시 센다. 0 이면 표지를 감춘다.
5. `select`: 고른 사업의 면·건물을 진하게, 다른 사업 도형은 55%. 바탕 건물은 그대로.
6. `focus`: outline 은 면이 다 보이게, point 는 확대 15.5, 동은 14, `'home'` 은 첫 화면. 패널 여백(`setPadding`)을 반영한다. 움직임 줄이기 설정이면 바로 옮긴다.
7. 눌림: 도형·점 → `onSelectProject`, 표지 → `onSelectDong`, 빈 곳 → `onClear`. 겹친 곳에서는 point 가 outline 보다 먼저.
8. 입체로 기울였을 때 점과 표지가 건물에 가리지 않게 한다.
9. `Legend.tsx`: 단계 색 여섯(+ 「단계 자료 없음」)과 위치 표시 넷(윤곽, 점, 어림한 점, 동 표지). 글은 DESIGN 4.3 의 것. 휴대전화에서는 단추로 접힌다(접고 펴는 상태는 부모가 준다).
10. `MapControls.tsx`: 탑뷰·입체, 확대·축소. 44px 이상, 이름표(`aria-label`) 있음.
11. `dev-map.html` + `src/dev/map-preview.tsx`: 패널 없이 지도·범례·조작 단추만 띄우는 확인용 쪽. `public/data` 를 읽어 `setData` 하고, 주소 뒤 `?select=c-27001` 로 고른 상태를 볼 수 있게 한다. 06 의 화면 캡처에도 쓴다.
12. 테스트(`src/map/*.test.ts`, 브라우저 없이): 등급별로 어떤 자료가 어느 레이어 원천으로 가는지 나누는 순수 함수를 따로 두고 검사한다. dong 등급이 점·면 원천에 들어가지 않는지, `buildingIds` 가 outline 에서만 쓰이는지, 필터 뒤 동 표지 숫자.

## 하지 말 것

- 실선 테두리, 면적만 한 원, 점 둘레 완충 면, 건물 묶음을 감싸는 면, 동 경계 면.
- point·dong 등급의 건물을 단계 색으로 바꾸기. 가상의 새 건물이나 계획 층수 세우기.
- 13px 보다 작은 이름표, 일련번호·좌표 같은 장식 글.
- `src/map/api.ts` 바꾸기(바꿔야 하면 멈추고 알린다). `src/App.tsx`, `src/components/` 의 다른 파일, `public/data/`, `package.json` 고치기.
- 바깥 타일·글꼴·그림 주소. 커밋·push.

## 완료 기준

- `http://localhost:5174/dev-map.html` 에서: 점선 윤곽이 있는 사업 19곳(단지 면 31개), 원 47곳(채운 원 34, 빈 원 13), 동 표지 4개(숫자의 합 4)가 보인다. 은행주공(`c-27001`)의 건물이 금색(이주·공사)으로 서 있다.
- 실선 테두리가 없다. dong 등급 사업의 점이 없다.
- 유형을 「가로주택정비」만 남기는 `setVisible` 을 주면 원 13곳과 동 표지(양지동 1)만 남는다.
- 390px 너비에서도 이름표와 표지가 읽히고 범례가 접힌다.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` 통과.

## 검사 명령

```sh
npm run typecheck && npm run lint && npm test && npm run build
npm run dev   # /dev-map.html , /dev-map.html?select=c-27001 을 1440 과 390 너비로 본다
```

## 보고에 적을 것

바꾼 파일, 검사 결과, 눈으로 본 것(윤곽·원·표지 수), 겹침이나 가림이 남은 곳, 못 돌린 검사.
