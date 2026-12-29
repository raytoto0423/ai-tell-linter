# 실제 AI 생성물 표본 후보 (출처 확인, 2026-12-30)
로그인 없이 공개된 것만 정리했다. 파일 내려받기는 하지 않았으므로 아직 표본으로 등록된 것은 없다.

| 후보 | 생성 주체 | 규모 | 라이선스 | 단일 HTML | 비고 |
|---|---|---|---|---|---|
| [nyuuzyou/websim](https://huggingface.co/datasets/nyuuzyou/websim) | Websim.ai (LLM, `site.model` 필드에 모델명) | 137,452 | CC0-1.0 | 예(`site.html`, JSONL) | 1순위. 재배포 자유, 모델별 층화 가능 |
| [harisec/vibe-coded-web-apps](https://huggingface.co/datasets/harisec/vibe-coded-web-apps) | OpenRouter 경유 gpt-5, claude-sonnet-4.5, gemini-2.5-pro 등 | 20,656 | 명시 없음 | 아니오(다중 파일) | 라이선스 확인 전 저장소 포함 금지 |
| [WebGen-Bench](https://github.com/mnluzimu/WebGen-Bench) | Bolt.diy, OpenHands, Aider 등 에이전트 | 미확인 | 명시 없음 | `outputs.zip` | 라이선스 확인 전 저장소 포함 금지 |

Manus·v0·Lovable·Bolt 상용 산출물을 모은 공개 데이터셋은 찾지 못했다. 각 도구 쇼케이스(Vercel Community Showcase, Vibe Coding Showcase)는 링크 목록일 뿐 원본 라이선스가 불분명하다.

## 한계
- websim은 Manus/v0 등과 다른 서비스라, 결과는 "LLM 생성 사이트 일반"의 대리 표본이다.
- 사람 제작 대조군은 별도 확보해야 한다(현재 공개 사이트 13곳).
- test 세트는 dev와 겹치지 않게 websim에서 무작위 추출(고정 시드)로 만들고, 규칙 수정 전에 한 번만 채점한다.

## websim test 세트 추출 시도 (2026-12-30)
- Hugging Face의 행 단위 조회 API(datasets-server `/rows`)는 이 데이터셋에서 스키마 캐스팅 오류로 실패한다(`body` 필드 타입 불일치). 그래서 원격에서 무작위 행만 읽을 수 없다.
- 데이터는 `websim.jsonl.zst` 단일 파일(221,247,098바이트)뿐이라, 무작위 추출은 이 파일 전체를 내려받아야 가능하다. 파일 다운로드 금지 규칙 때문에 하지 않았다.
- 결과: test 세트는 아직 없고 채점도 하지 않았다. 규칙은 수정하지 않았다. 사용자 PC에서 파일을 받아 `benchmark/samples/` 옆에 두면, 고정 시드로 추출·채점하는 스크립트를 붙여 바로 채점할 수 있다.
