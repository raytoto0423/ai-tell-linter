# 사람 제작 소형 HTML·인라인 CSS 대조군 후보 조사 (Gemini, 2026-12-30)

## 1. 조사 기준 (AI 오염 차단 + 법적 안전성 + WebSim 도메인 정합성)
WebSim dev 400개 실측 분포는 **중앙값 7,409B (최소 1,753B, p10 3,765B, p90 18,265B, 최대 46,452B)**이며 대부분 단일 HTML + 인라인 `<style>`(일부 Tailwind CDN/클래스 혼용) 구조의 소형 인터랙티브 앱·UI 페이지다. 이를 공정하게 대조할 사람 제작 음성 대조군(≥100개, dev/test 분할 시 ≥200개 목표)을 아래 4가지 하드 조건으로 검증했다.

1. **생성형 AI 대중화 이전 시점 증명**: ChatGPT 공개(2022-11-30) 이전 릴리스 태그 또는 `git rev-list -n 1 --before="2022-11-01" HEAD`로 커밋을 고정해 AI 코드 혼입을 원천 차단.
2. **명시적 오픈소스 라이선스 확인**: 저장소 내 라이선스가 명확한 **MIT / CC0-1.0 / Apache-2.0 / BSD-3-Clause**만 채택. 라이선스 미기재·NC-SA 저장소는 제외.
3. **인라인 CSS 형식 정합성**: 원래 인라인 `<style>` 단일 HTML이거나, 동반 로컬 `.css`를 `<style>`로 자동 인라인 병합해 `guard/rules.mjs`가 WebSim과 동일한 조건으로 CSS 규칙을 스캔할 수 있을 것.
4. **출처·프레임워크 편중 방지**: 단일 키트(AdminLTE·MDN 등)가 과반을 차지하지 않도록 **출처별 상한(cap)**을 두고 바닐라 미니앱·CSS 레이아웃·프레임워크 UI·인간 제작 Tailwind(Hard Negative) 4개 범주로 층화.

---

## 2. 검증 완료 1차 채택 후보 (총 19개 저장소, 상한 합계 238개 → dev 119 / test 119 분할 가능)

| # | 저장소 (원본 URL) | 제작 시점 / AI 이전 고정 방식 | 라이선스 | 원시 수량 → 권장 상한(cap) | 범주 / HTML·CSS 구조 |
|---|---|---|---|---|---|
| 1 | [bradtraversy/50projects50days](https://github.com/bradtraversy/50projects50days) | 2020~2021 (`--before="2022-11-01"`) | **MIT** | 50개 → **45개** | `vanilla-miniapp` / 각 폴더 `index.html`+`style.css` 인라인 병합. WebSim과 크기·성격 최근접 1순위 |
| 2 | [mdn/css-examples](https://github.com/mdn/css-examples) | 2015~2022 (`--before="2022-11-01"`) | **CC0-1.0** | 80~150개+ → **35개** | `css-layout` / `learn/`, `flexbox/`, `grid/` 등 인라인 `<style>` 단일 HTML 다수 |
| 3 | [mdn/dom-examples](https://github.com/mdn/dom-examples) | 2014~2022 (`--before="2022-11-01"`) | **CC0-1.0** | 60개+ → **25개** | `vanilla-miniapp` / 웹 API 인터랙티브 소형 페이지 (WebSim의 소형 앱과 직접 대응) |
| 4 | [mdn/learning-area](https://github.com/mdn/learning-area) | 2015~2022 (`--before="2022-11-01"`) | **CC0-1.0** | 100개+ (`css/` 하위) → **25개** | `css-layout` / 완성형 CSS 과제·타이포·레이아웃 페이지 (`*-start.html` 제외) |
| 5 | [GoogleChrome/samples](https://github.com/GoogleChrome/samples) | 2014~2022 (`--before="2022-11-01"`) | **Apache-2.0** | 100개+ → **25개** | `vanilla-miniapp` / 독립 기능 폴더별 `index.html`+CSS. 스타일·크기 필터 통과분 선별 |
| 6 | [BulmaTemplates/bulma-templates](https://github.com/BulmaTemplates/bulma-templates) | 2017~2021 (`--before="2022-11-01"`) | **MIT** | ~24개 → **24개** | `framework-ui` / `templates/*.html`+`css/*.css` (Admin, Blog, Hero, Kanban, Landing, Login 등) |
| 7 | [ColorlibHQ/AdminLTE](https://github.com/ColorlibHQ/AdminLTE/tree/v3.2.0) | **2022-02-07** (`tag: v3.2.0`) | **MIT** | 60개+ → **15개** | `framework-ui` / `pages/` 하위 대시보드·폼·테이블·인증 화면 (편중 방지 상한 15) |
| 8 | [Semantic-Org/Semantic-UI](https://github.com/Semantic-Org/Semantic-UI/tree/2.4.1/examples) | **2018-10-13** (`tag: 2.4.1`) | **MIT** | ~12개 → **12개** | `framework-ui` / `examples/*.html` 인라인 `<style>` 포함 완성형 페이지 |
| 9 | [pure-css/pure](https://github.com/pure-css/pure) | 2013~2021 (`--before="2022-11-01"`) | **BSD-3-Clause** | 5~8개 → **8개** | `css-layout` / `site/static/layouts/` 반응형 레이아웃(Side Menu, Gallery, Blog, Pricing, Landing) |
| 10 | [creativetimofficial/tailwind-starter-kit](https://github.com/creativetimofficial/tailwind-starter-kit) | 2019~2021 (`--before="2022-11-01"`) | **MIT** | 4~6개 → **6개** | `tailwind-human` / **Hard Negative**: 인간 제작 Tailwind 랜딩·로그인·프로필·대시보드 HTML |
| 11~16 | [tailwindtoolbox](https://github.com/tailwindtoolbox) 6개 저장소 (`Landing-Page`, `Admin-Template`, `Minimal-Blog`, `App-Landing-Page`, `Nordic-Store`, `Help-Article`) | 2018~2021 (`--before="2022-11-01"`) | **MIT** | 6~12개 → **12개**(각 2) | `tailwind-human` / **Hard Negative**: 단일 HTML Tailwind 템플릿. "Tailwind=AI" 오탐 방지 핵심 |
| 17~19 | [StartBootstrap](https://github.com/StartBootstrap) 3개 저장소 (`startbootstrap-agency`, `startbootstrap-freelancer`, `startbootstrap-creative`) | 2013~2021 (`--before="2022-11-01"`) | **MIT** | 3~6개 → **6개**(각 2) | `landing-template` / 고전 인간 제작 원페이지 랜딩·포트폴리오 |

### 2차 확장 가능 예비 후보 (필요 시 추가)
- **[twbs/bootstrap](https://github.com/twbs/bootstrap/releases/tag/v5.1.3)** (`v5.1.3`, 2021-10-09, MIT): `site/content/docs/5.1/examples/` 원본은 Hugo 숏코드(`{{< ... >}}`)가 섞여 있어 바로 쓰지 않고, 공식 릴리스 아티팩트 `bootstrap-5.1.3-examples.zip`의 렌더링 완료 HTML ~25개 사용 권장.
- **[tabler/tabler](https://github.com/tabler/tabler/releases/tag/v1.0.0-beta12)** (`v1.0.0-beta12`, 2022-09-19, MIT): 100+ UI 페이지 보유. AdminLTE와 함께 대시보드 편중을 피하려면 합산 15~20개 이내로 제한.
- **[codrops](https://github.com/codrops?tab=repositories)** (2018~2021, MIT): 예술적·실험적 인간 웹 디자인 저장소군. 개별 저장소가 분산돼 있어 고품질 창작 대조군(Anti-Slop Benchmark) 확장용으로 적합.
- **[chokcoco/CSS-Inspiration](https://github.com/chokcoco/CSS-Inspiration)** (2018~2021, MIT): Docsify 기반 `.md` 내부 HTML/CSS 코드블록 형태라 전체 페이지보다는 순수 CSS 기법(그림자·그라데이션·클립패스) 오탐 테스트 보조군으로 적합.

---

## 3. 검증 후 명시적으로 탈락시킨 후보 (재조사 방지 기록)

| 제외 후보 | 탈락 사유 (검증 근거) |
|---|---|
| `wesbos/JavaScript30` | 저장소에 명시적 `LICENSE` 파일 부재(기본 배타적 저작권 적용) → 재배포·벤치마크 법적 리스크 |
| `bradtraversy/vanillawebprojects` | 저장소에 오픈소스 라이선스 미기재 → 제외 |
| `john-smilga/javascript-basic-projects` | 저장소에 오픈소스 라이선스 미기재 → 제외 |
| `florinpop17/100Days100Projects` | MIT이나 저장소 본체는 아이디어 제안용 GitHub Issues 허브이며 실제 HTML/CSS 코드 미수록 |
| `mezzoblue/csszengarden.com` | CC BY-NC-SA 3.0(비상업·동일조건변경허락) + 모든 디자인이 동일 HTML을 공유해 DOM 다양성 0, 그래픽 저작권 개별 소유 |
| `irotem98/CodePen-25k` / `HuggingFaceM4/WebSight` | 기존 조사 동일: 라이선스·출처 불명 / AI 합성 데이터 |

---

## 4. 자동 수집·정규화·검증 실행 방법
자동 수집기 [`benchmark/human-collect-Gemini.mjs`](./human-collect-Gemini.mjs)를 작성했다. (파일 다운로드 금지 규칙상 원격 클론은 실행하지 않았으며, 로컬 모의 픽스처로 파이프라인 전체를 실행 검증 완료.)

```powershell
cd "C:\Users\jeje7\OneDrive\문서\ai-tell-linter"

# 1) 등록된 19개 출처·라이선스·AI 이전 핀·상한 확인 (네트워크 불필요)
node benchmark/human-collect-Gemini.mjs --list

# 2) 실제 원격 수집 + 2022-11-01 이전 커밋 고정 + 인라인 CSS 병합 + dev/test 분할
node benchmark/human-collect-Gemini.mjs --fetch --work-dir benchmark/_repos-human --out benchmark/samples-human-Gemini

# 3) 생성된 dev 대조군 단독 오탐률 즉시 측정 (test는 규칙 확정 전까지 미열람)
node benchmark/score.mjs benchmark/samples-human-Gemini/manifest-human-dev.json
```
