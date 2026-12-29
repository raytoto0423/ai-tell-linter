# websim 400개 진단 (2026-12-30, 규칙 수정 없음)
- 저장 400개(중앙값 7.4KB). 규칙별 검출: copy 30, emoji 39, grid3 13, glass 8, shadow 6, gradtext 6, inter 4, gradient 3, palette 2, motion 1. 점수>30은 1개, 점수>0은 87개(21.8%).
- 특징 빈도(정규식 근사): 인라인 CSS 위주(Tailwind 클래스 66개, 그중 CDN 언급 9), Arial/Segoe 계열 194, 다크 배경 173, 네온·글로우 78, 부드러운 box-shadow 169, #4CAF50 버튼 75, linear-gradient 106, 이모지 61.
- 해석: 현재 규칙은 Tailwind 랜딩페이지용이라 websim의 인라인 CSS 소형 페이지를 못 본다. 규칙 가중치를 올리면 재현율은 오르지만, 같은 영역의 사람 제작 표본이 없어 오탐을 잴 수 없다.
- 결정: 이 400개로 규칙을 맞추면 test 오염이고 음성 대조군이 없어 개선 여부를 검증할 수 없으므로 규칙은 수정하지 않았다. 먼저 (1) 같은 영역의 사람 제작 소형 페이지 대조군, (2) websim 400개를 dev/test로 분할이 필요하다.
