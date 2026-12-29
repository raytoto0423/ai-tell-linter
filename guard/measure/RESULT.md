# 실제 사이트 측정 결과 (2026-12-27, 18곳)
재현: `node collect.mjs`(사이트 수집) → `node calibrate.mjs`(점수·임계값 평가). 사이트 목록은 sites.json.

| 그룹 | 곳수 | 점수 | 걸린 규칙 수 |
|---|---|---|---|
| 사람이 만든 사이트(HN, Wikipedia, Craigslist, GOV.UK, Guardian, BBC, Stripe, Linear, GitHub, Mozilla, Basecamp, Ars Technica, python.org) | 13 | 0~26 | 0~3 |
| 기본 디자인시스템 사이트(Vercel, tailwindcss.com, shadcn) | 3 | 42~66 | 7~9 |
| AI 도구 사이트(lovable.dev, v0.app) | 2 | 48~66 | 7~9 |

측정 전 오탐 원인과 수정: ©®™·▶·✓를 이모지로 오인 / CSS 변수명 `--x-shadow-lg`를 그림자 클래스로 오인 /
`repeat(3, minmax(..))`를 균일 3열로 오인 / 멀리 떨어진 "시작하기"와 "더 알아보기"를 한 쌍으로 오인 / 직접 쓴 box-shadow 정의 수십 개를 남발로 오인.
한계: 표본 18곳, 정답 라벨은 "사람이 만든 사이트"라는 가정뿐(AI가 만든 사이트의 확정 목록 아님). 로그인 뒤 화면·SPA 지연 로딩 화면은 제외.
