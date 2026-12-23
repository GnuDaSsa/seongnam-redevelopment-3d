# 성남 재개발·재건축 3D 지도

성남시 3D 지도 위에 재개발·재건축 등 정비사업 70곳이 어디까지 왔는지 보여 주는 정적 웹앱입니다. 서버와 API 키가 없습니다.

> 공개 자료를 모아 보여 주는 참고용 지도입니다. 투자 판단 자료가 아닙니다. 법으로 정한 정비구역 경계를 가지고 있지 않습니다.
> 지도의 윤곽은 단지 모양이고, 점은 대표 지번 자리이거나 어림한 위치입니다. 성남의 모든 정비사업이 들어 있다는 보장이 없습니다.

## 실행

Node 22.12 이상.

```sh
npm install
npm run dev         # http://localhost:5174
```

## 검사

```sh
npm run verify        # 타입·린트·단위 테스트 → 빌드 → 정책·브라우저 (Chrome 필요)
npm run verify:quick  # 브라우저 제외. CI 가 이것을 돌립니다
node qa/review.mjs    # agy 검토 → GitHub 이슈 (docs/REVIEW_LOOP.md)
```

- 브라우저 검사는 `vite preview` 를 4174 포트에 켭니다(`QA_PORT` 로 바꿉니다). 지도 도형을 세려고 48291 포트의 개발 서버도 잠깐 씁니다.
- 결과는 `qa/verify.json`(커밋하지 않음), 화면 캡처는 `qa/screenshots/`.
- 정책 검사는 추적 파일과 전체 커밋 이력을 함께 봅니다. 로컬 전용 원천이 없는 곳에서는 원문 대조를 건너뛰고 「건너뜀」이라고 적습니다.

## 자료 갱신

원천을 새로 받은 뒤 순서대로 돌립니다.

```sh
npm run data:normalize   # 원천 → data/normalized (로컬 전용 원천이 있어야 합니다)
npm run data:build       # data/normalized·data/curated → public/data
npm run map:build        # 바탕 타일 → public/tiles
npm run font:build       # 화면·자료의 글자만 담은 글꼴
npm run verify
```

건수가 `qa/baseline.json` 과 달라지면 검사가 멈춥니다. 까닭을 `docs/decisions.md` 에 적고 기준값을 고칩니다.

바탕 건물을 다시 받으려면:

```sh
overturemaps download --bbox=127.02,37.32,127.21,37.49 -f geojsonseq --type=building -o buildings.geojsonl
npx tsx scripts/build-basemap-buildings.ts buildings.geojsonl
npm run map:build
```

## 폴더

| 폴더 | 내용 |
|---|---|
| `src/` | 앱 (React, MapLibre, TypeScript) |
| `scripts/` | 자료 변환, 타일·글꼴 만들기 |
| `data/source/` | 원천. 로컬 전용 원천은 `SOURCE.md` 만 저장소에 있습니다 |
| `data/curated/` | 사람이 적은 연결표·제도 설명 |
| `data/normalized/` | 원천에서 뽑은 사실값 |
| `public/` | 화면이 읽는 자료와 타일 |
| `qa/` | 검사 하네스, 기준값, 화면 캡처 |
| `docs/` | 설계, 정책, 계약 |

## 저작권 표시와 이용 조건

© OpenStreetMap contributors (ODbL) · Overture Maps Foundation · East Asian Buildings (CC BY 4.0, [doi:10.5281/zenodo.8174931](https://doi.org/10.5281/zenodo.8174931)) · 지형 AWS Terrain Tiles.

- 바탕 건물은 [Overture Maps](https://overturemaps.org) 에서 받은 성남시 경계 안 건물입니다. **대부분의 높이는 추정값**이므로 실제 층수와 다를 수 있습니다.
- 자료의 이용 조건은 원천마다 다릅니다. [LICENSE-DATA.md](LICENSE-DATA.md) 를 보세요. 코드는 [MIT](LICENSE) 이고, 자료·타일·글꼴에는 MIT 가 적용되지 않습니다.

## 대피지도와의 관계

3D 바탕 지도의 뼈대(타일 만들기, 지도 양식)를 성남 대피안내 지도에서 복사해 색과 기능을 바꿨습니다.
대피시설·길 안내·그늘·밤 화면·오프라인 저장은 가져오지 않았고, 두 프로젝트는 따로 고칩니다.

## 문서

[정책](docs/POLICY.md) · [설계](docs/DESIGN.md) · [자료 모형](docs/DATA_MODEL.md) · [원천 목록](docs/DATA.md) · [검토 순환](docs/REVIEW_LOOP.md) · [계약](docs/contracts/README.md)
