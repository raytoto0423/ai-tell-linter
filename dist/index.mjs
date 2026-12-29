// AI-Tell Linter & Brand Guard v1.0.0 — Public ESM Entrypoint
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
