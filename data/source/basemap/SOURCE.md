# 바탕 지도 원천

대피지도 보관본을 2026-12-23 에 복사함, 내려받은 날 기록 없음. (저장소에 넣은 날 2026-12-23, 내려받은 날 기록 없음)

| 파일 | 내용 | 제공처 | 이용 조건 | 저장소 |
|---|---|---|---|---|
| `osm-boundary.json.gz` | 시·구 경계 | OpenStreetMap | ODbL 1.0, 「© OpenStreetMap contributors」 표시, 파생 자료도 ODbL | 올림 |
| `osm-land.json.gz` | 토지피복·물·철도 | OpenStreetMap | 위와 같음 | 올림 |
| `osm-roads.json.gz` | 도로·보행로 | OpenStreetMap | 위와 같음 | 올림 |
| `osm-pois.json.gz` | 역·동·시설 이름 | OpenStreetMap | 위와 같음 | 올림 |
| `dem/12_*.png` | 지형 높이(Terrarium 방식) | AWS Terrain Tiles (Mapzen) | 공개 지형 자료, 출처 표시 | 올림 |
| `overture-buildings.json.gz` | 성남시 경계 안 건물 윤곽·높이·종류·이름 | Overture Maps Foundation(2026-12-23 받음). 원천: OpenStreetMap, East Asian Buildings(doi:10.5281/zenodo.8174931, 판 2024-11-01) | OpenStreetMap 은 ODbL 1.0, East Asian Buildings 는 CC BY 4.0. 건물마다 `source` 칸(`osm`/`eab`)에 원천을 남김 | 올림 |

## 건물 자료

- 받은 방법: `overturemaps` CLI 0.18.0, `--bbox=127.02,37.32,127.21,37.49`, `--type=building`, 70,058동.
- Overture 릴리스: **2026-12-16.0** 으로 추정. 받은 파일에는 판 번호가 없고, 판을 지정하지 않으면 최신판을 받으므로 같은 날 공개 목록(stac.overturemaps.org)의 최신값을 적었다.
- 바꾼 것(CC BY 4.0 의 변경 표시): 성남시 경계 밖·지하 건물을 빼고, 좌표를 소수 6자리로 줄이고, 여러 조각 건물은 가장 넓은 바깥 고리만 남기고, 없는 높이를 채웠다.
- 높이: 원천의 `height` → 층수 × 3m → 추정(`heightSource` = `estimate`). 추정 규칙은 `scripts/build-basemap-buildings.ts` 에 있다. 대부분이 추정값이다.
- 대피지도에서 가져왔던 `drive-*.bin` 은 출처 기록이 없어 2026-12-23 에 지우고 이 자료로 바꿨다. 그 높이는 쓰지 않았다.
