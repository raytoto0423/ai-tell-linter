# AI-Tell Linter & Brand Guard

프론트엔드 코드(HTML · CSS · JSX · TSX · Tailwind · Vue · Svelte)에서 **AI 기본값 흔적(AI-Tell)** 을 정적 진단하고, 디자인 수정 전후의 **브랜드 고유 의도·기존 기능·접근성**을 보호하며 **2차 획일화(평균적 우수 디자인으로의 수렴)** 를 차단하는 제로 의존성 도구입니다.

> **포지셔닝**: 이 도구는 *디자인 획일성·브랜드 보호·변경 안전성* 진단이 주력입니다. 점수는 "기본값이 반복되는 정도"이며 **AI 생성 여부 판별기가 아닙니다**. 판별 용도는 실험 기능으로 분리했고, 독립 검증(사람 표본 오탐·일반 AI 생성물 재현율)을 통과하기 전까지 CI 차단이나 "AI가 만들었다"는 판정에 쓰지 마세요.

## 핵심 원칙

1. **브랜드 고유 의도 최우선**: 우수 디자인의 평균을 학습해 또 다른 획일화를 만들지 않습니다. 브랜드가 선언한 토큰(허용 토큰·잠긴 브랜드 프로필)은 항상 우선합니다.
2. **기능·접근성 회귀 차단**: 디자인이 아무리 깔끔해도 이벤트 핸들러, 폼, 링크, `id`/`data-testid`, ARIA, 키보드 포커스, 모바일 터치·가로 넘침을 망가뜨리면 `block`으로 차단합니다.
3. **검증 누락 시 자동 적용 금지**: 필수 검증(브라우저 렌더링·동작 테스트·정책 비교)이 빠지면 통과시키지 않고 `review`(`autoApply: false`)로 보류합니다.

---

## 빠른 시작

### 1. CLI 사용 (Node.js >= 18.18, 기본 기능 제로 의존성)

```bash
# 17개 규칙 목록 확인
npx ai-tell-linter rules

# 파일 또는 디렉터리 정적 린트 (CI 임계값: 39점 초과 시 exit code 1)
npx ai-tell-linter lint src/ --max-score 39 --allow "Inter,rounded-xl"

# JSON / Markdown 리포트 출력
npx ai-tell-linter lint src/Landing.tsx --format markdown

# 디자인 변경 전/후 정적 가드 (기능 삭제·브랜드 서명 훼손 시 exit code 1)
npx ai-tell-linter guard before.html after.html --signature "#b6361b,Fraunces" --forbidden "from-purple"

# 실제 브라우저 렌더링·모바일/PC 가로 넘침·터치 타겟·키보드 포커스까지 검증 (playwright-core 필요)
# 기본 모바일·PC에 320×800, 768×1024 가로 넘침 검사 추가 (각 변 1~8192px)
npx ai-tell-linter guard before.html after.html --render --viewports 320,768x1024 --profile brand-profile.json

# 페이지에서 브랜드 토큰 프로필 추출 (autoApply는 항상 false로 초기화)
npx ai-tell-linter profile page.html --render --out brand-profile.json
```

### 2. 브라우저 웹 앱 (설치 없이 100% 로컬 실행)

`ai-tell-linter.html`을 브라우저에서 바로 열면 서버 전송 없이 두 가지 도구를 사용할 수 있습니다.
- **정적 린터**: 코드 붙여넣기 · 파일 드래그 앤 드롭 · 브랜드 허용 토큰 · 규칙 17개 토글 · JSON/Markdown 내보내기 · 링크 공유
- **변경 가드 (Before → After)**: 브랜드 서명 유지율(접근성 명도 보정 허용) · 금지 토큰 · 기능 요소 손실 차단 · AI 기본값 잔존율 판정

### 3. Node.js API

```js
import { analyze, guardChange, guardAll, renderAudit, AUDIT_TEST_IDS } from 'ai-tell-linter';

// 1) 정적 린트
const lint = analyze(code, ['Inter']);
console.log(lint.score, lint.results.map((r) => r.rule.id));

// 2) 변경 전/후 정적 가드
const report = guardChange({
  before,
  after,
  brand: { name: 'Studio', signature: ['#b6361b', 'Fraunces'], allowed: [], forbidden: ['from-purple'] },
});
console.log(report.verdict, report.violations);

// 3) 렌더링·동작 검증 통합 가드 (playwright-core 설치 시)
const [bSnap, aSnap] = await Promise.all([renderAudit('before.html'), renderAudit('after.html')]);
const full = guardAll({
  before,
  after,
  brand: { name: 'Studio', signature: [], allowed: [], forbidden: [] },
  policy: {
    brand: {},
    axes: ['font', 'layout', 'radius', 'density', 'surface'],
    templates: {
      aiHeroCenter: { font: 'inter', layout: 'center', radius: 'round', density: 'airy', surface: 'gradient' },
    },
    checks: AUDIT_TEST_IDS,
  },
  beforeSnapshot: bSnap,
  afterSnapshot: aSnap,
});
console.log(full.decision, full.autoApply);
```

---

## 17개 AI-Tell 규칙 (18개 공개 사이트 실측 보정)

| ID | 규칙 | 가중치 | 최소 건수 |
|---|---|---:|---:|
| `gradient` | 보라·인디고 그라데이션 | 12 | 1 |
| `copy` | 상투적인 마케팅 카피 (`Revolutionize`, `Seamless`, `혁신적인` 등) | 10 | 1 |
| `gradtext` | 그라데이션 글자 (`bg-clip-text`) | 8 | 1 |
| `grid3` | 3열 균일 카드 그리드 (`grid-cols-3`, `repeat(3, 1fr)`) | 8 | 1 |
| `palette` | 기본 회색 팔레트만 사용 (커스텀 hex/CSS 변수 없음) | 7 | 6 |
| `radius` | 모든 요소에 같은 큰 둥근 모서리 (`rounded-xl/2xl/3xl`) | 6 | 4 |
| `shadow` | 그림자 남발 (`shadow-lg/xl/2xl`) | 6 | 3 |
| `emoji` | UI 안의 이모지 (©®™▶✓ 기호 오탐 제외) | 6 | 3 |
| `icons` | 아이콘 라이브러리 과다 import (5개 이상) | 6 | 1 |
| `ctapair` | “시작하기 + 더 알아보기” 인접 버튼 한 쌍 (500자 이내) | 6 | 1 |
| `glass` | 글래스모피즘 (`backdrop-blur` + 반투명 패널) | 6 | 1 |
| `blob` | 흐릿한 장식 원 (`blur-2xl/3xl`) | 6 | 1 |
| `inter` | Inter 단일 폰트 (다른 서체·serif·mono 조합 없음) | 5 | 1 |
| `motion` | 의미 없는 움직임 (`animate-pulse/bounce`, `hover:scale`, `transition-all`) | 4 | 4 |
| `space` | 과도하게 넓은 구획 여백 (`py-24/28/32`) | 4 | 3 |

### 실측 보정 근거 (18개 공개 사이트)
- **사람이 만든 사이트 13곳** (Hacker News, Wikipedia, Craigslist, GOV.UK, The Guardian, BBC, Stripe, Linear, GitHub, Mozilla, Basecamp, Ars Technica, python.org): **0~26점** (특징 0~3개)
- **기본 디자인시스템 / AI 도구 사이트 5곳** (Vercel, Tailwind CSS, shadcn/ui, Lovable, v0): **42~66점** (특징 7~9개)

### 검증 범위와 한계 (벤치마크 기록: `benchmark/RESULT-improve-Claude.md`)
- **websim 짧은 페이지(30KB 이하)**: 점수>30 기준 F1 약 0.88~0.89, 재현율 0.79~0.83, 사람 대조군 오탐 4/89(튜토리얼·데모 위주 표본). 단 실제 사이트(Design2Code, 30KB 이하 149개)에서는 오탐이 14.8%(22/149)였습니다.
- **일반 AI 생성물에는 통하지 않습니다**: WebSight(v0.1 인라인 CSS, v0.2 Tailwind) 재현율은 0~3%였습니다. `inlinedef`·`smallbundle`은 websim에 맞춘 규칙입니다.
- **긴 페이지(30KB 초과)**: websim sonnet 기준 탐지율 약 0.75%로 거의 잡지 못합니다(새 표본 400개에서 1.8%). 이 구간 사람 페이지 오탐은 0/335라서, 긴 페이지에서는 점수가 AI와 사람을 구분하지 못합니다.
- 사람 대조군은 튜토리얼·데모 저장소 위주의 소규모 표본이었고, 실제 사이트 표본에서 짧은 페이지 오탐은 더 높게 나왔습니다(7차 기록). 점수는 "획일성 신호"이지 AI 생성 판별기가 아닙니다.

---

## 반복 진단 (점수 제외)

`ai-tell lint` 출력 끝에 "반복(점수 제외)" 줄이 붙습니다. 같은 클래스 묶음(20자 이상)이 3번 이상, 같은 태그·클래스 뼈대가 3번 이상, 같은 두 단어로 시작하는 문구가 3번 이상일 때 줄 번호와 함께 보여 줍니다. 점수와 `--max-score`에는 영향이 없고, JSON 출력의 `repetition` 필드와 API `repetition(code)`로도 얻을 수 있습니다. **검증 결과(benchmark/RESULT-repetition-Claude.md):** 이 신호는 AI와 사람을 구분하지 못합니다. 3회 이상 반복이 나온 페이지 비율이 사람 69%, AI 짧은 페이지 40%, AI 긴 페이지 71%이고, 크기가 비슷하면 사람이 같거나 더 높습니다. 그래서 "AI 판별"이 아니라, 의도한 반복(카드·목록)인지 확인하는 용도로만 보세요.

## PR 자동 점수 댓글 (GitHub Action)

PR에서 바뀐 html/jsx/tsx/css/vue/svelte 파일만 검사해, 점수 표와 규칙별 수정 안내를 **PR 댓글 하나**로 게시하고 다시 실행하면 같은 댓글을 갱신합니다. 다른 저장소에서 아래 파일을 `.github/workflows/ai-tell.yml`로 추가하면 됩니다.

```yaml
name: AI-Tell
on: pull_request
permissions:
  contents: read
  pull-requests: write   # 댓글 작성에 필요
jobs:
  ai-tell:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0   # 변경 파일 비교에 필요
      - uses: raytoto0423/ai-tell-linter@main
        with:
          max-score: 39    # 선택: 초과하면 체크 실패
```

- 포크에서 온 PR은 기본 토큰이 읽기 전용이라 댓글이 달리지 않습니다.
- 안정 사용을 위해 `@main` 대신 태그나 커밋 SHA 고정을 권장합니다.

## GitHub Actions CI 연동 예시

```yaml
- name: AI-Tell Linter
  run: npx ai-tell-linter lint src/ --max-score 39 --format markdown
```

## 개발 및 검증 스크립트

```bash
npm run build       # guard/*.ts, *.mts, *.mjs -> dist/*.mjs + dist/index.d.ts (제로 의존성)
npm run sync        # guard/rules.mjs -> ai-tell-linter.html 규칙 동기화
npm run sync:check  # HTML과 rules.mjs 일치 검증
npm test            # 전체 단위·브랜드·렌더링·CLI 테스트 실행
npm run check       # build + sync:check + test 일괄 검증
```

## 라이선스

MIT
