// Claude: 접근성 회귀 탐지(detectA11yRegressions) · 변경 효과 판정(judgeEffect) · guardAll 연결 · CLI 입력 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectA11yRegressions, judgeEffect, guardAll, guardChange } from './guard.ts';

const codes = (b: string, a: string) => detectA11yRegressions(b, a).map((v) => v.code);
const BTN = '<button class="b">주문</button><a href="/x">x</a><img src="a.png" alt="a">';

test('a11y: 동일 코드는 위반 없음', () => assert.deepEqual(codes(BTN, BTN), []));
test('a11y: outline 제거 + 대체 없음 → critical', () => {
  const r = detectA11yRegressions(BTN, BTN + '<style>button{outline:none}</style>');
  assert.equal(r[0].code, 'A11Y_FOCUS_REMOVED'); assert.equal(r[0].severity, 'critical');
});
test('a11y: outline 제거라도 :focus-visible 대체가 있으면 통과', () =>
  assert.deepEqual(codes(BTN, BTN + '<style>button{outline:none}button:focus-visible{box-shadow:0 0 0 2px #000}</style>'), []));
test('a11y: 원래 있던 outline:none 은 새 회귀가 아님', () =>
  assert.deepEqual(codes(BTN + '<style>a{outline:none}</style>', BTN + '<style>a{outline:none}</style>'), []));
test('a11y: Tailwind focus:outline-none 만 추가 → 차단, focus:ring 동반이면 통과', () => {
  assert.deepEqual(codes(BTN, BTN.replace('class="b"', 'class="b focus:outline-none"')), ['A11Y_FOCUS_REMOVED']);
  assert.deepEqual(codes(BTN, BTN.replace('class="b"', 'class="b focus:outline-none focus:ring-2"')), []);
});
test('a11y: 확대 잠금 viewport 새로 추가 → critical, 원래 있던 건 제외', () => {
  assert.deepEqual(codes('<meta name="viewport" content="width=device-width">', '<meta name="viewport" content="width=device-width, user-scalable=no">'), ['A11Y_ZOOM_LOCKED']);
  const same = '<meta name="viewport" content="maximum-scale=1">';
  assert.deepEqual(codes(same, same), []);
});
test('a11y: 버튼을 div+onClick 으로 바꾸면 컨트롤 감소·가짜 버튼 검토', () => {
  assert.deepEqual(codes('<button onClick={go}>가기</button>', '<div onClick={go}>가기</div>').sort(), ['A11Y_CONTROL_LOST', 'A11Y_FAKE_BUTTON']);
});
test('a11y: alt 없는 이미지가 늘면 검토, 스프레드 props 는 오탐 아님', () => {
  assert.deepEqual(codes('<img alt="a">', '<img alt="a"><img src="b">'), ['A11Y_ALT_LOST']);
  assert.deepEqual(codes('<img alt="a">', '<img alt="a"><img {...props}>'), []);
});
test('a11y: hidden input 은 상호작용 요소로 세지 않는다', () =>
  assert.deepEqual(codes('<input type="hidden"><button>a</button>', '<button>a</button>'), []));
test('guardChange: 접근성 critical 은 block, major 는 warn', () => {
  const brand = { name: 'x', signature: [], allowed: [], forbidden: [] };
  assert.equal(guardChange({ before: BTN, after: BTN + '<style>*{outline:0}</style>', brand }).verdict, 'block');
  assert.equal(guardChange({ before: '<img alt="a">', after: '<img>', brand }).verdict, 'warn');
});

const m = (o: object = {}) => ({ matches: 1, lines: 3, height: 120, props: { textWrap: 'wrap' }, ...o });
test('effect: 대상 없음 → nomatch', () => assert.equal(judgeEffect(m(), m({ matches: 0 })).status, 'nomatch'));
test('effect: 속성·줄·높이 동일 → noop (원본이 이미 balance 였던 Mozilla 사례)', () =>
  assert.equal(judgeEffect(m({ props: { textWrap: 'balance' } }), m({ props: { textWrap: 'balance' } })).status, 'noop'));
test('effect: textWrap 이 바뀌면 effective', () => {
  const r = judgeEffect(m(), m({ props: { textWrap: 'balance' }, lines: 2, height: 90 }));
  assert.equal(r.status, 'effective'); assert.match(r.reasons[0], /wrap -> balance/);
});
test('effect: 줄 수 증가 → worse, 새 가로 스크롤 → regress, 원래 있던 스크롤은 regress 아님', () => {
  assert.equal(judgeEffect(m(), m({ props: { textWrap: 'balance' }, lines: 4 })).status, 'worse');
  assert.equal(judgeEffect(m(), m({ hscroll: true })).status, 'regress');
  assert.notEqual(judgeEffect(m({ hscroll: true }), m({ hscroll: true })).status, 'regress');
});
test('effect: 높이 10% 초과 증가 → worse', () =>
  assert.equal(judgeEffect(m(), m({ props: { textWrap: 'pretty' }, height: 140 })).status, 'worse'));

test('guardAll: noop 효과는 review(자동 적용 안 함), regress 는 block, effective 만이면 정책 미실행 review 만 남음', () => {
  const brand = { name: 'x', signature: [], allowed: [], forbidden: [] };
  const base = { before: BTN, after: BTN, brand };
  const noop = guardAll({ ...base, effects: { 'pc.h1': { before: m(), after: m() } } });
  assert.ok(noop.reviews.includes('effect:noop:pc.h1')); assert.equal(noop.autoApply, false);
  const bad = guardAll({ ...base, effects: { 'mobile.h1': { before: m(), after: m({ hscroll: true }) } } });
  assert.equal(bad.decision, 'block'); assert.ok(bad.blocks.includes('effect:regress:mobile.h1'));
  const ok = guardAll({ ...base, effects: { a: { before: m(), after: m({ props: { textWrap: 'balance' } }) } } });
  assert.ok(!ok.reviews.some((r) => r.startsWith('effect:'))); assert.equal(ok.autoApply, false);
});

const cli = (...a: string[]) => spawnSync(process.execPath, [fileURLToPath(new URL('../bin/ai-tell.mjs', import.meta.url)), ...a], { encoding: 'utf8' });
test('CLI: 알 수 없는 옵션·값 없는 옵션·깨진 JSON·없는 파일은 종료코드 1과 명확한 메시지', () => {
  const d = mkdtempSync(join(tmpdir(), 'aitell-'));
  const f = join(d, 'a.html'); writeFileSync(f, '<button>a</button>');
  const bad = join(d, 'bad.json'); writeFileSync(bad, '{oops');
  let r = cli('guard', f, f, '--forbiden=red'); assert.equal(r.status, 1); assert.match(r.stderr, /알 수 없는 옵션/);
  r = cli('guard', f, f, '--signature'); assert.equal(r.status, 1); assert.match(r.stderr, /값이 필요/);
  r = cli('guard', f, f, '--brand', bad); assert.equal(r.status, 1); assert.match(r.stderr, /JSON 형식/);
  r = cli('guard', f, join(d, 'none.html')); assert.equal(r.status, 1); assert.match(r.stderr, /읽을 수 없습니다/);
  r = cli('lint', f); assert.equal(r.status, 0);
});
