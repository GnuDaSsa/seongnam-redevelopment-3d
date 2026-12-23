# 지번 → 좌표 근거 (성남)

받은 날 2026-12-23. 모두 로그인·키 없이 공공데이터포털에서 파일로 받았다. 방법·오차·판정은 `docs/research/location-sources.md`.

| 표기 | 자료 | 주소 | 자료 기준일 | 이용허락(포털 표시) |
|---|---|---|---|---|
| 상가 | 소상공인시장진흥공단 상가(상권)정보, 경기 파일 | https://www.data.go.kr/data/15083033/fileData.do | 2026-09-30 | 이용허락범위 제한 없음 |
| 방범CCTV | 성남시 생활안전 CCTV | https://www.data.go.kr/data/15147955/fileData.do | 2026-11-12 | 제한 없음 |
| 주정차CCTV | 성남시 불법주정차단속 CCTV | https://www.data.go.kr/data/15147960/fileData.do | 2026-08-21 | 제한 없음 |
| 번호인식CCTV | 성남시 주행차량번호인식 CCTV | https://www.data.go.kr/data/15147970/fileData.do | 2026-08-21 | 제한 없음 |
| 투기CCTV | 성남시 쓰레기불법투기 단속 CCTV | https://www.data.go.kr/data/15147976/fileData.do | 2026-07-21 | 제한 없음 |
| 그늘막 | 성남시 그늘막 | https://www.data.go.kr/data/15043080/fileData.do | 2026-08-14 | 제한 없음 |
| 제설함 | 성남시 제설함 | https://www.data.go.kr/data/15043219/fileData.do | 2026-04-15 | 제한 없음 |
| 소독대상 | 성남시 소독의무대상시설 | https://www.data.go.kr/data/15069750/fileData.do | 2026-03-05 | 제한 없음 |
| 바닥신호등 | 성남시 바닥신호등 | https://www.data.go.kr/data/15162512/fileData.do | 2026-08-31 | 제한 없음 |
| 대피시설 | 전국민방위대피시설표준데이터(`seongnam-shelter-3d` 에 있는 성남 추출본을 읽기만 함) | https://www.data.go.kr/data/15021098/standard.do | 파일 내 갱신 시점 2026-02 등 | 제한 없음 |

## 파일

- `lot-points.csv`: 대표 지번이 있는 법정동의 필지별 점. `dong, san(1=산), bon, bu, source, lon, lat, rows`. 좌표는 같은 필지·같은 자료 행들의 중앙값이다.
- `project-candidates.csv`: 동 등급 33개 사업의 대표 지번별 후보 좌표, 일치 종류, 오차. 여러 지번인 사업은 지번마다 한 줄.

## 좌표계

WGS84(EPSG:4326) 경위도. 원천의 WGS84 칸을 그대로 읽었고 좌표 변환은 하지 않았다. 대피시설은 `위도(EPSG4326)`·`경도(EPSG4326)` 칸.

## 가공

- 원본에서 지번주소를 읽어 (법정동, 산 여부, 본번, 부번)으로 만들었다. 상가는 `지번코드`(PNU)를 썼다. 행정동 표기(「신흥1동」)는 숫자를 뗐다.
- 「사거리·삼거리·교차로」가 적힌 행은 뺐다. 성남 범위(경도 127.0~127.2, 위도 37.33~37.49) 밖 좌표는 뺐다.
- **상호·지점명·대표자·전화번호·시설명·업소명은 저장하지 않았다.**
- 음식점(15076265)·제과점(15076266)·한국부동산원 자료는 지번↔도로명 대조에만 썼고 여기에 저장하지 않았다.
- `project-candidates.csv` 의 `lot_from` 이 G·C 인 지번은 로컬 전용 원천에서 읽은 사실값이다.
