# 03 자료 변환

권장 모델: **sonnet** · 묶음 2 · 01, 02 가 끝난 뒤

## 목표

원천과 손으로 옮긴 자료에서 앱이 읽는 자료를 만든다. 이 계약이 이 프로젝트의 중심이다: 사건 분류, 단계 판정, 위치 등급이 모두 여기서 정해진다. 결과는 `docs/DATA_MODEL.md` 의 기대 건수와 8.6 기준표에 맞아야 한다.

## 읽을 파일

- `AGENTS.md`, `docs/POLICY.md` 1·2·4·5절
- `docs/DATA_MODEL.md` **전부**
- `data/source/*/SOURCE.md` 와 실제 자료, `data/curated/*.json`(02 의 결과)
- `scripts/lib/geo.ts`(01 의 결과. `loadDriveBuildings`, `readGz`, `inRing`, `areaM2`, `dist` 를 가져다 쓴다)

## 소유 파일

`src/model/`(`types.ts`, `classify.ts`, `stage.ts`, `location.ts`, `labels.ts`, 테스트), `src/map/api.ts`, `scripts/data/`(`normalize.ts`, `build.ts`, 도우미), `data/curated/location-links.json`, `data/curated/project-overrides.json`, `data/normalized/projects.json`, `public/data/`(`projects.json`, `project-shapes.geojson`, `dongs.json`, `policies.json`, `sources.json`, `texts.json`), `qa/baseline.json`

## 할 일

### 1. 타입과 접점

- `src/model/types.ts`: DATA_MODEL 3절을 그대로.
- `src/map/api.ts`: 아래를 **글자 그대로**. 04 가 구현하고 05 가 쓴다.

```ts
import type { FeatureCollection } from 'geojson'
import type { ProjectFile } from '../model/types.ts'

export interface DongBadge { dong: string; gu: string; point: [number, number]; count: number }
export interface MapEvents {
  onReady(): void
  onSelectProject(id: string): void
  onSelectDong(dong: string): void
  /** 빈 곳을 눌렀을 때 */
  onClear(): void
}
export interface MapApi {
  setData(file: ProjectFile, shapes: FeatureCollection, dongs: DongBadge[]): void
  /** 필터를 통과한 사업 id. 나머지는 지도에서 사라지고 동 표지의 숫자도 줄어든다. */
  setVisible(ids: ReadonlySet<string>): void
  select(id: string | null): void
  focus(target: { projectId: string } | { dong: string } | 'home'): void
  setPadding(padding: { top: number; right: number; bottom: number; left: number }): void
  setView(view: 'top' | 'tilt'): void
  zoomBy(delta: 1 | -1): void
  destroy(): void
}
```

### 2. 연결표 두 개 (사람이 적는 자료)

`data/curated/project-overrides.json` — 70건 모두. DATA_MODEL 8.6 기준표의 id, 화면 이름, 유형, 방식, 구, 동을 옮기고 아래를 더한다.

- `subtype`: c-26018·c-26017 은 `urban`, c-385991·c-385990·c-385989·c-385988·c-385974 는 `life-zone`, c-14003·c-14002·c-13074 는 `combined`.
- `adminDong`: c-27033 「신흥1동」, c-27031 「신흥3동」, c-385971 「금광2동」.
- C ↔ G 이름(G 의 `정비구역명` 글자 그대로. 24쌍): c-27030 태평3 · c-26016 삼익상대원아파트 · c-27006 단대동 · c-27025 신흥(신흥주공+통보8차) · c-27004 금광1 · c-27005 중1 · c-27032 신흥2 · c-26018 도환중1 · c-27028 산성 · c-26017 도환중2 · c-27003 상대원2 · c-26048 `성지?궁전아파트`(물음표가 자료에 들어 있다) · c-27001 은행주공아파트 · c-27029 수진1 · c-27002 상대원3 · c-13073 은행동현대아파트 · c-27026 미도아파트 · c-26014 성남동현대아파트 · c-26015 삼익금광아파트 · c-26011 은행2지구 · c-27033 신흥1 · c-26013 단대 · c-26012 중3 · c-27031 신흥3.
- C ↔ M 이름(M 의 `구역명칭`. 11쌍): c-27033 신흥1 · c-27031 신흥3 · c-27029 수진1 · c-27030 태평3 · c-27002 상대원3 · c-26017 도환중2 · c-26048 성지궁전아파트 · c-27001 은행주공아파트 · c-27003 상대원2 · c-27028 산성 · c-26018 도환중1.
- G 에만 있는 7건: g-seonkyung2 선경상대원2차아파트 · g-cheonggu 청구아파트 · g-ilseong 일성아파트 · g-hwangsong 시영(황송마을)아파트 · g-doosan 두산아파트 · g-hanshin 한신아파트 · g-nongol 선경논골아파트.

`data/curated/location-links.json` — 기준표의 「연결」 칸이 `–` 가 아닌 37건.

```json
{ "links": [
  { "projectId": "c-27001", "method": "complex", "osm": ["way/240482776"], "evidence": "lot-R-name" },
  { "projectId": "c-385989", "method": "street", "road": "논골로47번길", "evidence": "lot-R-road" },
  { "projectId": "c-17050", "method": "landmark", "poi": "성남여자중학교", "direction": "서", "evidence": "source-text" },
  { "projectId": "c-14004", "method": "landmark", "poi": "단대오거리", "direction": "남", "evidence": "source-text" },
  { "projectId": "c-27032", "method": "buildings", "namePrefix": "산성자이푸르지오", "evidence": "source-text" },
  { "projectId": "c-26014", "method": "building", "osm": ["way/468206327"], "evidence": "R-road-O-addr" }
] }
```

- `evidence` 는 정해진 낱말만: `lot-R-name`(지번이 R·A 의 그 단지), `lot-R-road`(지번이 같은 R 행의 도로명), `source-road`(원천이 도로명으로 적음), `R-road-name`(원천 도로명주소가 R 의 그 단지), `R-road-O-addr`, `source-text`(원천 위치 글에 이름이 있음), `name-number`(마을 이름과 단지 번호가 같음), `osm-name`(O 면 이름이 사업 이름과 같음. 상대원2구역), `group-name-area`(마을 이름 묶음 + 면적 검사), `group-name`(마을 이름 묶음, 원천에 면적 없음).
- 도로 이름으로 이은 9건 가운데 c-27029·c-27004·c-26011·c-27006 은 `source-road`, c-385989·c-26016·c-26003·c-17054·c-17051 은 `lot-R-road`.
- 연결표에 적힌 OSM 번호·도로 이름·시설 이름이 자료에 없으면 변환을 멈추고 무엇이 없는지 알린다.

### 3. `scripts/data/normalize.ts` → `data/normalized/projects.json`

- C(`projects.json`)·G·M 을 읽어 70건의 사실값을 만든다. 02 의 `extra-projects.json` 12건을 합친다.
- 사건 분류는 `src/model/classify.ts` 에 두고 DATA_MODEL 5절의 규칙표를 **순서까지 그대로** 구현한다. 줄 읽기(5.1), 나누기(5.2), 덧붙이는 값(5.3)을 모두.
- 규모 글 읽기는 DATA_MODEL 9절.
- 중간 자료에는 원문 문장을 남기지 않는다. 사건은 `ProjectEvent` 의 칸만 가진다.
- C 또는 G 가 로컬에 없으면 「원천 없음, 기존 중간 자료를 그대로 둔다」고 알리고 종료 코드 0. 중간 자료를 지우거나 비우지 않는다.
- 변환 기록을 표준 출력에 남긴다: 읽은 줄, 사건 아닌 줄, 나뉜 줄, 겹쳐 줄어든 사건, 남은 사건, 종류별 건수, `other` 로 간 줄의 **사업 id 와 날짜만**(문장은 찍지 않는다).

### 4. `scripts/data/build.ts` → `public/data/`

- `stage`(`src/model/stage.ts`): DATA_MODEL 4절·6절. `asOf` 는 `sources.json` 의 `retrieved` 가운데 가장 늦은 날.
- `location`(`src/model/location.ts` + 스크립트): DATA_MODEL 8.3. 연결표를 읽어 등급·방법·기준점·면적 검사를 계산한다.
  - 단지 면: `data/source/osm/seongnam-residential.json` 의 way. 넓이는 `areaM2`.
  - 건물 번호: `loadDriveBuildings()` 의 순서에서 `i + 1`. 윤곽 중심이 단지 면 안인 것. 바탕 건물 파일이 없으면 기존 `public/data/projects.json` 의 `buildingIds` 를 그대로 쓰고 그렇게 알린다.
  - 도로: `data/source/basemap/osm-roads.json.gz` 에서 이름이 같은 선(띄어쓰기 무시). 둘레 상자 대각선 500m 이하.
  - 시설·동 표지점: `data/source/basemap/osm-pois.json.gz`. 동은 `place` 가 `quarter`·`suburb`·`neighbourhood` 인 점의 이름.
- `conflicts`: DATA_MODEL 7절.
- `policies`: DATA_MODEL 10절의 연결 규칙으로 `PolicyLink` 를 만들어 `public/data/policies.json` 에 `{ policies, links }` 로. 사업의 `policies` 에도 id 를 넣는다.
- `project-shapes.geojson`: outline 등급의 단지 면만(31개). 속성은 `id`(`way/번호`), `projectId`, `osmName`. 점·동 등급은 도형이 없다.
- `dongs.json`: 동 등급 사업이 있는 4개 동(DATA_MODEL 8.7).
- `sources.json`, `texts.json`: 02 의 것을 그대로 복사.
- 끝에 `qa/baseline.json`(DATA_MODEL 11절 글자 그대로)과 견줘 다르면 0 이 아닌 코드로 끝낸다.

### 5. 테스트 (`src/model/*.test.ts`, 원천 없이도 돈다)

- 분류: DATA_MODEL 5.3 의 「실제로 나온 변형」 칸에서 규칙마다 둘 이상 뽑아 기대 종류를 확인. 순서가 중요한 것(추진위 vs 조합, 후보지 vs 입안, 안전진단 용역 착수 vs 착공, 부분 준공 vs 준공인가, 입주자모집 vs 입주)은 반드시.
- 날짜: 5.1 표의 여덟 모양.
- 단계: 가장 멀리 간 칸, 변경 고시·예정일이 단계를 올리지 않음, `maintain` 결과가 `diagnosis` 에 닿지 않음, 사건 없음 → `unknown`, 부분 준공 → `construction`, 건너뛴 칸 → `no-record`, 방식에 없는 칸의 사건 무시.
- 기준표: `data/normalized/projects.json` 에서 70건의 현재 칸·큰 단계·위치 등급·방법이 DATA_MODEL 8.6 과 같은지(기준표를 `src/model/expected.ts` 로 옮겨 둔다).
- 빈 값: 0 이 `missing` 으로 바뀌는지, 합계가 `missing` 을 0 으로 더하지 않는지.
- 원문 누출: 중간 자료와 `public/data` 의 문자열 가운데 60자를 넘는 것은 `Policy.summary`·`facts`·`table`·`texts` 밖에 없어야 한다.

## 하지 말 것

- 인터넷에서 새로 받기(OSM 다시 받기, 주소 좌표 변환 포함). 가진 파일만 쓴다.
- 이름이 비슷하다는 까닭으로 프로그램이 사업과 단지를 잇기. 연결표에 있는 것만.
- 좌표·면·날짜 만들기: 완충 면, 볼록 껍질, 면적만 한 원, 월만 아는 날짜를 1일로 채우기, 예정일 추정.
- G 의 날짜 열을 사건으로 쓰기(예정구역 7건의 `정비예정구역고시일자` 는 예외).
- 원문 이력 문장을 코드·테스트·기록·자료에 넣기. 테스트의 입력 글은 DATA_MODEL 5.3 표에 이미 적힌 짧은 변형만 쓴다.
- 시공자 분쟁, 사람 이름, 전화번호.
- 기준표와 결과가 다를 때 기준표나 `qa/baseline.json` 을 고쳐 맞추기. 어느 사업의 어느 줄에서 갈렸는지 보고한다.
- `package.json`, `src/map/`(api.ts 제외), `src/components/` 고치기. 커밋·push.

## 완료 기준

- `npm run data:normalize && npm run data:build` 가 끝까지 돌고 기준값과 같다: 70건, 유형·구·방식·등급·큰 단계별 건수, 시청 이력 390줄 → 386사건(3·4·5), 동 13, 단지 면 31, 제도 11, 연결 101.
- 70건의 현재 칸·큰 단계·위치 등급·방법이 8.6 기준표와 모두 같다.
- 종류별 사건 수가 DATA_MODEL 5.4 의 시제품 값과 같거나, 다르면 갈린 줄의 사업 id·날짜와 까닭이 보고에 있다.
- DATA_MODEL 7절의 충돌 6건과 9절의 세대수 표본이 결과에 있다.
- `public/data/projects.json` 에 로컬 전용 원천의 문장이 없다. 허용한 칸만 있다.
- C·G 파일을 잠시 다른 이름으로 바꿔도 `data:normalize` 는 0 으로 끝나고 `data:build` 는 같은 결과를 낸다(확인 뒤 이름을 되돌린다).
- `npm run typecheck`, `npm run lint`, `npm test` 통과.

## 검사 명령

```sh
npm run data:normalize
npm run data:build
npm run typecheck && npm run lint && npm test
python3 -I -c "
import json
f=json.load(open('public/data/projects.json'))
print(f['counts'])
print(len(json.load(open('public/data/project-shapes.geojson'))['features']), len(json.load(open('public/data/dongs.json'))))
p=json.load(open('public/data/policies.json')); print(len(p['policies']), len(p['links']))
"
```

## 보고에 적을 것

바꾼 파일, 검사 결과, 기준값·기준표와 달랐던 곳과 까닭, `other` 로 간 사건 수, 면적 검사 값, 연결표를 만들며 확신이 약했던 연결, 확인하지 못한 것.
