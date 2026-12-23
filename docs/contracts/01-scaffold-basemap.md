# 01 뼈대와 바탕 지도

권장 모델: **sonnet** · 묶음 1 · 02 와 동시에 가능

## 목표

대피지도의 3D 지도 뼈대를 복사해, 사업 자료 없이 **성남 3D 바탕 지도만 뜨는 앱**을 만든다. 뒤 계약이 쓸 설정, 명령, 색 토큰, 지도 접점을 여기서 정한다.

## 읽을 파일

- `AGENTS.md`, `docs/POLICY.md` 5절·6절
- `docs/DESIGN.md` 4.1, 9절, 10절(가져올 것·고칠 것·버릴 것 목록)
- 원본(읽고 복사만): `../seongnam-shelter-3d` 의 `package.json`, `vite.config.ts`, `index.html`, `tsconfig*.json`, `.oxlintrc.json`, `src/main.tsx`, `src/config/city.ts`, `src/map/*`, `scripts/lib/geo.ts`, `scripts/build-map.ts`, `scripts/build-font.ts`, `scripts/types.d.ts`, `qa/verify.mjs`, `data/source/`

## 소유 파일

`package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `.oxlintrc.json`, `vite.config.ts`, `index.html`, `public/icon.svg`, `src/main.tsx`, `src/App.tsx`(빈 지도만), `src/config/city.ts`, `src/styles/tokens.css`, `src/styles/tokens.test.ts`, `src/assets/`, `src/map/palette.ts`, `src/map/style.ts`, `src/map/MapController.ts`, `src/map/icons.ts`, `scripts/lib/geo.ts`, `scripts/types.d.ts`, `scripts/build-map.ts`, `scripts/build-font.ts`, `data/source/basemap/`, `public/tiles/`, `qa/verify.mjs`, `README.md`

## 할 일

1. DESIGN 10절의 「그대로 가져온다」「고쳐서 가져온다」 가운데 위 소유 파일에 해당하는 것을 복사하고 고친다. 「버린다」에 있는 것은 가져오지 않는다.
2. 바탕 원천을 `data/source/basemap/` 로 복사한다: `osm-boundary.json.gz`, `osm-land.json.gz`, `osm-roads.json.gz`, `osm-pois.json.gz`, `dem/*.png`, `drive-openmap.bin`, `drive-infill.bin`. `data/source/basemap/SOURCE.md` 에 원천별 제공처·이용 조건과 「대피지도 보관본을 2026-12-23 에 복사함, 내려받은 날 기록 없음」을 적는다. `scripts/lib/geo.ts` 의 `src()` 가 이 폴더를 보게 한다.
3. `package.json`. 의존성은 대피지도와 같은 판. 스크립트는 **아래 이름 그대로** 한꺼번에 둔다(뒤 계약이 만들 파일을 가리키는 것 포함).

   | 이름 | 명령 |
   |---|---|
   | `dev` | `vite --port 5174 --strictPort` |
   | `preview` | `vite preview --port 4174 --strictPort` |
   | `typecheck` | `tsc -b` |
   | `lint` | `oxlint src scripts vite.config.ts --deny-warnings` |
   | `test` | `vitest run` |
   | `build` | `tsc -b && vite build` |
   | `map:build` | `tsx scripts/build-map.ts` |
   | `font:build` | `tsx scripts/build-font.ts` |
   | `data:normalize` | `tsx scripts/data/normalize.ts` |
   | `data:build` | `tsx scripts/data/build.ts` |
   | `qa` | `node qa/e2e.mjs` |
   | `verify` | `node qa/verify.mjs` |
   | `verify:quick` | `node qa/verify.mjs --quick` |

4. `scripts/build-map.ts`: 대피시설 의존을 지우고 그대로 타일을 만든다. 건물 번호(`id: i + 1`)와 순서는 바꾸지 않는다(03 이 이 번호로 건물을 잇는다). `npm run map:build` 로 `public/tiles/` 를 만든다.
5. `src/styles/tokens.css`: DESIGN 9절의 색·글자·모양 토큰 전부를 CSS 변수로. 이름은 DESIGN 표의 이름 그대로, 단계 색은 `--phase-plan` `--phase-zone` `--phase-body` `--phase-approval` `--phase-works` `--phase-done` `--phase-unknown` `--phase-halted`.
6. `src/styles/tokens.test.ts`: 토큰 파일을 읽어 대비를 계산한다. DESIGN 9절·4.2 표의 글자 조합은 4.5 이상, 단계 색과 지도 땅색은 3 이상이되 `plan`·`works`·`unknown` 은 예외로 두고 대신 테두리색(`--navy`)과 땅색이 3 이상인지 본다.
7. `src/map/palette.ts`, `style.ts`: DESIGN 9절 「지도 색」. 낮 화면 하나. 밤·가로등·그늘 레이어 삭제. 건물 색은 `feature-state` 의 `phase` 가 있으면 그 단계 색, 없으면 높이별 회청색(04 가 이어받아 쓴다. 여기서는 식만 넣어 둔다).
8. 지도 접점(`src/map/api.ts`)은 03 이 만든다. 여기서는 만들지 않는다. 그 모양은 `03-data-pipeline.md` 에 적혀 있으니, `MapController` 의 메서드 이름을 거기에 맞춰 둔다.
9. `src/map/MapController.ts`: 지도 만들기, 카메라, 여백, 탑뷰·입체, 확대·축소, 정리만 남긴다. `setPadding`, `setView('top' | 'tilt')`, `zoomBy(1 | -1)`, `focus('home')`, `destroy` 를 구현한다. 사업 관련 메서드는 넣지 않는다(04 가 더한다). 첫 화면은 중심 `[127.150, 37.440]`, 확대 12.6, 탑뷰.
10. `src/App.tsx`: 지도 하나와 화면 오른쪽 아래 「© OpenStreetMap 기여자」(14px)만.
11. `qa/verify.mjs`: 타입·린트·단위 테스트 → 빌드까지. 정책·브라우저 단계는 파일이 없으면 「아직 없음」이라고 알리고 건너뛴다(06 이 채운다). 포트 `QA_PORT` 기본 48290.
12. `README.md`: 무엇인지, 참고용이라는 것, 실행 방법, 바탕 건물 타일이 저장소에 없을 수 있다는 것과 만드는 법, 대피지도와의 관계. 한 화면 분량.

## 하지 말 것

- 대피지도 폴더에서 쓰기·설치·빌드·서버 실행.
- 서비스워커, manifest, 밤 화면, 그늘, 경로, 대피시설 코드를 들여오기.
- `src/model/`, `src/components/`, `scripts/data/`, `public/data/` 를 만들기.
- 바깥 타일·글꼴·분석 도구 주소를 넣기. 화면이 뜬 뒤 바깥으로 나가는 요청은 0건이어야 한다.
- 커밋·push.

## 완료 기준

- `npm install` 뒤 `npm run map:build` 가 타일을 만들고, 건물 36,420동이라고 알린다.
- `npm run dev` → http://localhost:5174 에 성남 3D 바탕 지도가 뜬다. 땅은 `#e9edf3`, 건물은 회청색, 종이 같은 누런 기가 없다. 마우스로 기울이기·돌리기·확대가 된다(단추는 04 가 만든다).
- `npm run typecheck`, `npm run lint`, `npm test`(토큰 대비 포함), `npm run build` 통과.
- `git status --short --ignored` 에서 `data/source/basemap/drive-*.bin` 과 `public/tiles/city/` 가 무시된 것으로 나온다.
- 소유 파일 밖을 고치지 않았다.

## 검사 명령

```sh
npm install
npm run map:build
npm run typecheck && npm run lint && npm test && npm run build
npm run dev   # 5174 에서 눈으로 확인하고 끈다
git status --short --ignored | grep -E 'drive-|tiles/city'
```

## 보고에 적을 것

바꾼 파일, 돌린 검사와 결과, 못 돌린 검사, 대피지도와 달라진 의존성이 있으면 그것, 건물·타일 크기.
