# 바탕 지도 원천

대피지도 보관본을 2026-12-23 에 복사함, 내려받은 날 기록 없음. (저장소에 넣은 날 2026-12-23, 내려받은 날 기록 없음)

| 파일 | 내용 | 제공처 | 이용 조건 | 저장소 |
|---|---|---|---|---|
| `osm-boundary.json.gz` | 시·구 경계 | OpenStreetMap | ODbL 1.0, 「© OpenStreetMap contributors」 표시, 파생 자료도 ODbL | 올림 |
| `osm-land.json.gz` | 토지피복·물·철도 | OpenStreetMap | 위와 같음 | 올림 |
| `osm-roads.json.gz` | 도로·보행로 | OpenStreetMap | 위와 같음 | 올림 |
| `osm-pois.json.gz` | 역·동·시설 이름 | OpenStreetMap | 위와 같음 | 올림 |
| `dem/12_*.png` | 지형 높이(Terrarium 방식) | AWS Terrain Tiles (Mapzen) | 공개 지형 자료, 출처 표시 | 올림 |
| `drive-openmap.bin` | 건물 윤곽·높이(드라이브용 다른 자료도 함께 들어 있음) | 소유자의 「성남 드라이브」. 화면 표시는 OpenStreetMap · Overture Maps | 원 자료의 출처·판 기록 없음 | **올리지 않음** |
| `drive-infill.bin` | 건물 보충·높이 추정 | 위와 같음 | 위와 같음 | **올리지 않음** |

- 건물 두 파일과 여기서 만든 `public/tiles/city/` 는 원 출처·판을 확인하기 전까지 로컬 전용이다(`docs/POLICY.md` 5절, `.gitignore`).
- 건물 두 파일이 없어도 `npm run map:build` 는 건물 없는 바탕 타일을 만든다.
