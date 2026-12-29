# websim 400개 진단 (2026-12-30, 규칙 수정 없음)
- 저장 400개(중앙값 7.4KB). 규칙별 검출: copy 30, emoji 39, grid3 13, glass 8, shadow 6, gradtext 6, inter 4, gradient 3, palette 2, motion 1. 점수>30은 1개, 점수>0은 87개(21.8%).
- 특징 빈도(정규식 근사): 인라인 CSS 위주(Tailwind 클래스 66개, 그중 CDN 언급 9), Arial/Segoe 계열 194, 다크 배경 173, 네온·글로우 78, 부드러운 box-shadow 169, #4CAF50 버튼 75, linear-gradient 106, 이모지 61.
- 해석: 현재 규칙은 Tailwind 랜딩페이지용이라 websim의 인라인 CSS 소형 페이지를 못 본다. 규칙 가중치를 올리면 재현율은 오르지만, 같은 영역의 사람 제작 표본이 없어 오탐을 잴 수 없다.
- 결정: 이 400개로 규칙을 맞추면 test 오염이고 음성 대조군이 없어 개선 여부를 검증할 수 없으므로 규칙은 수정하지 않았다. 먼저 (1) 같은 영역의 사람 제작 소형 페이지 대조군, (2) websim 400개를 dev/test로 분할이 필요하다.

## 후속 (2026-12-30) — 대조군 조사 결과와 분할 방침
- **대조군:** 라이선스와 사람 제작 여부가 확인된 소형 인라인 CSS 페이지 코퍼스를 찾지 못했다. 후보 `irotem98/CodePen-25k`는 카드가 비어 있어 라이선스·출처·스키마 불명이라 쓰지 않는다. `HuggingFaceM4/WebSight`는 합성 데이터라 대조군이 아니다. 따라서 규칙은 이번에도 수정하지 않았다.
- **분할:** 기존 400개는 이미 채점·진단에서 열람했으므로 전부 **dev**로 취급한다. test는 같은 데이터에서 dev를 제외하고 시드 `websim-v2-test`로 새로 뽑는다(`websim-save-Claude.mjs --seed websim-v2-test --exclude <dev 폴더> --out benchmark/samples-websim-test`). test는 규칙 수정이 끝날 때까지 열람하지 않는다.
- **정정:** 이전 저장 경로 `benchmark/samples-websim`이 URL 인코딩된 `%EB%AC%B8%EC%84%9C` 폴더에 만들어진 것은 스크립트의 경로 변환 버그였다. `fileURLToPath`로 고쳤다. 이미 만들어진 인코딩 폴더는 지우거나 옮기지 않았다.
- **개선 착수 조건:** 사람 제작 소형 페이지 ≥100개(출처·라이선스 기록)가 있어야 dev에서 재현율과 오탐을 함께 비교할 수 있다.
