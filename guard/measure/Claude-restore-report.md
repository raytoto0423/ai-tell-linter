# 4개 사이트 복원 검증 결과 (Claude)

## 정정
- 이전 보고의 "CSS 복원 완료"는 가로 넘침 기준으로만 맞았다. 복원본은 CSS를 `<style>`로 합치면서 상대경로 `url()`이 사이트 주소 기준으로 풀려 Stripe·GitHub 폰트가 404였다(Mozilla·Linear는 영향 없음). 시트 주소 기준 절대경로로 바꿔 해결했다(`Claude-verify-visual.mjs`의 `absUrls`).
- 이전 `Claude-restore-check.mjs`는 오프라인 검사라 폰트·이미지를 보지 못했다. 이번 `Claude-verify-visual.mjs`가 이를 대체하는 검증이다.

## 방법
원본 라이브 페이지와 복원본(JS 제거, 같은 주소에서 렌더)을 375px·1280px에서 비교: 로드된 폰트, 문서 높이, 가로 스크롤, 첫 화면 픽셀 차이(RGB 합 차 60 초과 비율).

| 사이트 | 폰트 | 높이 일치 | 가로 넘침 | 첫 화면 차이 375/1280 | 판정 |
|---|---|---|---|---|---|
| mozilla | 동일 | 완전 일치 | 없음 | 0.6% / 0.5% | 통과 |
| github | 동일 | 1280 일치, 375 0.7% | 없음 | 4.4% / 1.3% | 통과(주의) |
| stripe | 동일 | 1280 일치, 375 6% | 없음 | 31.8% / 24.7% | 통과(주의) |
| linear | 동일 | 1% 이내 | 없음 | 10.2% / 6.4% | 불합격 |

- github: 마스코트 이미지와 제목 색 애니메이션 등 JS가 그리는 부분이 빠짐. 정적 토큰(타이포·색·간격)만 학습 대상.
- stripe: 히어로 그라데이션 아트워크(JS 렌더)와 실시간 숫자가 빠져 픽셀 차이가 큼. 글꼴·레이아웃·간격은 동일. 정적 토큰만 학습 대상.
- linear: 제목·UI 글자 크기 비율이 원본과 다름(제목이 작고 앱 화면 글자가 큼). 원인은 확인하지 못했다(JS가 크기를 정하는 것으로 추정). 학습 차단 유지.

## 적용 상태
학습 허용: mozilla, github, stripe (정적 토큰 한정). 학습 차단: linear. 자동 적용(autoApply)은 4곳 모두 false 유지.
결과 상세: `Claude-eligibility.json`, 스크린샷: `verify-Claude\`

## 정정: Linear (최종)
- 원인 확인: 글자 크기 불일치는 자바스크립트가 실행 중 `<head>`에 주입하는 `<style>`(172개 규칙, 약 60KB)이 정적 복원본에 없어서 생긴 것. 원본 h1 44px / 복원본 16px, 앱 화면 글자 11.98px / 16px.
- 조치: 라이브 페이지의 CSSOM에서 주입된 `<style>`만 추출(`verify-Claude/linear-runtime-style.css`)해 복원본에 삽입 (`RUNTIME_CSS=... node Claude-verify-visual.mjs linear`).
- 결과: h1 44px, 앱 글자 11.98px로 원본과 동일. 첫 화면 차이 375px 0%, 1280px 0%(1280은 이미지 바이트 동일). 페이지 높이 9384/8731 일치, 폰트 동일. 이전 "불합격(10.2%/6.4%)"은 이 원인이었으므로 판정 → 통과. 학습 허용(autoApply는 계속 꺼 둠).
- 한계: 첫 화면만 비교. 스크롤 후 화면·애니메이션은 미검증. GitHub 1280px의 로드된 폰트 목록은 이번 재실행에서 한 번 원본과 달랐음(원인 미확인, 레이아웃 높이는 일치).

## 브랜드 프로필 추출 (Claude, 2026-12-29)
`Claude-brand-profile.mjs` → `Claude-brand-profiles.json`. 복원본 4곳을 사이트 주소에서 1280px로 렌더해 글꼴·글자색·배경색·둥글기·간격·h1/h2/p/a 크기를 뽑았다. autoApply는 전부 false.
| 사이트 | 주 글꼴 | h1 | 둥글기 |
|---|---|---|---|
| mozilla | Mozilla Text/Headline | 80px | 없음 |
| github | Mona Sans | 56px | 4·6·8px, pill |
| stripe | sohne-var | 48px | 4·5·6·8px |
| linear | Inter Variable + Berkeley Mono | 44px | 5.5·8·18px, pill |
네 곳의 토큰이 서로 많이 다르다. 이 값을 브랜드 보호 규칙(locked)의 기준값으로 쓴다.
한계: 첫 화면 위주 요소의 최빈값이고, JS가 그리는 부분은 제외. 학습·적용 규칙은 아직 연결하지 않았다.

## 정책 연결
`../brand-policy.mts`가 위 프로필을 `policy.mts`의 brand 규칙으로 변환한다(글꼴·색·둥글기·h1/h2 크기는 locked). 테스트: `brand-policy.test.ts` 30개.

## guardAll 연결 (brand-extract + brandProfile)
- `brand-extract.mts`: 개선 코드(HTML `<style>`·인라인 style·JSX style 객체)에서 글꼴·글자색·배경색·둥글기·간격·h1/h2/p/a 크기·굵기를 뽑는다. 색은 rgb로, rem은 px로 정규화한다.
- `guard.ts`의 `FullInput.brandProfile`을 주면 `toBrandRules` 규칙이 `policy.brand`에 합쳐진다. 스냅샷에 이미 있는 값(실제 렌더링)이 코드 추출값보다 우선한다.
- 수정한 오류: 브랜드 규칙 키 `radius`가 `extractStyle`의 범주 축 `radius`(sharp/soft/round/pill)와 이름이 겹쳐 모든 브랜드가 `locked:radius`로 차단됐다. 키를 `radius.px`로 바꿨고, 각진 모서리는 `none` 대신 `0px`로 표기해 '값 없음'과 구분한다.
- 한계: 정적 추출이라 JS가 실행 중 만드는 스타일은 못 본다. 못 뽑은 키는 `missing:*` 검토로 가서 자동 적용되지 않는다.

## 실제 복원본 HTML로 guardAll 확인 (Claude, 2026-12-29)
`../Claude-real-check.mts`: 복원본 4곳 HTML(1~7MB)을 변경 전 코드로 쓰고 (같음 / AI 기본값 덧씌움 / 간격만 변경) 판정.
- 발견 1: 실제 페이지는 `var(--font…)`을 써서 추출기가 값을 못 풀었다 → `resolveVars` 추가(같은 코드의 `--x` 정의로 치환, 못 풀면 그대로).
- 발견 2: 정적 추출은 캐스케이드·미디어쿼리를 재현하지 못해 변경 없는 코드도 프로필과 달라 4곳 모두 block이었다(예: github h1 32px vs 프로필 56px). → 변경 전 코드의 추출값을 기준선으로 추가 허용하고 `brand:baseline-unverified:*` 검토로 보낸다(자동 적용 안 됨).
- 결과: 4곳 모두 같음=review, 간격만=review, AI 기본값(Inter·보라 그라데이션·72px)=block. 추출 시간 최대 0.23초(6.9MB).
- 한계: AI가 만든 실제 개선 코드가 아니라 덧씌운 스타일 시뮬레이션이다. 프로필 값 자체의 정적 검증은 여전히 안 된다(렌더링 스냅샷 필요).

## 렌더링 스냅샷으로 baseline-unverified 해소 (Claude-snapshots.mjs)
- 복원본 4곳 × (변경 없음 / AI 기본값 / 간격만)을 Playwright로 렌더링해 font.primary, color.text/bg(글자·배경 최빈값), radius.px, gap, h1/h2/p/a 크기·굵기를 `Claude-snapshots.json`에 저장, `Claude-real-check.mts`가 snapshot으로 사용(`USE_RENDER=0`이면 정적 추출만).
- 결과: `brand:baseline-unverified:*` 4곳 모두 0건. 변경 없음·간격 CSS 추가 모두 4곳 review. 임의의 기능 통과값, 고정 로직 식별자, 임시 템플릿을 제거해 미검증으로 판정했다. 간격 CSS 추가 전후 4곳 모두 측정값 전체가 같아 실제 간격 변화는 미확인. AI 기본값은 4곳 모두 block(font.primary, h1.size).
- 주의: 프로필과 스냅샷을 같은 측정 방식으로 뽑아 값 일치는 부분적으로 순환 검증. 이전 시뮬레이션의 AI 기본값 덧씌움은 CSS 우선순위에 져서 Mozilla에선 실제로 적용되지 않았기에 `!important`로 바꿈.

## 실제 간격 변경 + 모바일 클릭·PC 키보드 브라우저 검증 (Claude-behavior.mjs, 2026-12-29)
- 정정: 이전 `spacingOnly`(`.sec{gap;padding}`)는 복원본에 `.sec`가 없어 아무것도 바꾸지 못했다. 실제 요소(`p`, `section/header/footer`, 인접 섹션)에 적용되는 `spacingReal`로 교체(문서 높이·여백 합이 4곳 모두 달라짐: mozilla 7467→7905, github 8410→9155, stripe 14881→15936, linear 8731→7869).
- 모바일(375px 터치) 주 CTA 탭 + PC(1280px) Tab 25회 키보드 탐색을 같은 변경 전/후 코드에 실행해 `__tests`로 기록, `Claude-real-check.mts`가 판정에 반영. 상세: `Claude-behavior.json`.
- 결과(변경 전=후, 간격 변경이 회귀를 만들지는 않음): linear 둘 다 pass / mozilla 클릭 fail(CTA 링크 높이 22px < 24px)·키보드 pass / github 클릭 pass·키보드 fail(포커스 표시 없는 INPUT 1개) / stripe 클릭 pass·키보드 fail(포커스 표시 없는 버튼 6개, 내비 정지 2개).
- 판정: 4곳 모두 여전히 review(block/pass 아님). 실패는 원본부터 있던 것이라 `regression`이 아니라 `unverified`로 남음. 남은 review: `logic:missing`(논리 다이제스트 미연결), `comparison:insufficient`(참조 템플릿 없음). AI 기본값 변형은 동작 검증을 하지 않아 unverified.
- 한계: 접근 가능한 포커스 표시는 outline/box-shadow만 확인(border·배경 변화는 못 봄 → 오탐 가능). 외부 이동은 막고 탭 성공만 확인. CTA는 문구 휴리스틱으로 선택.

## 디자인 비교 5축 측정 + 획일화 템플릿 연결
- `measure/Claude-snapshots.mjs`가 렌더링 화면에서 font·layout·radius·density·surface를 측정해 스냅샷 `style`에 넣는다(코드 정규식 추출보다 우선). 개선안 `aiConverge`(Inter·가운데 히어로·둥근 모서리·96px 여백·그라디언트)를 추가했고 `Claude-behavior.mjs`도 같은 변형을 측정한다.
- `Claude-real-check.mts`에 템플릿 2종(aiHeroCenter, aiCardGrid)을 연결했다. 결과: Mozilla·GitHub의 aiConverge는 유사도 0→0.8, `convergence:aiHeroCenter` 검토 + 브랜드 잠금 차단. Stripe·Linear는 원본의 glass/grid3가 남아 유사도가 0.4~0.6이라 convergence는 안 걸리고 잠금(글꼴·둥글기) 차단으로만 막힌다.
- 한계: 템플릿 2종은 사람이 정한 가정값이고, 임계값(0.8)도 잠정이다. 실제 AI가 만든 개선안으로는 아직 안 돌렸다.

## 2026-12-29 점검·개선 (Claude)
- 추가 `detectA11yRegressions`(guard.ts): 브랜드 규칙 설정과 무관하게 변경 전 대비 악화만 탐지 — 포커스 outline 제거(대체 없음)·확대 잠금 viewport = critical(block), 상호작용 요소 감소·div/span 클릭 핸들러·alt 없는 이미지 증가 = major(review). 원래 있던 문제는 회귀로 세지 않는다.
- 추가 `judgeEffect` + `FullInput.effects`: copyFit처럼 "고쳤다"는 변경이 렌더링에서 실제로 성립하는지 판정. 대상 없음(nomatch)·변화 없음(noop)·악화(worse)는 review, 새 가로 스크롤(regress)은 block. 실측 연결 결과: mozilla·stripe copyFit은 `effect:noop`으로 review(이전엔 pass 가능했음), github·linear는 속성이 실제로 바뀌어 통과 판정 유지(linear pass).
- CLI: 알 수 없는 옵션(`--forbiden` 오타로 금지 조건이 조용히 빠지는 문제)·값 없는 옵션·깨진 JSON·없는 파일을 종료코드 1과 명확한 메시지로 처리.
- 검증: `npm test` 120개 중 118 통과·2 skip(Playwright 없음). Playwright 지정(`AI_TELL_PLAYWRIGHT_PKG`, `AI_TELL_REQUIRE_RENDER=1`) 시 125/125. `npm pack` 후 빈 폴더에 설치해 CLI·ESM export 동작 확인. 자동 적용 차단 원칙은 그대로(autoApply는 pass일 때만).
- 한계: 접근성 탐지는 정적 정규식이라 CSS 변수·외부 CSS로 만든 outline 제거는 못 본다. effects 임계값(높이 +10%, 줄 +1)은 잠정이다. 버전은 1.0.0 그대로(게시하지 않아 올리지 않음).
