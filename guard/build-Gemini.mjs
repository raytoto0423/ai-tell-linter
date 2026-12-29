// 제로 의존성 ESM 빌드 스크립트 (Node 내장 stripTypeScriptTypes 사용).
// guard/*.ts, *.mts, *.mjs -> dist/*.mjs + dist/index.mjs + dist/index.d.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const guardDir = dirname(fileURLToPath(import.meta.url));
const rootDir = dirname(guardDir);
const distDir = join(rootDir, 'dist');
mkdirSync(distDir, { recursive: true });

const TS_SOURCES = [
  ['policy.mts', 'policy.mjs'],
  ['brand-policy.mts', 'brand-policy.mjs'],
  ['brand-extract.mts', 'brand-extract.mjs'],
  ['guard.ts', 'guard.mjs'],
];

const JS_SOURCES = [
  ['rules.mjs', 'rules.mjs'],
  ['render.mjs', 'render.mjs'],
];

function rewriteSpecifiers(code) {
  return code.replace(/(from\s+['"]\.\/[^'"]+)\.(?:mts|ts)(['"])/g, '$1.mjs$2');
}

for (const [src, out] of TS_SOURCES) {
  const raw = readFileSync(join(guardDir, src), 'utf8');
  const stripped = stripTypeScriptTypes(raw, { mode: 'strip' });
  const cleaned = rewriteSpecifiers(stripped);
  writeFileSync(join(distDir, out), cleaned, 'utf8');
}

for (const [src, out] of JS_SOURCES) {
  const raw = readFileSync(join(guardDir, src), 'utf8');
  writeFileSync(join(distDir, out), raw, 'utf8');
}

const indexMjs = `// AI-Tell Linter & Brand Guard v1.0.0 — Public ESM Entrypoint
export { RULES, scan, runRule, analyze, verdict, repetition } from './rules.mjs';
export {
  THRESHOLDS,
  fingerprint,
  jaccard,
  extractProtected,
  guardChange,
  canAutoApply,
  hexToRgb,
  rgbToHsl,
  hueDiff,
  extractHexColors,
  colorMatchesBrand,
  extractSkeletonTokens,
  jaccardSimilarity,
  checkBrandRules,
  extractStyle,
  guardAll,
  detectA11yRegressions,
  judgeEffect,
} from './guard.mjs';
export { evaluate } from './policy.mjs';
export { toBrandRules, toPolicy } from './brand-policy.mjs';
export { collectDecls, resolveVars, toPx, toRgb, extractBrandStyle } from './brand-extract.mjs';
export { hasPlaywright, renderSnapshot, renderAudit, extractRenderedBrandProfile, TEST_IDS, AUDIT_TEST_IDS } from './render.mjs';
`;

const indexDts = `export type Features = Readonly<Record<string, string>>;
export type Rule = { allowed: readonly string[]; weight: number; locked?: boolean };
export type Policy = {
  brand: Record<string, Rule>;
  axes: readonly string[];
  templates: Record<string, Features>;
  checks: readonly string[];
};
export type Snapshot = {
  style: Features;
  logicDigest: string;
  tests: Record<string, 'pass' | 'fail' | 'skipped'>;
};

export interface RuleHit {
  index?: number;
  line: number;
  match: string;
  text: string;
}
export interface LintRule {
  id: string;
  fid: string;
  name: string;
  w: number;
  min: number;
  why: string;
  fix: string;
  test: (code: string) => RuleHit[];
}
export interface AnalyzeResult {
  results: { rule: LintRule; hits: RuleHit[] }[];
  score: number;
}

export declare const RULES: LintRule[];
export declare function scan(code: string, re: RegExp): RuleHit[];
export declare function runRule(rule: LintRule, code: string, allowed?: string[]): RuleHit[];
export type Repetition = { kind: 'class' | 'structure' | 'phrase'; count: number; sample: string; lines: number[] };
export declare function repetition(code: string): Repetition[];
export declare function analyze(code: string, allowed?: string[], disabled?: Set<string>): AnalyzeResult;
export declare function verdict(score: number): string;

export interface BrandProfile {
  name: string;
  signature: string[];
  allowed: string[];
  forbidden: string[];
  minSignatureCoverage?: number;
}
export type Severity = 'critical' | 'major' | 'minor';
export interface Violation {
  code: string;
  severity: Severity;
  message: string;
  evidence?: string;
}
export type Verdict = 'pass' | 'warn' | 'block';
export interface GuardReport {
  verdict: Verdict;
  violations: Violation[];
  metrics: {
    signatureCoverage: number;
    aiDefaultRatio: number;
    maxVariantSimilarity: number;
    maxRegistrySimilarity: number;
    protectedLost: number;
  };
}
export interface ProtectedItem { kind: string; value: string }
export interface GuardInput {
  before: string;
  after: string;
  brand: BrandProfile;
  siblingVariants?: string[];
  registry?: { id: string; fingerprint: string[] }[];
}
export type MeasuredToken = { v: string; n: number };
export type Profile = {
  scope: string;
  autoApply: boolean;
  tokens: {
    fonts: MeasuredToken[];
    text: MeasuredToken[];
    bg: MeasuredToken[];
    radii: MeasuredToken[];
    gaps: MeasuredToken[];
    scale: Record<string, { size: string; weight: string; lh: string; ls: string }>;
  };
};
export interface FullInput extends GuardInput {
  brandRules?: Record<string, unknown>;
  referenceTemplates?: { id: string; skeletonTokens: string[] }[];
  policy?: Policy;
  beforeSnapshot?: Snapshot;
  afterSnapshot?: Snapshot;
  brandProfile?: Profile;
  effects?: Record<string, { before: EffectMeasure; after: EffectMeasure }>;
}
export interface EffectMeasure {
  matches: number;
  lines?: number;
  height?: number;
  hscroll?: boolean;
  props?: Record<string, string>;
}
export type EffectStatus = 'nomatch' | 'noop' | 'effective' | 'worse' | 'regress';
export interface PolicyResult {
  decision: 'pass' | 'review' | 'block';
  autoApply: boolean;
  blocks: string[];
  reviews: string[];
  similarities: { id: string; prior: number; current: number; lost: string[] }[];
  brandCoverage: number | null;
}
export interface FullReport {
  decision: 'pass' | 'review' | 'block';
  autoApply: boolean;
  blocks: string[];
  reviews: string[];
  guard: GuardReport;
  rules: { verdict: string; violations: string[] } | null;
  policy: PolicyResult | null;
  effects: Record<string, { status: EffectStatus; reasons: string[] }> | null;
}

export interface CssDecl {
  sel: string;
  prop: string;
  val: string;
}

export declare const THRESHOLDS: {
  aiDefaultBlock: number;
  aiDefaultWarn: number;
  variantSimilarity: number;
  registrySimilarity: number;
  minFingerprintSize: number;
};
export declare function fingerprint(code: string, allowed?: string[]): string[];
export declare function jaccard(a: string[], b: string[]): number;
export declare function extractProtected(code: string): ProtectedItem[];
export declare function guardChange(input: GuardInput): GuardReport;
export declare function canAutoApply(r: GuardReport): boolean;
export declare function hexToRgb(hex: string): { r: number; g: number; b: number };
export declare function rgbToHsl(rgb: { r: number; g: number; b: number }): { h: number; s: number; l: number };
export declare function hueDiff(h1: number, h2: number): number;
export declare function extractHexColors(code: string): string[];
export declare function colorMatchesBrand(targetHex: string, candidateHexes: string[], allowA11yLightnessShift?: boolean): boolean;
export declare function extractSkeletonTokens(code: string): string[];
export declare function jaccardSimilarity(tokensA: string[], tokensB: string[]): number;
export declare function checkBrandRules(
  brandProfile: Record<string, unknown>,
  code: string,
  templates: { id: string; skeletonTokens: string[] }[]
): { verdict: string; violations: string[] };
export declare function extractStyle(code: string): Record<string, string>;
export declare function guardAll(input: FullInput): FullReport;
export declare function detectA11yRegressions(before: string, after: string): Violation[];
export declare function judgeEffect(before: EffectMeasure, after: EffectMeasure): { status: EffectStatus; reasons: string[] };
export declare function evaluate(p: Policy, before: Snapshot, after: Snapshot): PolicyResult;
export declare function toBrandRules(p: Profile): Record<string, Rule>;
export declare function toPolicy(p: Profile, rest: Omit<Policy, 'brand'>): Policy;
export declare function collectDecls(code: string): CssDecl[];
export declare function resolveVars(decls: CssDecl[]): CssDecl[];
export declare function extractBrandStyle(code: string, profile?: Profile): Features;
export declare function toPx(v: string): number | null;
export declare function toRgb(v: string): string | null;

export declare const TEST_IDS: string[];
export declare const AUDIT_TEST_IDS: string[];
export declare function hasPlaywright(): Promise<boolean>;
export declare function renderSnapshot(file: string): Promise<Snapshot & { logicText: string }>;
export declare function renderAudit(
  target: string,
  opts?: { timeout?: number; maxTabs?: number; extraWidths?: number[]; extraViewports?: { width: number; height: number }[]; waitMs?: number }
): Promise<Snapshot & { logicText: string; brandTokens: Profile['tokens']; details: Record<string, unknown> }>;
export declare function extractRenderedBrandProfile(
  target: string,
  opts?: { scope?: string; timeout?: number; waitMs?: number }
): Promise<Profile & { source: string }>;
`;

writeFileSync(join(distDir, 'index.mjs'), indexMjs, 'utf8');
writeFileSync(join(distDir, 'index.d.ts'), indexDts, 'utf8');
const typeNames = [...indexDts.matchAll(/^export (?:type|interface) (\w+)/gm)].map(m => m[1]);
const modules = [...TS_SOURCES, ...JS_SOURCES];
for (const [, file] of modules) {
  const names = Object.keys(await import('./../dist/' + file));
  const declarations = "export { " + names.join(', ') + " } from './index.js';\n"
    + "export type { " + typeNames.join(', ') + " } from './index.js';\n";
  writeFileSync(join(distDir, file.replace('.mjs', '.d.mts')), declarations);
}
console.log('Built ' + (modules.length * 2 + 2) + ' files into dist/');
