# 02 손으로 옮기는 자료

권장 모델: **haiku** · 묶음 1 · 01 과 동시에 가능

## 목표

조사 문서의 표와 이 계약에 적힌 글을 **그대로** 자료 파일로 옮긴다. 새로 조사하거나 문장을 지어내지 않는다. 표에 없는 값은 넣지 않는다.

## 읽을 파일

- `AGENTS.md`
- `docs/research/data-sources.md` 1절(원천 표), 2절의 「분당 2026년 선정 5구역」「리모델링」 표, 4절(제도 요약)
- `docs/DATA_MODEL.md` 3절의 `Policy`, `SourceInfo` 타입, 10절
- `data/source/*/SOURCE.md`

## 소유 파일

`data/curated/extra-projects.json`, `data/curated/policies.json`, `data/curated/sources.json`, `data/curated/texts.json`, `docs/DATA.md`, `LICENSE-DATA.md`

## 할 일

### 1. `data/curated/extra-projects.json`

```json
{
  "checkedOn": "2026-12-23",
  "projects": [
    {
      "id": "r-hansol5",
      "officialName": "정자동 한솔마을5단지",
      "name": "한솔마을5단지",
      "type": "remodeling",
      "gu": "분당구",
      "dong": "정자동",
      "source": "RM",
      "url": "https://www.seongnam.go.kr/ct-cn050103",
      "events": [
        { "kind": "association-established", "date": "2010-09" },
        { "kind": "project-plan-approved", "date": "2021-02" }
      ]
    }
  ]
}
```

- 리모델링 7건: id 는 `r-hansol5`, `r-mujigae4`, `r-neuti3`, `r-neuti4`, `r-maehwa1`, `r-maehwa2`, `r-hansol6`. 조사 문서 「리모델링」 표의 조합설립 → `association-established`, 사업계획승인 → `project-plan-approved`, 착공 → `construction-started`. 빈 칸은 사건을 만들지 않는다. 날짜는 `YYYY-MM`. 동은 표의 단지 이름 앞에 적힌 동(구미동·정자동·야탑동). 시공자는 옮기지 않는다.
- 분당 2026년 선정 5건: id 는 `n-bd17`, `n-bd22`, `n-bd33`, `n-bd34`, `n-bd38`. `type: "special-zone"`, `gu: "분당구"`, `source: "N2"`, `url: "https://snvision.seongnam.go.kr/23849"`. 사건은 하나: `{ "kind": "committee-review", "date": "2026-12-14", "reportedOn": "2026-12-15", "result": "passed" }`. 세대수는 `"unitsUnspecified"` 에 표의 숫자(1734, 4200, 3025, 2598, 1872). 동과 화면 이름은 `docs/DATA_MODEL.md` 8.6 기준표의 `n-bd..` 줄을 따른다.
- 모두 12건이다.

### 2. `data/curated/sources.json`

`SourceInfo[]`. id 는 `C M G A R O RM N2 L B` 열 개. 값은 조사 문서 1절 표와 각 `SOURCE.md` 에서. 고정값:

| id | grade | inRepo | rows |
|---|---|---|---|
| C | page | local-only | 71 |
| M | dataset | committed | 11 |
| G | dataset | local-only | 39 |
| A | dataset | committed | 433 |
| R | dataset | committed | 4708 |
| O | openmap | committed | 3837 |
| RM | page | facts-only | 7 |
| N2 | bulletin | facts-only | 5 |
| L | page | facts-only | 7 |
| B | openmap | conditional | 36420 |

- `retrieved` 는 모두 `2026-12-23`. `asOf`: C `2026-12-23`, M `2026-05-18`, G `2025-09-30`, A `2026-07-01`, R `2026-08-31`, O `2026-12-23`, RM `2026-12-23`, N2 `2026-12-15`, L `2026-12-23`, B `null`.
- B 의 `title` 은 「바탕 지도(건물·도로·지형)」, `provider` 는 「OpenStreetMap 기여자 · Overture Maps · AWS Terrain Tiles」, `url` 은 `https://www.openstreetmap.org/copyright`, `license` 는 「ODbL 등. 건물 자료의 원 추출일·판 기록 없음」.
- `license` 는 조사 문서 표의 「이용허락」 칸을 짧게.

### 3. `data/curated/policies.json`

`{ "checkedOn": "2026-12-23", "policies": Policy[] }`. 11개. id·종류·이름·날짜는 `docs/DATA_MODEL.md` 10절 표 그대로. `summary` 와 `facts` 는 아래 글 **그대로**.

| id | summary | facts (label — value — article) | url | appliesTo |
|---|---|---|---|---|
| `law-urban-renewal` | 낡은 주거지를 고쳐 짓는 재개발·재건축·주거환경개선 사업의 절차를 정한 법입니다. 구역 지정부터 조합 설립, 인가, 준공까지의 순서가 여기서 나옵니다. | 정비사업의 종류 — 주거환경개선, 재개발, 재건축 — 제2조 / 재건축진단(옛 안전진단) — 사업시행계획인가 전까지 실시. 토지등소유자 10분의 1 이상이 동의하면 요청할 수 있음 — 제12조 / 정비구역 — 지정하고 고시함 — 제16조 / 추진위원회 — 토지등소유자 과반수 동의와 시의 승인 — 제31조 / 조합 설립 동의(재개발) — 토지등소유자 4분의 3 이상, 토지면적 2분의 1 이상 — 제35조 / 조합 설립 동의(재건축) — 동마다 구분소유자 과반수, 전체 구분소유자 70% 이상, 토지면적 70% 이상 — 제35조 | https://www.law.go.kr/법령/도시및주거환경정비법 | redevelopment, reconstruction, residential-environment |
| `law-old-town` | 만든 지 20년이 넘은 큰 계획도시를 묶어서 다시 정비하기 위한 법입니다. 분당이 여기에 해당합니다. | 대상 — 조성한 지 20년 이상, 100만㎡ 이상인 지역 — 제2조 / 순서 — 기본계획, 특별정비구역 지정, 사업시행자 지정 — 제6조, 제11조~제13조, 제19조 / 선도지구 — 먼저 정비를 시작하는 구역 — 제18조 / 용적률 — 법이 정한 상한의 150%까지 완화할 수 있음 — 제25조 / 재건축진단 — 공공성이 인정되면 면제하거나 완화할 수 있음 — 제26조 | https://www.law.go.kr/법령/노후계획도시정비및지원에관한특별법 | special-zone |
| `law-small-scale` | 작은 구역의 낡은 주택을 고쳐 짓는 사업을 정한 법입니다. 가로주택정비가 여기에 들어갑니다. | 사업의 종류 — 자율주택정비, 가로주택정비, 소규모재건축, 소규모재개발 — 제2조 / 가로주택 조합 설립 동의 — 토지등소유자 4분의 3 이상, 토지면적 3분의 2 이상 — 제23조 | https://www.law.go.kr/법령/빈집및소규모주택정비에관한특례법 | street-housing, small-scale, management-area |
| `ordinance-seongnam` | 성남시가 정비사업의 세부 기준을 정한 조례입니다. 건물이 얼마나 오래되어야 노후·불량 건축물로 보는지가 여기에 있습니다. | (없음. `table` 을 쓴다) | https://www.law.go.kr/자치법규/성남시도시및주거환경정비에관한조례 | reconstruction |
| `plan-2030` | 수정구·중원구의 재개발·재건축 예정 구역과 생활권 계획의 바탕이 되는 성남시 계획입니다. | 고시 — 2019-05-27 / 변경 고시 — 2024-08-19 | https://www.seongnam.go.kr/ct-pm11030403 | redevelopment, reconstruction |
| `plan-2035-old-town` | 분당 신도시를 어떻게 다시 정비할지 정한 성남시 계획입니다. | 고시 — 2025-06-09 | https://www.seongnam.go.kr/ct-cn03010108 | special-zone |
| `program-lead-district` | 분당에서 가장 먼저 정비를 시작하도록 뽑힌 구역들입니다. | 선정 — 2024-11-28 / 지정 고시 — 2025-12-17 | https://www.seongnam.go.kr/ct-pm11030403 | special-zone |
| `program-life-zone` | 원도심을 생활권 단위로 나누어 재개발을 추진하는 방식입니다. 주민이 정비계획을 세워 달라고 요청하면 시가 후보지를 고릅니다. | 후보지 선정 — 2025-04-16, 2025-05-20 / 정비구역 지정 — 2026-08-31(5곳) | https://www.seongnam.go.kr/ct-pm11030403 | redevelopment |
| `program-small-area` | 작은 정비사업 여러 개를 한데 묶어 계획하는 지역입니다. 지역 안의 사업들은 저마다 따로 진행됩니다. | 후보지 선정 — 2021-04-29(국토교통부) / 관리계획 승인·고시 — 2022-01-06(경기도) / 관리계획 변경 고시 — 2024-04-02(성남시) | https://www.seongnam.go.kr/ct-pm11030403 | management-area |
| `program-remodeling-support` | 성남시가 공동주택 리모델링 조합을 돕는 사업입니다. 이 지도에는 시가 표로 공개한 단지만 들어 있어, 리모델링을 추진하는 단지 전부가 아닐 수 있습니다. | (없음) | https://www.seongnam.go.kr/ct-cn050103 | remodeling |
| `program-urban-complex` | 공공이 사업을 맡아 도심의 낡은 지역에 주택을 짓는 사업입니다. 성남에서는 금광2동 일대가 지구로 지정되어 있습니다. | 복합지구 지정 — 2024-10-31 / 지정권자 — 국토교통부 장관 | https://www.seongnam.go.kr/ct-pm11030403/385971 | urban-complex |

- `effective`: 법·조례는 조사 문서 4절 표의 현행 시행일을 `{ "state": "known", "value": "2026-07-01", "source": "L", "asOf": "2026-12-23" }` 모양으로. 계획은 고시일. `program-remodeling-support`, `program-urban-complex` 는 `{ "state": "missing", "reason": "not-collected" }`. `program-lead-district` 는 2024-11-28, `program-life-zone` 은 2024-08-19, `program-small-area` 는 2021-04-29.
- `ordinance-seongnam` 의 `table`: `caption` 「노후·불량 건축물로 보는 기간(철근콘크리트·철골 공동주택)」, `warning` 「이 기간이 지났다고 재건축이 정해지는 것은 아닙니다. 요건 가운데 하나일 뿐입니다.」, `columns` `["준공연도", "5층 이상", "4층 이하"]`, `rows` 는 조사 문서 4절 표의 11줄 그대로(「1983-12-31 이전」~「1993-01-01 이후」).
- 조사 문서에 없는 조문 번호·숫자를 더하지 않는다. 금액·수익·전망에 관한 말을 쓰지 않는다.

### 4. `data/curated/texts.json`

```json
{ "types": { "<ProjectType>": { "name": "", "intro": "" } }, "steps": { "<StepId>": { "name": "", "plain": "" } } }
```

유형 9개.

| 키 | name | intro |
|---|---|---|
| redevelopment | 재개발 | 낡은 단독·다세대 주택이 모인 동네를 통째로 새로 짓는 사업입니다. 도로와 공원 같은 기반시설도 함께 고칩니다. |
| reconstruction | 재건축 | 낡은 아파트 단지를 헐고 새로 짓는 사업입니다. 기반시설은 대체로 그대로 둡니다. |
| street-housing | 가로주택정비 | 길로 둘러싸인 작은 구역의 낡은 주택을 새로 짓는 사업입니다. 절차가 짧습니다. |
| small-scale | 소규모주택정비 | 작은 구역에서 하는 정비사업을 통틀어 이르는 말입니다. |
| management-area | 소규모주택정비 관리지역 | 작은 정비사업 여러 개를 한데 묶어 계획하는 지역입니다. |
| residential-environment | 주거환경개선·관리 | 시가 나서서 낡은 동네의 길과 집을 고치는 사업입니다. |
| special-zone | 노후계획도시 특별정비 | 분당처럼 오래된 계획도시를 구역 단위로 묶어 다시 짓는 사업입니다. |
| urban-complex | 도심 공공주택 복합 | 공공이 사업을 맡아 도심의 낡은 지역에 주택을 짓는 사업입니다. |
| remodeling | 리모델링 | 건물을 헐지 않고 뼈대를 살려 고치고 넓히는 사업입니다. |

칸 13개.

| 키 | name | plain |
|---|---|---|
| plan | 기본계획 반영 | 시의 계획에 정비할 곳으로 올라간 단계입니다. 아직 구역이 정해진 것은 아닙니다. |
| diagnosis | 재건축진단(옛 안전진단) | 건물이 얼마나 낡았는지 전문기관이 살펴보는 단계입니다. |
| zone | 정비구역 지정 | 시가 정비할 구역과 계획을 정해 알린 단계입니다. |
| committee | 추진위원회 승인 | 조합을 만들기 위한 준비 모임을 시가 승인한 단계입니다. |
| association | 조합설립인가 | 토지와 건물의 소유자들이 조합을 만들고 시의 인가를 받은 단계입니다. |
| developer | 사업시행자 지정 | 조합 대신 공공기관이나 신탁회사 등이 사업을 맡도록 정해진 단계입니다. |
| review | 건축심의 | 새로 지을 건물의 계획을 시의 위원회가 살펴본 단계입니다. |
| project-plan | 사업시행계획인가 | 무엇을 어떻게 지을지 정한 계획을 시가 인가한 단계입니다. |
| management-plan | 관리처분계획인가 | 누가 어떤 집을 받게 되는지 정한 계획을 시가 인가한 단계입니다. 이 뒤에 이주가 시작됩니다. |
| relocation | 이주·철거 | 살던 사람들이 이사하고 기존 건물을 허무는 단계입니다. |
| construction | 착공 | 새 건물 공사를 시작한 단계입니다. |
| completion | 준공인가 | 공사가 끝나 시의 준공 인가를 받은 단계입니다. |
| transfer | 이전고시 | 새로 지은 땅과 건물의 소유 관계를 정리해 알리는 마지막 단계입니다. |

### 5. `docs/DATA.md`, `LICENSE-DATA.md`

- `docs/DATA.md`: 원천마다 한 줄인 표(이름, 제공 기관, 기준일, 받은 날, 성남 행 수, 무엇에 쓰나, 저장소에 있나). 그 아래 「이 지도가 모르는 것」을 `docs/DATA_MODEL.md` 12절에서 옮긴다. 갱신 방법은 「03 계약이 채운다」라고만 적는다.
- `LICENSE-DATA.md`: 원천별 이용 조건과 표시 문구. OpenStreetMap 은 「© OpenStreetMap contributors, ODbL 1.0」. 코드 라이선스는 「소유자가 정한다」라고만 적는다.

## 하지 말 것

- 인터넷에서 새로 찾기, 조사 문서에 없는 값·조문·날짜 더하기.
- 위 표의 문장을 고쳐 쓰기.
- 시공자 이름, 사람 이름, 전화번호 넣기.
- 다른 폴더의 파일 고치기. 커밋·push.

## 완료 기준

- 네 JSON 파일이 올바른 JSON 이다.
- `extra-projects.json` 12건(리모델링 7, 분당 5). 분당 5건의 세대수 합이 13429.
- `sources.json` 10건, id 가 겹치지 않는다.
- `policies.json` 11건. `ordinance-seongnam.table.rows` 가 11줄.
- `texts.json` 유형 9, 칸 13.
- 파일 어디에도 `투자`, `수익`, `시세`, `분담금`, `유망` 이 없다.

## 검사 명령

```sh
for f in extra-projects policies sources texts; do python3 -I -m json.tool data/curated/$f.json > /dev/null && echo "$f ok"; done
python3 -I -c "
import json
e=json.load(open('data/curated/extra-projects.json'))['projects']
print(len(e), sum(p.get('unitsUnspecified',0) for p in e))
print(len(json.load(open('data/curated/sources.json'))))
p=json.load(open('data/curated/policies.json'))['policies']
print(len(p), len([x for x in p if x['id']=='ordinance-seongnam'][0]['table']['rows']))
t=json.load(open('data/curated/texts.json')); print(len(t['types']), len(t['steps']))
"
# 기대 출력: 12 13429 / 10 / 11 11 / 9 13
grep -rnE '투자|수익|시세|분담금|유망' data/curated/ || echo '금지 낱말 없음'
```

## 보고에 적을 것

만든 파일, 검사 출력, 조사 문서의 표와 이 계약이 어긋나 보인 곳(고치지 말고 적기만).
