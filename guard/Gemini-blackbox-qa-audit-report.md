# AI-Tell Linter v1.0.0 블랙박스 QA 검증 및 npm·GitHub Actions 배포 감사 보고서 (Gemini)

- **작성자**: Gemini (독립 블랙박스 QA · 배포 설정 감사 담당)
- **검증 대상 아티팩트**: `guard/ai-tell-linter-1.0.0.tgz` (47,056 bytes, 커밋 `92550b3` / `99e1990` 기준 릴리스 패키지) 및 `.github/workflows/ci.yml`, `package.json`, `README.md`, `ai-tell-linter.html`
- **검증 일시**: 2026-12-29 (로컬 환경: Windows, Node.js `v26.13.1`, npm `11.20.0`)
- **검증 원칙**: 기존 저장소 파일을 수정·삭제·이동·이름 변경하지 않고, 두 개의 독립 임시 디렉터리에서 블랙박스 방식으로 신규 설치·CLI·API·웹앱·브라우저 렌더링·실제 웹사이트·배포 설정을 검증함.
  - 환경 A (Playwright 완전 부재 격리 환경): `scratch/no-pw-qa` (상위 디렉터리 전체에 `playwright-core` 없음 확인)
  - 환경 B (Playwright 가용 블랙박스 환경): `data/shots/gemini-qa-env` (신규 `npm init -y` 후 `ai-tell-linter-1.0.0.tgz` 오프라인 설치)

---

## 1. 요약 (Executive Summary)

| 영역 | 테스트 케이스 | 통과 | 결함 발견 | 치명/높음(P0/P1) |
|---|---:|---:|---:|---:|
| 신규 패키지 설치 · 바이너리 · ESM/TS Export | 12 | 9 | 3 | 1 (P1) |
| CLI 서브커맨드 · 잘못된 입력 · 경계값 (Playwright 부재 포함) | 48 | 35 | 13 | 2 (P1) |
| 로컬 브라우저 렌더링 · 다중 뷰포트 · 접근성/브랜드 토큰 | 15 | 8 | 7 | 4 (P0 2, P1 2) |
| 실제 라이브 웹사이트 7곳 + HTTP 404 실측 | 8 | 1 | 7 | 3 (P0 1, P1 2) |
| 단독 웹앱(`ai-tell-linter.html`) 다중 화면(`320px`/`375px`/`1280px`) | 6 | 4 | 2 | 0 (P3) |
| 공식 문서 기반 npm · GitHub Actions 배포 설정 감사 | 10 | 4 | 6 | 4 (P0 1, P1 3) |

**핵심 결론**:
1. **기본 설치·정적 린트·제로 의존성 실행·Playwright 부재 시 안전한 실패(exit 1)는 정상 동작**하며, `autoApply: false` 안전 원칙이 모든 정적/오류 경로에서 유지되었다.
2. 그러나 **출시 전 반드시 수정해야 할 P0(치명) 결함 3건**과 **P1(높음) 결함 8건**이 실제 블랙박스 실행과 공식 문서 대조에서 재현되었다:
   - **[P0]** `renderAudit()`/`extractRenderedBrandProfile()`가 네트워크 연결 실패·미존재 파일·HTTP 404를 예외 없이 삼켜 Chrome 오류 페이지를 `pass`로 오판하고 브랜드 프로필로 저장함(`QA-01`).
   - **[P0]** `desktop.nav.keyboard`가 `outline: none` + 정적 `box-shadow` 요소를 포커스 표시로 오인해 접근성 회귀를 통과시킴(`QA-02`).
   - **[P0]** `package.json`에 `repository` 필드가 누락되어 npm OIDC Trusted Publishing 및 Provenance 검증 시 `422` 실패가 확정됨(`CFG-01`).
   - **[P1]** `mobile.cta.touch`가 WCAG 접근성 스킵 링크(`Skip to content`, `1×1px` `sr-only`)를 주 CTA로 선택해 **실제 유명 웹사이트 7곳 중 6곳(85.7%)이 실패**함(`QA-03`).
   - **[P1]** CSS Color 4(`oklch()`, `color(display-p3)` — Tailwind v4 기본색) 토큰이 0건 추출되고, `html` 배경·반투명 `rgba()`를 쓰는 다크모드 사이트(`linear.app` 등)의 배경색이 순백 `rgb(255, 255, 255)`로 오추출됨(`QA-05`).
   - **[P1]** README/HTML이 `npx ai-tell`을 안내하나 패키지명은 `ai-tell-linter`이므로 미설치 환경에서 npm 공식 `npx` 규칙상 실패하거나 타 패키지를 실행함(`CFG-02`).

---

## 2. 재현 가능한 결함 목록 및 심각도

### 2.1 블랙박스 런타임 · CLI · 브라우저 렌더링 결함

#### `[QA-01]` 심각도: **Critical (P0)** — `renderAudit` / `extractRenderedBrandProfile`의 페이지 로드 실패·404 무음 통과 및 Chrome 오류 페이지 오염
- **재현 명령 / 코드**:
  ```js
  import { renderAudit } from 'ai-tell-linter';
  console.log(await renderAudit('http://127.0.0.1:1/nonexistent', { timeout: 3000 }));
  console.log(await renderAudit('./does-not-exist-404.html', { timeout: 3000 }));
  console.log(await renderAudit('https://example.com/this-page-does-not-exist-404'));
  ```
- **실측 결과**:
  - `http://127.0.0.1:1/nonexistent` (2,732ms): 예외 미발생. `mobile.overflow: "pass"`, `mobile.noErrors: "pass"`, `desktop.overflow: "pass"`, `desktop.noErrors: "pass"`, `mobile.cta.touch: "skipped"`, `desktop.nav.keyboard: "skipped"`.
  - `does-not-exist-404.html` (2,618ms): 동일하게 4개 테스트 `pass`.
  - 추출된 브랜드 토큰이 실제 페이지가 아닌 **Chrome 오류 페이지(`chrome-error://chromewebdata/`)** 의 스타일(`font.primary: "Segoe UI"`, `color.text: "rgb(95, 99, 104)"`, `color.bg: "rgb(255, 255, 255)"`, `h1.size: "24px"`)로 오염되어 `profile --render`가 종료코드 `0`으로 저장됨.
  - `https://example.com/this-page-does-not-exist-404` (8,360ms): HTTP 404 응답이 전혀 감지·기록되지 않고 일반 페이지처럼 통과.
- **원인 (`dist/render.mjs:204`)**: `await page.goto(url, { waitUntil: 'load', timeout }).catch(() => {});`가 네비게이션 예외를 무조건 삼키고 `response?.status()` 및 `page.url().startsWith('chrome-error://')`를 검사하지 않음.
- **권고 수정**: 로컬 파일은 `existsSync` 사전 검사, `page.goto()` 실패 시 명시적 에러 throw(또는 `navigation.ok: 'fail'` + `autoApply: false` 강제), HTTP 응답 상태 `>= 400` 및 `chrome-error://` 감지 시 실패 처리.

#### `[QA-02]` 심각도: **Critical (P0)** — 정적 `box-shadow`를 통한 키보드 포커스 표시(`desktop.nav.keyboard`) 접근성 검증 우회
- **재현 입력 (`focus-shadow-bypass.html`)**:
  ```css
  button, a { outline: none !important; box-shadow: 0 2px 4px rgba(0,0,0,0.12); }
  button:focus, a:focus { outline: none !important; /* 포커스 시 시각 변화 0% */ }
  ```
- **실측 결과 (2,773ms)**:
  - `desktop.nav.keyboard: "pass"`, `details.desktop.keyboard: { focusableCount: 2, focusStops: 2, noIndicator: 0, hidden: 0 }`.
- **원인 (`dist/render.mjs:269`)**:
  `hasNativeOrShadow = (focused.olStyle !== 'none' && focused.olWidth > 0) || (focused.shadow && focused.shadow !== 'none')`
  포커스 전(`blurred`)의 `boxShadow`와 비교하지 않고 단순히 `boxShadow !== 'none'`이면 통과시킴. 현대 UI 버튼/카드의 대부분은 기본 상태에서 `box-shadow`를 가지므로, `outline: none` 접근성 회귀를 광범위하게 놓침.
- **권고 수정**: `outline`과 `box-shadow` 역시 반드시 `focused` vs `blurred` 상태 차분(`focused.shadow !== blurred.shadow`, `focused.olWidth !== blurred.olWidth || focused.olStyle !== blurred.olStyle`)으로 검증해야 함.

#### `[QA-03]` 심각도: **High (P1)** — `mobile.cta.touch`가 시각 숨김 WCAG 스킵 링크(`Skip to content`)를 주 CTA로 오선택 (실제 사이트 6/7 실패)
- **실측 결과 (실제 라이브 웹사이트 7곳, `375×812`)**:
  | 사이트 | `mobile.cta.touch` | 선택된 요소 라벨 | 측정 크기(`w×h`) | `hit` | 실패 원인 |
  |---|---|---|---|---|---|
  | `wikipedia.org` | **fail** | `"Jump to content"` | `1×1px` | `false` | `sr-only` 접근성 스킵 링크 오선택 |
  | `developer.mozilla.org` | **fail** | `"Skip to main content"` | `371×50px` | `false` | 화면 밖 숨김 스킵 링크 오선택 |
  | `linear.app` | **fail** | `"Skip to content →"` | `375×32px` | `false` | 숨김 스킵 링크 오선택 |
  | `github.com` | **fail** | `"Skip to content"` | `1×1px` | `false` | `sr-only` 스킵 링크 오선택 |
  | `example.com` | **fail** | `"Learn more"` | `83×21px` | `true` | 인라인 텍스트 링크 높이 21px (<24px) |
  | `news.ycombinator.com` | **fail** | `"A"` | `20×20px` | `true` | 상단 아이콘/로고 링크 (<24px) |
  | `stripe.com` | **pass** | `"Get started"` | `343×44px` | `true` | 정상 |
- **문제점**: WCAG 2.4.1(Bypass Blocks)을 준수해 페이지 최상단에 `sr-only` 스킵 링크를 둔 사이트일수록 `mobile.cta.touch`에서 **역설적으로 실패**함.
- **권고 수정**: 후보 필터에서 `clip`/`clip-path`, `opacity === '0'`, `pointer-events === 'none'`, `w <= 2 || h <= 2`, `href^="#"` 스킵 링크(`skip`/`jump to`) 및 `header`/화면 밖 숨김 요소를 제외하고, 가시 영역 내 실제 CTA(`button`, `input[type=submit]`, 버튼 스타일 링크 등)를 우선 선택.

#### `[QA-04]` 심각도: **High (P1)** — `desktop.nav.keyboard`의 Web Components / Shadow DOM 미지원으로 정상 사이트 오탐
- **실측 결과**:
  - `https://developer.mozilla.org/en-US/` (9,409ms): `desktop.nav.keyboard: "fail"`, `noIndicator: 3`, `noIndicatorSample: ["MDN-PLACEMENT-TOP|", "MDN-SEARCH-BUTTON|", "MDN-USER-MENU|"]`.
  - `https://github.com` (16,515ms): `desktop.nav.keyboard: "fail"`, `noIndicator: 1`, `noIndicatorSample: ["INPUT|_R_9j8l_"]` (포커스 링이 부모 래퍼 컨테이너에 그려지는 디자인 패턴 미감지).
- **원인 (`dist/render.mjs:252`)**: `document.activeElement`만 조회하고 `while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement`로 Shadow Root 내부 실제 포커스 요소를 추적하지 않으며, `:focus-within`으로 부모 컨테이너에 포커스 링을 표시하는 패턴도 검사하지 않음.

#### `[QA-05]` 심각도: **High (P1)** — CSS Color 4(`oklch`/`display-p3`) 미지원 및 다크모드 배경색 순백(`rgb(255,255,255)`) 오추출
- **실측 결과**:
  1. `css-color4.html` (`color: oklch(0.25 0.05 260)`, `background-color: oklch(0.97 0.01 80)`, `color(display-p3 ...)`):
     - `brandTokens.text: []`, `brandTokens.bg: []` → **색상 토큰 0% 추출** (Tailwind CSS v4 기본 출력 포맷인 `oklch` 환경에서 브랜드 색상 보호 기능 사실상 무력화).
  2. `dark-no-bg-elements.html` (`html { background: #0d1117 }`, `body { background: transparent }`, `button { background: rgba(255,255,255,0.08) }`):
     - `style['color.bg']: "rgb(255, 255, 255)"` (어두운 `#0d1117` 페이지가 순백으로 판정됨!).
  3. 실제 라이브 `https://linear.app` (다크 테마):
     - `style['color.text']: "rgb(247, 248, 248)"`, `style['color.bg']: "rgb(255, 255, 255)"` (`n=17`). 다크모드 사이트가 흰 글자 + 흰 배경으로 기록됨.
  4. 실제 라이브 `https://example.com`: `brandTokens.bg: []` (`topBg: null`).
- **원인 (`dist/render.mjs:99-118`)**:
  - `querySelectorAll('body, body *')`가 `document.documentElement`(`<html>`)을 누락함.
  - `isOpaque()`가 `alpha === 0`만 제외하고 `rgba(255,255,255,0.08)` 같은 반투명 배경을 통과시킨 뒤 `normRgb()`가 알파 채널을 절사해 불투명 `rgb(255, 255, 255)`로 왜곡함.
  - `normRgb()`가 `rgba?()` 정규식만 지원해 `oklch()`/`lab()`/`color()`를 전부 버림(브라우저 내 1×1 canvas `fillStyle` 변환으로 sRGB 정규화 가능).
  - 배경색을 화면 점유 면적(area)이 아니라 DOM 요소 개수로 집계해 작은 뱃지/버튼이 페이지 캔버스 배경을 압도함.

#### `[QA-06]` 심각도: **High (P1)** — `guard --render --profile` 자기 비교 시 `policy:policy:gap` 이중 접두사 및 영구 `review` 강등
- **재현 명령**:
  ```bash
  ai-tell profile responsive-ok.html --render --out responsive-profile.json
  ai-tell guard responsive-ok.html responsive-ok.html --render --profile responsive-profile.json --format json
  ```
- **실측 결과**:
  - 동일한 정상 페이지(`responsive-ok.html`)를 자신의 프로필로 비교했음에도 `decision: "review"`, `autoApply: false`, `reviews: ["policy:policy:gap"]` 반환.
- **원인**: `dist/brand-policy.mjs:25`가 `t.gaps`가 빈 배열(`[]`)일 때도 `'gap': { allowed: [], weight: 5 }`를 무조건 생성 → `dist/policy.mjs:24`가 `!r.allowed.length`를 이유로 `'policy:gap'`을 추가 → `guardAll()`이 다시 `'policy:'` 접두사를 붙여 `'policy:policy:gap'`이 됨. CSS `gap`을 쓰지 않는 모든 페이지(`example.com`, `hackernews` 등)는 `--profile` 사용 시 절대 `pass`할 수 없음.

#### `[QA-07]` 심각도: **High (P1)** — CLI `parseArgs`의 값 누락 오변환(`--max-score` → `1`), 미등록 플래그의 위치 인자 삼킴, 오타 무시
- **실측 결과**:
  - `LNT-07`/`LNT-08`: `ai-tell lint slop.tsx --max-score` (값 누락) → `flags['max-score'] = true` → `Number(true) === 1`로 조용히 변환되어 오류 없이 임계값 `1`로 평가됨(`clean.html`은 exit `0`, `slop.tsx`는 exit `1`).
  - `LNT-09`: `ai-tell lint slop.tsx --max-score=` → `Number("") === 0`으로 조용히 임계값 `0` 적용.
  - `LNT-05`: `ai-tell lint clean.html --max-score -5` → 음수 허용으로 0/100 정상 파일이 `[FAIL]`(exit 1).
  - `LNT-10`: `ai-tell lint --unknown-flag clean.html` → 미등록 플래그가 다음 위치 인자 `clean.html`을 값으로 삼켜 `"검사할 파일 또는 폴더 경로를 지정하세요"` 오안내.
  - `LNT-11`: `ai-tell lint clean.html --maxscore 10` → 플래그 오타가 경고 없이 무시되어 CI가 exit `0`으로 통과.
- **권고 수정**: Node.js 내장 `util.parseArgs({ strict: true, options: ... })` (Node >=18.18 내장, 제로 의존성)로 교체하고 `--max-score`의 `0 <= n <= 100` 범위·비어 있지 않은 숫자 문자열 검증을 강제.

#### `[QA-08]` 심각도: **Medium (P2)** — 하드코딩된 2개 뷰포트(`375×812`, `1280×800`)로 인한 `320px` 소형 모바일·`768px` 태블릿 가로 넘침 사각지대
- **실측 결과 (`viewport-blindspot.html`)**:
  - `renderAudit()`: `mobile.overflow: "pass"` (0px), `desktop.overflow: "pass"` (0px) — 6/6 전체 통과.
  - 독립 Playwright 5-뷰포트 실측:
    | 뷰포트 | `overflowPx` | `renderAudit` 탐지 여부 |
    |---|---:|---|
    | `320×568` (소형 모바일) | **40px** | 미탐지 |
    | `375×812` (audit mobile) | 0px | 탐지 대상 |
    | `768×1024` (태블릿 세로) | **152px** | 미탐지 |
    | `1280×800` (audit desktop) | 0px | 탐지 대상 |
    | `1440×900` (데스크톱) | 0px | 미탐지 |
- **권고 수정**: 기본 뷰포트에 `320px` 또는 `768px` 태블릿을 포함하거나 `--viewports 320x568,375x812,768x1024,1280x800` 옵션을 CLI/API에 노출.

#### `[QA-09]` 심각도: **Medium (P2)** — `--brand` / `--profile` JSON 스키마 미검증으로 인한 원시 `TypeError` 크래시 및 `null` 무음 무시
- **실측 결과**:
  - `GRD-08`: `ai-tell guard before.html after.html --brand null.json` → `오류: Cannot read properties of null (reading 'lockedColors')` (exit 1)
  - `GRD-09`: `--brand bad-brand-types.json` (`{ "allowed": 123 }`) → `오류: (raw.allowed || []) is not iterable` (exit 1)
  - `GRD-10`: `--profile empty-obj.json` (`{}`) → `오류: Cannot read properties of undefined (reading 'fonts')` (exit 1)
  - `GRD-11`: `--profile null.json` (`null`) → falsy로 취급되어 **경고 없이 무시**되고 exit `0` 반환!
- **권고 수정**: JSON 파싱 직후 `typeof raw === 'object' && raw !== null && !Array.isArray(raw)` 및 배열/필수 키(`tokens.fonts` 등) 스키마 검증과 명확한 사용자 오류 메시지 제공.

#### `[QA-10]` 심각도: **Medium (P2)** — URL 인자 및 `--out` 미존재 상위 폴더에 대한 원시 `ENOENT` 오류
- **실측 결과**:
  - `GRD-14`: `ai-tell guard https://example.com https://example.com --render` → `ENOENT: no such file or directory, open '...\https:\example.com'` (exit 1).
  - `PRF-04`: `ai-tell profile https://example.com` (`--render` 미지정) → 원시 `ENOENT` (URL은 `--render`가 필요하다는 안내 없음).
  - `PRF-06`: `ai-tell profile clean.html --out no-such-dir/out.json` → 원시 `ENOENT` (`mkdirSync(dirname(out), { recursive: true })` 미호출).

#### `[QA-11]` 심각도: **Medium (P2)** — Playwright 부재 안내 문구 누락, `hasPlaywright` 루트/타입 미노출, 서브패스 타입 정의 부재
- **실측 결과**:
  - 완전 격리 환경(`no-pw-qa`)에서 `hasPlaywright()` → `false`, `guard --render` / `profile --render` → exit `1`로 안전하게 차단됨.
  - 그러나 오류 문구가 `npm install -D playwright-core`만 안내하고 **`npx playwright-core install chromium`**(브라우저 바이너리 설치)을 누락해 Chrome/Edge가 없는 Linux/CI 환경에서 2차 실패를 유발함.
  - `hasPlaywright`가 `ai-tell-linter/render`에서는 export되지만 루트(`dist/index.mjs`)와 `dist/index.d.ts`에는 누락됨.
  - `package.json`의 `exports` 서브패스 6개(`./rules`, `./guard`, `./policy`, `./brand`, `./brand-extract`, `./render`)에 `"types"` 조건이 없어 TypeScript `moduleResolution: "nodenext"`/`"bundler"` 환경에서 서브패스 import 시 타입 해석 실패.

#### `[QA-12]` 심각도: **Low (P3)** — 단독 웹앱(`ai-tell-linter.html`) 모바일 탭 줄바꿈·한국어 줄바꿈 및 도그푸딩 오탐
- **실측 결과 (`look.js` 시각 검증: `320×568`, `375×812`, `1280×800` + `renderAudit` 6/6 통과)**:
  - 콘솔 에러 0건, 가로 넘침 0px, 샘플 로드(`#sample`) → 진단(`#run`, 100/100) → 가드 탭 전환(`#tab-guard`) 모두 정상 작동.
  - 개선 사항:
    1. `<=375px` 모바일에서 상단 탭 2개가 2줄로 줄바꿈되며 활성 탭의 하단 테두리 병합 스타일이 어긋남.
    2. 모바일에서는 입력창이 상단에 위치하나 안내 문구가 `"왼쪽에 코드를 넣고"`로 고정됨.
    3. `word-break: keep-all` 미지정으로 한국어 단어가 어절 중간에서 잘림(`색입니\n다.`, `누르세\n요.`).
    4. 도그푸딩 테스트(`ai-tell lint ai-tell-linter.html`): HTML 내 `<script>` 정규식 정의 및 `placeholder="예: from-purple, backdrop-blur"` 속성까지 정적 스캔되어 **88/100(규칙 13개)** 으로 오탐됨.

---

## 3. 실제 측정 데이터 상세 (라이브 웹사이트 & 로컬 경계 테스트)

### 3.1 실제 웹사이트 7곳 + 404 블랙박스 측정표 (`renderAudit`)

| 대상 | 소요(ms) | `mobile.overflow` | `mobile.cta.touch` | `desktop.overflow` | `desktop.nav.keyboard` | 추출 폰트 (`n`) | 추출 배경 (`n`) | 비고 |
|---|---:|---|---|---|---|---|---|---|
| `example.com` | 9,208 | pass (0px) | **fail** (`83×21`) | pass (0px) | pass (1 stop) | `system-ui` (13) | **없음 (`null`)** | 배경 미추출 |
| `news.ycombinator.com` | 4,741 | pass (0px) | **fail** (`20×20`) | pass (0px) | pass (15 stops) | `Verdana` (746) | `rgb(255,102,0)` (2) | `h1`/`p` 없음 |
| `en.wikipedia.org` | 5,535 | **fail** (745px) | **fail** (`1×1`, skip) | pass (0px) | pass (13 stops) | `sans-serif` (911) | `rgb(255,255,255)` (13) | 데스크톱 뷰 리다이렉트 없음(en.wikipedia) + skip 링크 오선택 |
| `developer.mozilla.org` | 9,409 | pass (0px) | **fail** (`371×50`, skip) | pass (0px) | **fail** (3 Shadow DOM) | `Inter` (354) | `rgb(33,36,38)` (5) | skip 링크 + Web Components 오탐 |
| `stripe.com` | 6,742 | pass (0px) | **pass** (`343×44`) | pass (0px) | pass (15 stops) | `sohne-var` (1560) | `rgb(229,237,245)` (10) | 유일한 6/6 통과 |
| `linear.app` | 10,902 | pass (0px) | **fail** (`375×32`, skip) | pass (0px) | pass (13 stops) | `Inter Variable` (890) | **`rgb(255,255,255)` (17)** | 다크모드인데 순백 배경 오추출 + skip 링크 |
| `github.com` | 16,515 | pass (0px) | **fail** (`1×1`, skip) | pass (0px) | **fail** (1 input) | `Mona Sans VF` (868) | `rgb(255,255,255)` (27) | skip 링크 + `:focus-within` 미감지 |
| `example.com/...404` | 8,360 | pass (0px) | fail (`83×21`) | pass (0px) | pass (1 stop) | `system-ui` (13) | 없음 | **HTTP 404 무감지** |

### 3.2 성능 및 스트레스 실측 (CLI)
- 일반 단일 파일 린트: `89~110ms`
- 대용량 파일(`huge.html`, ~250KB, 반복 클래스 6,000회 + 카피 2,000회): **`141ms`** (ReDoS 백트래킹 지연 없음 — 양호)
- 빈 파일(`0 bytes`), 공백 파일, 바이너리 쓰레기(`PNG` 헤더), 대문자 확장자(`UPPER.HTML`), 한글·공백 파일명(`한글 파일.html`), 중첩 `node_modules` 제외: **모두 크래시 없이 정상 처리**
- Windows `.cmd` 바이너리 래퍼(`ai-tell.cmd`, `ai-tell-linter.cmd`): **정상 실행 (`1.0.0`)**

---

## 4. 공식 문서 기반 npm · GitHub Actions 배포 설정 감사

### 4.1 감사 항목별 판정표

| ID | 심각도 | 대상 | 현재 상태 | 공식 문서 근거 및 문제점 | 권고 조치 |
|---|---|---|---|---|---|
| `CFG-01` | **Critical (P0)** | `package.json` | `repository`, `homepage`, `bugs`, `author`, `publishConfig` 누락 | **npm Trusted Publishing & Provenance 공식 문서**: `package.json`의 `repository.url`이 GitHub 저장소와 정확히 일치(대소문자 포함)하지 않으면 OIDC 배포 및 provenance 서명 검증이 `422 Unprocessable Entity`로 실패함. | `"repository": { "type": "git", "url": "git+https://github.com/<owner>/<repo>.git" }`, `"homepage"`, `"bugs"`, `"publishConfig": { "access": "public" }` 추가. |
| `CFG-02` | **High (P1)** | `README.md`, `ai-tell-linter.html` | `npx ai-tell ...` 안내 | **npm `npx`/`npm exec` 공식 문서**: 바이너리명(`ai-tell`)이 패키지명(`ai-tell-linter`)과 다르면 미설치 환경에서 `npx ai-tell`은 npm에서 `ai-tell` 패키지를 탐색해 404 실패하거나 제3자 패키지를 실행함. `-p` 옵션 또는 패키지명과 동일한 bin명 사용이 필수. | `npx ai-tell-linter ...` 또는 `npx -p ai-tell-linter ai-tell ...`로 수정. |
| `CFG-03` | **High (P1)** | `package.json` + `.github/workflows/ci.yml` | `engines.node: ">=18.18.0"`, `test: "node --test guard/*.test.ts"`, CI matrix `[22, 24]` | **Node.js TypeScript 공식 문서**: 플래그 없는 `.ts` 직접 실행(type stripping)은 **Node.js v22.18.0+** 에서 기본 활성화됨(v22.6.0~22.17은 `--experimental-strip-types` 필요). 배포된 `dist/*.mjs` 런타임은 Node 18.18+에서 동작 가능하나 `npm test`/`npm run build`는 Node 18/20에서 실패하며, CI는 Node 18/20 런타임(CLI 스모크)과 Windows/macOS를 전혀 검증하지 않음. | CI에 `node-version: [18, 20]` 런타임 CLI 스모크 잡 및 `windows-latest` 매트릭스 추가, 또는 개발/테스트 최소 Node 버전(22.18+)을 README/문서에 명시. |
| `CFG-04` | **High (P1)** | `.github/workflows/ci.yml` (및 부재한 `release.yml`) | `permissions` 미지정, `timeout-minutes`/`concurrency` 미지정, `playwright-core` 버전 미고정, OIDC 배포 워크플로 없음 | **GitHub Actions 보안 강화 공식 문서**: 워크플로 최상위에 `permissions: { contents: read }` 최소 권한을 명시해야 함. **npm Trusted Publishing 공식 문서**: OIDC 배포에는 `permissions: { contents: read, id-token: write }`, **npm CLI `>= 11.5.1`** (`npm install -g npm@latest`), `NODE_AUTH_TOKEN` 미설정, `release`/`v*` 태그 트리거가 필수. | (1) `ci.yml`에 `permissions: { contents: read }`, `concurrency`, `timeout-minutes: 15`, `playwright-core` 버전 고정, 액션 커밋 SHA 고정 적용. (2) `.github/workflows/release.yml` OIDC Trusted Publishing 워크플로 신설. |
| `CFG-05` | **Medium (P2)** | `package.json` (`exports`) | `"."`만 `"types"` 포함, 나머지 6개 서브패스는 `.mjs` 단일 문자열 | **Node.js/npm `package.json` exports 공식 문서**: TypeScript `nodenext`/`bundler` 소비자가 `ai-tell-linter/render` 등을 import할 때 각 서브패스에도 `"types"` 조건이 있어야 타입 해석됨. | 서브패스별 `.d.ts` 생성 및 `{ "types": "./dist/xxx.d.ts", "import": "./dist/xxx.mjs" }` 조건부 export 적용. |
| `CFG-06` | **Low (P3)** | `ai-tell-linter-1.0.0.tgz` 타볼 품질 | `bin/ai-tell.mjs`는 LF(양호), `dist/guard.mjs`·`rules.mjs`·`brand-extract.mjs`는 CRLF 혼합. `guard/*.tgz` 로컬 잔존 | Unix shebang(`#!/usr/bin/env node`)은 LF로 안전하나 `dist/*.mjs` 줄바꿈이 혼재됨. | `.gitattributes`에 `* text=auto eol=lf` 명시 및 빌드 출력 LF 정규화. |

- **긍정 평가 (공식 문서 부합)**:
  - `ci.yml`에서 브라우저 바이너리를 `actions/cache`로 캐싱하지 않고 `npx playwright-core install --with-deps chromium`을 실행하는 방식은 **Playwright 공식 CI 가이드**(OS 시스템 의존성은 캐시 불가하며 바이너리 캐시 대비 실익이 적음)에 정확히 부합함.
  - `package.json`의 `peerDependencies` + `peerDependenciesMeta.playwright-core.optional: true` 구성은 **npm v7+ 공식 문서**(선택적 피어 의존성 자동 설치 방지)에 정확히 부합하며, 실제 오프라인 설치 시 `added 1 package`로 제로 의존성 설치가 확인됨.
  - `bin/ai-tell.mjs`가 LF 줄바꿈과 `#!/usr/bin/env node` shebang을 유지해 Linux/macOS 실행 호환성 확보.

### 4.2 참고한 공식 문서 출처
1. npm Docs — Trusted Publishing (OIDC) & npm CLI >= 11.5.1 / Provenance: https://docs.npmjs.com/trusted-publishers/ , https://docs.npmjs.com/generating-provenance-statements
2. npm Docs — `package.json` (`repository`, `exports`, `bin`, `files`, `engines`, `peerDependenciesMeta`, `prepack`): https://docs.npmjs.com/cli/v11/configuring-npm/package-json
3. npm Docs — `npx` / `npm exec` (`-p` / `--package` option): https://docs.npmjs.com/cli/v11/commands/npm-exec
4. GitHub Docs — Security hardening for GitHub Actions & Publishing Node.js packages: https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions , https://docs.github.com/en/actions/use-cases-and-examples/publishing-packages/publishing-nodejs-packages
5. Node.js Docs — Modules: TypeScript (Type Stripping v22.6 / default v22.18): https://nodejs.org/api/typescript.html
6. Playwright Docs — Continuous Integration (GitHub Actions & browser caching stance): https://playwright.dev/docs/ci-intro

---

## 5. 우선순위별 수정 로드맵 (팀 전달용)

1. **즉시 차단 해제 (P0 — v1.0.1 출시 필수)**:
   - `QA-01`: `render.mjs`에서 `page.goto()` 예외 삼킴 제거, `response.status() >= 400` 및 `chrome-error://` 검출 실패 처리.
   - `QA-02`: `desktop.nav.keyboard`의 `box-shadow`·`outline` 판정을 반드시 `focused !== blurred` 차분 비교로 수정.
   - `CFG-01`: `package.json`에 `repository`·`homepage`·`bugs`·`publishConfig` 추가.
2. **실전 정확도·안정성 보강 (P1)**:
   - `QA-03`/`QA-04`: `mobile.cta.touch`에서 `sr-only`/스킵 링크 제외, `desktop.nav.keyboard`에 Shadow DOM(`shadowRoot.activeElement`) 및 `:focus-within` 감지 추가.
   - `QA-05`: `pageBrandTokens()`에 `<html>` 포함, 반투명 `rgba` 필터링/합성, CSS Color 4(`oklch`/`display-p3`) canvas sRGB 정규화, 면적 가중 배경색 산출 도입.
   - `QA-06`: `toBrandRules()`에서 빈 토큰 배열(`gaps: []` 등)은 규칙 생성 생략 및 `guardAll()` 이중 접두사(`policy:policy:`) 제거.
   - `QA-07`: CLI 인자 파서를 `node:util` `parseArgs({ strict: true })`로 전환하고 `--max-score` 값 누락/빈값/음수 검증.
   - `CFG-02`/`CFG-03`/`CFG-04`: README/HTML의 `npx` 예시 교정, `ci.yml` 최소 권한·타임아웃·Node 18/20 스모크·Windows 추가, OIDC `release.yml` 작성.
3. **완성도 마감 (P2/P3)**:
   - `QA-08`~`QA-12`, `CFG-05`~`CFG-06`: 커스텀 뷰포트 옵션(`320px`/`768px`), `--brand`/`--profile` JSON 스키마 검증, URL 안내 및 `--out` 디렉터리 자동 생성, `hasPlaywright` 루트/타입 노출 및 서브패스 `.d.ts`, `ai-tell-linter.html` 모바일 탭·`word-break: keep-all`·`<script>` 제외 보강.
