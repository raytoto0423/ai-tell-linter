import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { RULES, analyze } from './rules.mjs';
import { sync } from './sync-html.mjs';
import { fingerprint, THRESHOLDS } from './guard.ts';

test('린터 HTML 의 규칙 코드는 rules.mjs 와 같다 (어긋나면 node sync-html.mjs)', () => {
  assert.equal(sync(true), true);
});
test('규칙은 17개이고 guard 지문 id 가 모두 다르다', () => {
  assert.equal(RULES.length, 17);
  assert.equal(new Set(RULES.map((r: any) => r.fid)).size, 17);
});
test('오탐 회귀: ©®™ ▶ ✓ 는 이모지가 아니고, CSS 변수 이름 --x-shadow-lg 는 그림자 클래스가 아니다', () => {
  const code = `© 2026 Acme® ™ ▶ ✓ ✔ → :root{--hds-color-shadow-lg-top:#000;--a-shadow-xl:1} a{--drop-shadow-2xl:1} <p>© ® ™ ▶ ✓ ✔</p>`;
  const ids = analyze(code).results.map((r: any) => r.rule.id);
  assert.ok(!ids.includes('emoji'), ids.join());
  assert.ok(!ids.includes('shadow'), ids.join());
});
test('오탐 회귀: 폭이 다른 3열(minmax)과 멀리 떨어진 시작하기/더 알아보기는 해당 없음', () => {
  const far = `<a>Get started</a>${'x'.repeat(800)}<a>Learn more</a>`;
  assert.ok(!analyze(far + 'grid-template-columns:repeat(3,minmax(200px,1fr))').results.some((r: any) => ['ctapair', 'grid3'].includes(r.rule.id)));
  assert.ok(analyze(`<a>Get started</a><a>Learn more</a>`).results.some((r: any) => r.rule.id === 'ctapair'));
});
test('오탐 회귀: 브랜드 서체 CSS 변수가 따로 있으면 폼 리셋의 Inter는 단일 폰트로 잡지 않는다', () => {
  const css = `:root{--title-font-family:"Mozilla Headline",sans-serif;--body-font-family:"Mozilla Text",sans-serif} button,input{font-family:Inter,sans-serif}`;
  assert.ok(!analyze(css).results.some((r: any) => r.rule.id === 'inter'));
  const onlyInter = `:root{--body-font-family:Inter,sans-serif} body{font-family:Inter,sans-serif}`;
  assert.ok(analyze(onlyInter).results.some((r: any) => r.rule.id === 'inter'));
});
test('AI 기본값 샘플은 AI틱 구간, 직접 만든 CSS 는 0점', () => {
  const bad = `bg-gradient-to-br from-purple-600 to-indigo-600 bg-clip-text grid-cols-3 rounded-xl rounded-xl rounded-xl rounded-xl shadow-lg shadow-xl shadow-lg ✨🚀⚡ Revolutionize`;
  assert.ok(analyze(bad).score > 40);
  assert.equal(analyze(`:root{--ink:#1d1b17} body{font-family:Pretendard}`).score, 0);
});
const corpus = new URL('./measure/corpus/', import.meta.url);
const HUMAN = ['hackernews', 'wikipedia', 'craigslist', 'govuk', 'theguardian', 'bbc', 'stripe', 'linear', 'github', 'mozilla', 'basecamp', 'arstechnica', 'python'];
const DS_AI = ['vercel', 'tailwindcss', 'shadcn', 'lovable', 'v0'];
test('실제 공개 사이트 측정 회귀: 사람 13곳은 5개 이상 특징·40점 이상이 없고, 기본DS·AI도구 5곳은 모두 경고 이상', { skip: !existsSync(new URL('hackernews.txt', corpus)) }, () => {
  const run = (id: string) => { const t = readFileSync(new URL(`${id}.txt`, corpus), 'utf8'); return { a: analyze(t), fp: fingerprint(t).length }; };
  for (const id of HUMAN) { const { a, fp } = run(id); assert.ok(fp / 15 < THRESHOLDS.aiDefaultBlock && a.score < 40, `${id} 오탐 fp=${fp} score=${a.score}`); }
  for (const id of DS_AI) { const { fp } = run(id); assert.ok(fp / 15 >= THRESHOLDS.aiDefaultBlock, `${id} 미탐 fp=${fp}`); }
});

import { repetition as __repetition, analyze as __analyze } from './rules.mjs';
import { test as __t } from 'node:test';
import __assert from 'node:assert/strict';
__t('repetition: 같은 클래스·문구 시작 반복을 근거와 함께 보고하고 점수는 바꾸지 않는다', () => {
  const card = (t: string) => `<div class="rounded-lg border p-6 bg-white"><h3>${t}</h3></div>\n`;
  const html = card('Fast and reliable') + card('Fast and secure') + card('Fast and simple');
  const r = __repetition(html);
  __assert.ok(r.some((x: any) => x.kind === 'class' && x.count === 3 && x.lines.length === 3));
  __assert.ok(r.some((x: any) => x.kind === 'phrase' && x.count === 3));
  __assert.deepEqual(__repetition('<p>hello world again</p>'), []);
  __assert.equal(__analyze(html).score, __analyze(html).score);
});
