# 표본 출처 조사와 수집 계획 (2026-12-30, 데이터셋 카드로 확인)
목적: 규칙이 sonnet 소형 websim 페이지에 치우친 약점(30KB 초과 0/16, gpt-4o 소형 0.58, websim 밖 미검증)과 사람 대조군 편중(튜토리얼·데모)을 보강한다. 아래는 공개 카드·검색 결과가 근거이고, 이후 WebSight·Design2Code는 실제로 내려받아 측정했다.

## A. AI 생성물 후보
| 후보 | 생성 주체 | 규모 | 라이선스(카드 기준) | 형식 | 판단 |
|---|---|---|---|---|---|
| [nyuuzyou/websim](https://huggingface.co/datasets/nyuuzyou/websim) | Websim.ai LLM | 137,452 | CC0-1.0 | 단일 HTML | 사용 중. 모델별 층화 추가 여지(`site.model`) |
| [HuggingFaceM4/WebSight](https://huggingface.co/datasets/HuggingFaceM4/WebSight) | v0.1: Mistral-7B 아이디어 + Deepseek-Coder-33B가 HTML 생성. v0.2 생성기는 카드에 미기재 | v0.1 822,987 / v0.2 1,922,671 | CC-BY-4.0 | 단일 HTML. v0.1 인라인 `<style>`, v0.2 Tailwind CDN | **1순위 추가.** websim과 다른 생성 모델·스타일이라 일반화 점검에 맞음. 출처 표기 필요 |
| [harisec/vibe-coded-web-apps](https://huggingface.co/datasets/harisec/vibe-coded-web-apps) | gpt-5, claude-sonnet-4.5, gemini-2.5-pro, deepseek-v3, qwen3-max, 소형 모델 | 20,656 | **카드에 없음** | 다중 파일 프로젝트(백엔드 포함) | 라이선스 확인 전 저장소 포함 금지. 프런트 HTML만 따로 추릴 수 있으면 로컬 측정용으로만 |
| [luzimu/WebGen-Bench](https://huggingface.co/datasets/luzimu/WebGen-Bench) | — | 지시문 101(test)+6,667(train) | MIT | **지시문만, HTML 없음** | 산출물 표본이 아님. 이 지시문으로 직접 생성해야 함 |

- 정정: 이전 기록은 WebGen-Bench에 `outputs.zip`(산출물)이 있는 것처럼 적었으나 데이터셋 카드는 지시문만 담는다. 산출물 파일 여부는 GitHub 저장소(mnluzimu/WebGen-Bench)에서 확인하지 못했으므로 미확인으로 고친다.
- v0·Lovable·Bolt·Manus 산출물을 모은 공개 데이터셋은 찾지 못했다(검색 2회). 쇼케이스 링크는 원본 라이선스가 불분명해 제외.

### AI 쪽 수집 계획(순서)
1. WebSight v0.1·v0.2 각 400개를 고정 시드로 추출 → **규칙 수정 없이** 재현율만 측정(새 도메인 일반화 검증). v0.2는 Tailwind라 smallbundle(인라인 스타일 기반)이 약할 것으로 예상, 이를 약점으로 기록.
2. websim을 `site.model`별로 나눠(30KB 초과·비sonnet 포함) 층화 재측정. 모델 값 목록은 카드에 없어 데이터에서 직접 집계해야 함.
3. 상용 도구 산출물은 라이선스가 허락하는 범위에서 직접 생성(WebGen-Bench 지시문 101개를 여러 모델에 넣기)하는 방안. 생성은 비용이 들어 별도 결정 필요.

## B. 사람 제작 대조군 후보
기존 조사 [SOURCES-human-Gemini.md](./SOURCES-human-Gemini.md)(저장소 19곳, 2022-11-01 이전 커밋 고정, 허용 라이선스만)가 튜토리얼·템플릿 위주라는 한계가 있다. 실제 사이트 쪽 보강 후보:

| 후보 | 규모 | 라이선스(카드 기준) | 비고 |
|---|---|---|---|
| [SALT-NLP/Design2Code](https://huggingface.co/datasets/SALT-NLP/Design2Code) | 484 | ODC-BY | C4 검증 세트의 실제 웹페이지, 단일 HTML, 이미지는 자리표시자. 수집 시점이 카드에 없어 AI 혼입 가능성 확인 필요 |
| [xcodemind/webcode2m](https://huggingface.co/datasets/xcodemind/webcode2m) | 2.56M | CC-BY-4.0 | 실제 웹 출처. 수집 시점·단일 파일 여부 카드에 없음, 논문(arXiv 2404.06369)에서 확인 필요 |
| Common Crawl 2021년 이전 스냅샷 | 방대 | 페이지별 상이 | 시점은 확실하나 직접 필터링·라이선스 선별 필요, 재배포 제한 |

### 사람 쪽 수집 계획
1. Gemini 목록 19곳 수집분(dev/test)은 유지. 오탐률 4/89가 튜토리얼 편중이라는 점을 결과에 계속 명시.
2. Design2Code·WebCode2M에서 30KB 이하 단일 HTML을 시드 고정으로 추출하되, **AI 혼입 검증**(수집 시점이 2022-11 이전인지)을 통과한 것만 쓴다. 통과 못 하면 사용하지 않는다.
3. 두 세트 모두 규칙 확정 전에는 dev로만 보고, test는 한 번만 채점한다.

## 한계
- 위 정보는 카드 기준이라 실제 파일의 라이선스·시점은 내려받아 확인해야 한다. Design2Code는 내려받아 확인했다(7차 기록, C4=2019 크롤이라 AI 혼입 가능성 낮음). WebCode2M은 아직 받지 않았다.
- websim은 Manus/v0 등과 다른 서비스라 "LLM 생성 사이트 일반"의 대리 표본이다.
