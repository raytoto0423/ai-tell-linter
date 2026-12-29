# 규칙 개선 1차 (2026-12-30)
추가: `inlinedef` 규칙(소형 단일 페이지 ≤30KB에서 인라인 CSS 기본값 10종 중 4개 이상 겹침, w=32). 규칙 15→16개. 후보 특징은 dev(websim 400 vs 사람 102)에서만 골랐다.
주의: 사람 대조군은 튜토리얼·데모 저장소(vanilla-miniapp 등)라 도메인 차이가 섞여 있다. lang/viewport/주석 유무처럼 수집 방식 때문에 생긴 차이는 특징에서 제외했다.

| 세트 | 재현율 | 오탐 | F1(점수>30) |
|---|---|---|---|
| 기존(규칙 15개) websim dev | 0.003 | - | - |
| 신규 dev (websim 400 / 사람 102) | 0.693 [0.646,0.736] | 3/102 | 0.815 |
| 신규 test (websim 400 / 사람 89, 1회 채점) | 0.685 [0.638,0.729] | 4/89 | 0.808 |
| 기존 소형 dev 27개 | 1.00 | 0/13 | 1.00 |

- 첫 시도(크기 제한 없음)는 공개 사이트 오탐률 0.64라 폐기, 30KB 상한 추가. 이 수정은 dev 27개의 결과를 보고 한 것이다.
- test F1 0.808 < 잠정 합격선 0.85. 미달이며 test는 이미 한 번 열람했으므로 이 test로 추가 튜닝하면 오염이다. 다음 개선은 새 test 추출(시드 변경) 후에 한다.
- 한계: 신규 규칙은 websim의 흔한 CSS 값에 맞춘 것이라 다른 AI 도구 산출물로 일반화되는지는 미검증.
- 테스트: npm test 143개 중 133 통과·0 실패(나머지 skip), sync:check ok.

## 2차 (2026-12-30): 새 test 추출 준비 — 미완료
- 원본 `websim.jsonl.zst`(221MB)가 이 PC에 없어 새 test(시드 `websim-v3-test`)를 아직 뽑지 못했다. 내려받기는 사용자가 실행해야 한다.
- `websim-save-Claude.mjs --exclude`가 쉼표로 여러 폴더를 받도록 고쳤다(dev와 이미 열람한 v2 test를 모두 제외). 가짜 데이터로 동작 확인.
- 규칙은 바꾸지 않았다. 새 test 없이 dev만 보고 더 튜닝하면 검증이 안 되고, 사람 대조군 dev가 102개뿐이라 과적합 위험이 크다. 위 test 수치(F1 0.808)는 그대로 유효한 마지막 값이다.
- 추출 명령(저장소 루트에서, 파일 경로는 내려받은 위치로 바꿈):
  `node benchmark/websim-save-Claude.mjs <websim.jsonl.zst> --seed websim-v3-test --exclude "benchmark/samples-websim-test,C:/Users/jeje7/OneDrive/%EB%AC%B8%EC%84%9C/ai-tell-linter/benchmark/samples-websim" --out benchmark/samples-websim-test3`

## 3차 (2026-12-30): `smallbundle` 규칙 추가 + 새 test(v3) 1회 채점
- 새 test 400개(`samples-websim-test3`, 시드 `websim-v3-test`)를 dev·이전 test와 겹치지 않게 추출했다(원본 데이터는 저장소 제외).
- 추가: `smallbundle` 규칙(30KB 이하, box-sizing 없음, 어두운 배경·hover·cursor:pointer·transition·flex·gap·rgba·px 패딩·canvas·opacity 10종 중 5개 이상, w=32). 규칙 16→17개. 임계값은 dev에서만 골랐다(k=4~7 비교, 5 선택).
- 사람 대조군 test는 이전 채점 때 이미 열람한 89개를 재사용했다(새로 뽑지 않음). 따라서 이 대조군 오탐률은 완전히 새 값이 아니다.

| 세트 | 재현율 | 오탐 | F1(점수>30) |
|---|---|---|---|
| dev (websim 400 / 사람 102) | 0.830 [0.790,0.864] | 3/102 | 0.903 |
| 새 test v3 (websim 400 / 사람 89, 1회 채점) | 0.785 [0.742,0.822] | 4/89 | 0.875 |

- test F1 0.875 ≥ 잠정 합격선 0.85, 단 dev→test 하락(0.903→0.875)은 일부 과적합을 뜻한다.
- 한계: ① box-sizing 조건은 사람 튜토리얼 페이지에 맞춘 약한 신호다. ② 사람 대조군은 튜토리얼·데모 저장소 위주(오탐 신뢰구간 상한 약 11%). ③ websim 외 다른 AI 도구 산출물에 대한 일반화는 미검증. ④ test v3는 이제 열람했으므로 추가 튜닝에 쓰면 오염이다.
- 테스트: npm test 143개 중 133 통과·0 실패(10 skip), sync:check ok. 규칙 수 단언(16→17)과 README를 함께 갱신.
