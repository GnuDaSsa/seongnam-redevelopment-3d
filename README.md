# 성남 재개발·재건축 3D 지도

성남시 3D 지도 위에 재개발·재건축 등 정비사업이 어디까지 왔는지 보여 주는 정적 웹앱입니다. 서버와 API 키가 없습니다.
지금은 **바탕 지도까지** 만들어졌습니다. 사업 표시와 패널은 [계약](docs/contracts/README.md) 순서로 더합니다.

> 공개 자료를 모아 보여 주는 참고용 지도입니다. 투자 판단 자료가 아닙니다. 법으로 정한 정비구역 경계를 가지고 있지 않습니다.

## 실행

Node 22.12 이상.

```sh
npm install
npm run map:build   # 바탕 타일 만들기 (public/tiles)
npm run dev         # http://localhost:5174
```

검사: `npm run verify:quick` (타입·린트·테스트·빌드). `npm run verify` 는 정책·브라우저 검사가 갖춰지면 함께 돌립니다.

## 바탕 건물

바탕 건물은 [Overture Maps](https://overturemaps.org) 에서 받은 성남시 경계 안 건물입니다. 원천은 OpenStreetMap(ODbL)과
East Asian Buildings([doi:10.5281/zenodo.8174931](https://doi.org/10.5281/zenodo.8174931), CC BY 4.0)입니다.
**대부분의 높이는 추정값**이므로 실제 층수와 다를 수 있습니다.

다시 만들려면:

```sh
overturemaps download --bbox=127.02,37.32,127.21,37.49 -f geojsonseq --type=building -o buildings.geojsonl
npx tsx scripts/build-basemap-buildings.ts buildings.geojsonl
npm run map:build
```

## 대피지도와의 관계

3D 바탕 지도의 뼈대(타일 만들기, 지도 양식)를 성남 대피안내 지도에서 복사해 색과 기능을 바꿨습니다.
대피시설·길 안내·그늘·밤 화면·오프라인 저장은 가져오지 않았고, 두 프로젝트는 따로 고칩니다.

## 자료와 문서

© OpenStreetMap contributors (ODbL) · Overture Maps Foundation · East Asian Buildings (CC BY 4.0) · 지형 AWS Terrain Tiles.
원천별 조건은 [data/source/basemap/SOURCE.md](data/source/basemap/SOURCE.md), 규칙은 [docs/POLICY.md](docs/POLICY.md), 설계는 [docs/DESIGN.md](docs/DESIGN.md).
