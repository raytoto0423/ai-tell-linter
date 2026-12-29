// AI-Tell guard v0.1 — 브랜드 의도 보존 · 획일화 방지 · 기능 보호 검증
// 핵심 위험: "우수 디자인의 평균을 학습하면 또 다른 획일화가 발생한다."
// 원칙: 브랜드별 의도 우선, 검증에 실패한 수정은 적용 차단(verdict = 'block').
// 린터(ai-tell-linter.html)의 15개 규칙 중 정적 탐지가 가능한 것을 rules.mjs 로 옮겨 재사용한다(린터 HTML 과 공유).

                               
               
                                                                
                      
                                                                         
                    
                                          
                      
                                          
                                
 

                                                      
                            
               
                     
                  
                    
 
                                                
                              
                   
                          
            
                              
                           
                                 
                                  
                          
    
 

// ---------- 1. 특징 지문 (획일화 탐지) -------------------------------------------------
// 규칙 15개의 원본은 rules.mjs (린터 HTML 과 공유). 여기서는 규칙 id(fid)를 지문으로 쓴다.
import { RULES, runRule } from './rules.mjs';
const FEATURES = RULES.map((r                 ) => r.fid);

export function fingerprint(code        , allowed           = [])           {
  return RULES.filter((r     ) => runRule(r, code, allowed).length > 0).map((r     ) => r.fid);
}

export function jaccard(a          , b          )         {
  const A = new Set(a), B = new Set(b);
  if (A.size === 0 && B.size === 0) return 0; // 둘 다 특징 없음 = 비교 불가(획일화 증거 아님)
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

// ---------- 2. 기능 보호 (이벤트·식별자·링크·폼) ---------------------------------------
                                                              
export function extractProtected(code        )                  {
  const items                  = [];
  const add = (kind        , re        , g = 1) => { for (const m of code.matchAll(re)) items.push({ kind, value: m[g].trim() }); };
  add('handler', /\bon[A-Z]\w*\s*=\s*\{([^}]+)\}/g);          // onClick={handleSubmit}
  add('handler', /\bon[a-z]+\s*=\s*"([^"]+)"/g);               // onclick="go()"
  add('id', /\bid\s*=\s*["']([^"']+)["']/g);
  add('testid', /\bdata-testid\s*=\s*["']([^"']+)["']/g);
  add('href', /\bhref\s*=\s*["']([^"']+)["']/g);
  add('form', /\b(?:action|name)\s*=\s*["']([^"']+)["']/g);
  add('input-type', /\btype\s*=\s*["'](submit|password|email|checkbox|radio)["']/g);
  add('api', /(?:fetch|axios\.\w+)\(\s*["'`]([^"'`]+)["'`]/g);
  add('aria', /\b(aria-[a-z]+\s*=\s*["'][^"']+["'])/g);
  return items;
}
const key = (i               ) => `${i.kind}:${i.value.replace(/\s+/g, ' ')}`;

// ---------- 3. 메인 검증 ----------------------------------------------------------------
                             
                                          
                                              
                      
                                  
                             
                                          
                                                     
 
export const THRESHOLDS = {
  aiDefaultBlock: 0.33,      // 15개 중 5개 이상 → 경고(major). 실측: 사람 사이트 최대 3개, 기본DS·AI도구 사이트 최소 7개 (measure/)
  aiDefaultWarn: 0.2,        // 3개 이상 → 경고(minor). 0.13(2개)이었을 때 사람 사이트 3/13 오탐 → 0.2로 올려 1/13
  variantSimilarity: 0.8,    // 개선안끼리 80% 이상 같으면 3종 비교의 의미 없음
  registrySimilarity: 0.85,  // 타 프로젝트 출력과 85% 이상 같으면 획일화
  minFingerprintSize: 3,     // 지문 특징이 이보다 적으면 유사도 비교 생략(오탐 방지)
};

export function guardChange(input            )              {
  const { before, after, brand } = input;
  const v              = [];
  const lower = after.toLowerCase();

  // (a) 브랜드 서명 유지
  const sig = brand.signature.filter(Boolean);
  // hex 서명은 접근성 때문에 명도만 조정한 같은 색조도 유지로 인정한다(색상 오탐 방지). 그 외는 문자열 일치.
  const afterHexes = extractHexColors(after);
  const hasSig = (s        ) => /^#[0-9a-f]{6}$/i.test(s) ? colorMatchesBrand(s, afterHexes, true) : lower.includes(s.toLowerCase());
  const kept = sig.filter(hasSig);
  const signatureCoverage = sig.length ? kept.length / sig.length : 1;
  const minCov = brand.minSignatureCoverage ?? 1;
  if (signatureCoverage < minCov) {
    const lost = sig.filter((s) => !kept.includes(s));
    v.push({ code: 'BRAND_SIGNATURE_LOST', severity: 'critical', message: `브랜드 서명 ${lost.length}개가 사라졌습니다.`, evidence: lost.join(', ') });
  }

  // (b) 브랜드 금지 값
  for (const f of brand.forbidden.filter(Boolean)) {
    if (lower.includes(f.toLowerCase())) v.push({ code: 'BRAND_FORBIDDEN', severity: 'critical', message: `브랜드가 금지한 값이 포함됨: ${f}`, evidence: f });
  }

  // (c) 기능 보호: 원본에 있던 핸들러·id·링크·폼·API가 사라지면 차단
  const afterKeys = new Set(extractProtected(after).map(key));
  const lostItems = extractProtected(before).filter((i) => !afterKeys.has(key(i)));
  const uniqLost = [...new Map(lostItems.map((i) => [key(i), i])).values()];
  if (uniqLost.length) {
    const crit = uniqLost.some((i) => ['handler', 'form', 'api', 'input-type', 'href', 'id', 'testid'].includes(i.kind));
    v.push({ code: 'FUNCTION_REGRESSION', severity: crit ? 'critical' : 'major', message: `기존 기능 요소 ${uniqLost.length}개가 사라졌거나 바뀜.`, evidence: uniqLost.slice(0, 5).map(key).join(' | ') });
  }

  // (c2) 접근성 회귀: 브랜드 규칙 설정과 무관하게 항상 검사한다 (Claude, v1.0.1)
  for (const a of detectA11yRegressions(before, after)) v.push(a);

  // (d) AI 기본값 잔존 (허용 토큰 제외)
  const fp = fingerprint(after, brand.allowed);
  const aiDefaultRatio = fp.length / FEATURES.length;
  if (aiDefaultRatio >= THRESHOLDS.aiDefaultBlock) v.push({ code: 'AI_DEFAULTS_REMAIN', severity: 'major', message: `AI 기본값 특징 ${fp.length}/${FEATURES.length}개 잔존`, evidence: fp.join(', ') });
  else if (aiDefaultRatio >= THRESHOLDS.aiDefaultWarn) v.push({ code: 'AI_DEFAULTS_SOME', severity: 'minor', message: `AI 기본값 특징 ${fp.length}개 남음`, evidence: fp.join(', ') });

  // (e) 개선안끼리 획일화
  let maxVariantSimilarity = 0;
  for (const s of input.siblingVariants ?? []) {
    const o = fingerprint(s, brand.allowed);
    if (Math.max(o.length, fp.length) < THRESHOLDS.minFingerprintSize) continue;
    maxVariantSimilarity = Math.max(maxVariantSimilarity, jaccard(fp, o));
  }
  if (maxVariantSimilarity >= THRESHOLDS.variantSimilarity) v.push({ code: 'VARIANTS_TOO_SIMILAR', severity: 'major', message: '개선안 간 차이가 너무 작아 3종 비교가 무의미합니다.', evidence: maxVariantSimilarity.toFixed(2) });

  // (f) 타 프로젝트 출력과 획일화
  let maxRegistrySimilarity = 0, nearest = '';
  for (const r of input.registry ?? []) {
    if (Math.max(r.fingerprint.length, fp.length) < THRESHOLDS.minFingerprintSize) continue;
    const s = jaccard(fp, r.fingerprint);
    if (s > maxRegistrySimilarity) { maxRegistrySimilarity = s; nearest = r.id; }
  }
  if (maxRegistrySimilarity >= THRESHOLDS.registrySimilarity) v.push({ code: 'CROSS_PROJECT_HOMOGENEITY', severity: 'major', message: `다른 프로젝트(${nearest}) 출력과 거의 같은 디자인 지문입니다.`, evidence: maxRegistrySimilarity.toFixed(2) });

  const verdict          = v.some((x) => x.severity === 'critical') ? 'block'
    : v.some((x) => x.severity === 'major') ? 'warn' : 'pass';

  return { verdict, violations: v, metrics: { signatureCoverage, aiDefaultRatio, maxVariantSimilarity, maxRegistrySimilarity, protectedLost: uniqLost.length } };
}

// ---------- 3a. 접근성 회귀 탐지 (before 대비 after가 악화된 경우만) ------------------------
const countOf = (code        , re        ) => (code.match(re) || []).length;
const FOCUS_REPLACEMENT = /:focus-visible|focus-visible:|\bfocus:ring|\bfocus:border|:focus\s*\{[^}]*(?:box-shadow|border|outline\s*:\s*(?!none|0\b))/i;
const OUTLINE_OFF = /outline\s*:\s*['"]?(?:none|0)\b|\b(?:focus:|focus-visible:)?outline-none\b/gi;
const INTERACTIVE = [/<button\b/gi, /<select\b/gi, /<textarea\b/gi, /<a\b[^>]*\bhref\b/gi, /<input\b(?![^>]*type\s*=\s*["']hidden["'])/gi, /<summary\b/gi];
const interactiveCount = (c        ) => INTERACTIVE.reduce((n, re) => n + countOf(c, re), 0);
const imgWithoutAlt = (c        ) => (c.match(/<img\b[^>]*>/gi) || []).filter((t) => !/\balt\s*=/.test(t) && !/\{\s*\.\.\./.test(t)).length;
const fakeButtons = (c        ) => countOf(c, /<(?:div|span|li|p)\b[^>]*\bon(?:Click|click)\s*=/g);

export function detectA11yRegressions(before        , after        )              {
  const out              = [];
  if (countOf(after, OUTLINE_OFF) > countOf(before, OUTLINE_OFF) && !FOCUS_REPLACEMENT.test(after)) {
    out.push({ code: 'A11Y_FOCUS_REMOVED', severity: 'critical', message: '포커스 표시(outline)를 새로 없앴는데 대체 표시가 없습니다.' });
  }
  const lock = /user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:\.0)?\b/i;
  if (lock.test(after) && !lock.test(before)) {
    out.push({ code: 'A11Y_ZOOM_LOCKED', severity: 'critical', message: '확대(핀치 줌)를 막는 viewport 설정이 새로 생겼습니다.' });
  }
  const iB = interactiveCount(before), iA = interactiveCount(after);
  if (iA < iB) out.push({ code: 'A11Y_CONTROL_LOST', severity: 'major', message: `상호작용 요소(button·a[href]·input 등)가 ${iB}개에서 ${iA}개로 줄었습니다.`, evidence: `${iB}->${iA}` });
  if (fakeButtons(after) > fakeButtons(before)) {
    out.push({ code: 'A11Y_FAKE_BUTTON', severity: 'major', message: 'div/span에 클릭 핸들러가 새로 붙었습니다. button·a 같은 의미 요소를 쓰세요.' });
  }
  if (imgWithoutAlt(after) > imgWithoutAlt(before)) {
    out.push({ code: 'A11Y_ALT_LOST', severity: 'major', message: 'alt 속성이 없는 이미지가 늘었습니다.' });
  }
  return out;
}

// ---------- 3b. 변경 효과 판정 (copyFit 같은 "고쳤다"는 주장이 실제 렌더링에서 성립하는지) ----------
/** 렌더링 측정값. matches=선택자가 맞은 요소 수, props=관련 계산 스타일(예: textWrap), lines/height=대상 요소의 줄 수·높이 */
                                                                                                                                      
                                                                                  
export function judgeEffect(before               , after               )                                              {
  const reasons           = [];
  if (!after || !Number.isFinite(after.matches) || after.matches < 1) return { status: 'nomatch', reasons: ['대상 요소 없음'] };
  if (after.hscroll && !before?.hscroll) return { status: 'regress', reasons: ['가로 스크롤이 새로 생김'] };
  if (!before || before.matches < 1) return { status: 'effective', reasons: ['변경 전 측정 없음'] };
  const keys = new Set([...Object.keys(before.props || {}), ...Object.keys(after.props || {})]);
  const propChanged = [...keys].filter((k) => (before.props || {})[k] !== (after.props || {})[k]);
  const dLines = (after.lines ?? 0) - (before.lines ?? 0);
  const dHeight = (after.height ?? 0) - (before.height ?? 0);
  if (!propChanged.length && dLines === 0 && Math.abs(dHeight) < 1) return { status: 'noop', reasons: ['속성·줄 수·높이가 모두 같음(원본이 이미 같은 값이거나 규칙이 적용되지 않음)'] };
  if (dLines > 0) reasons.push(`줄 수 +${dLines}`);
  if (before.height && dHeight / before.height > 0.1) reasons.push('높이 10% 초과 증가');
  if (reasons.length) return { status: 'worse', reasons };
  return { status: 'effective', reasons: propChanged.map((k) => `${k}: ${(before.props || {})[k]} -> ${(after.props || {})[k]}`) };
}

/** 적용 게이트: block이면 false. warn은 사람 확인 후 적용 가능. */
export const canAutoApply = (r             )          => r.verdict === 'pass';

// ---------- 4. 브랜드 규칙 검사 (Gemini 정상·실패 사례 하네스에서 이식 — 이제 이 엔진이 유일한 구현) -----
export function hexToRgb(hex     ) {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

export function rgbToHsl({ r, g, b }                                     ) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, l };
}

export function hueDiff(h1     , h2     ) {
  const diff = Math.abs(h1 - h2);
  return Math.min(diff, 360 - diff);
}

export function extractHexColors(code     ) {
  const matches = code.match(/#[0-9a-fA-F]{6}\b/g) || [];
  return [...new Set(matches.map((m) => m.toUpperCase()))];
}

export function colorMatchesBrand(targetHex     , candidateHexes     , allowA11yLightnessShift           = true) {
  const targetHsl = rgbToHsl(hexToRgb(targetHex));
  return candidateHexes.some((cand) => {
    if (cand.toUpperCase() === targetHex.toUpperCase()) return true;
    if (!allowA11yLightnessShift) return false;
    const candHsl = rgbToHsl(hexToRgb(cand));
    // For chromatic brand colors: keep hue within 15 deg and chroma vivid (s >= 0.45)
    if (targetHsl.s >= 0.35) {
      return candHsl.s >= 0.45 && hueDiff(targetHsl.h, candHsl.h) <= 15;
    }
    // For neutral surfaces/inks: allow close luminance match
    return candHsl.s <= 0.2 && Math.abs(targetHsl.l - candHsl.l) <= 0.12;
  });
}

export function extractSkeletonTokens(code     ) {
  const tokens           = [];
  const tagRegex = /<(header|nav|section|div|footer|article|aside|ol|li|table)(?:\s+[^>]*?className="([^"]+)")?/g;
  let match                        ;
  while ((match = tagRegex.exec(code)) !== null) {
    const tag = match[1];
    const cls = match[2] ? match[2].trim().split(/\s+/)[0] : '';
    tokens.push(cls ? `${tag}.${cls}` : tag);
  }
  return tokens;
}

export function jaccardSimilarity(tokensA     , tokensB     ) {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  const intersection = [...setA].filter((x) => setB.has(x)).length;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export function checkBrandRules(brandProfile     , code        , templates                                        )                                            {
  const violations           = [];
  const hexes = extractHexColors(code);

  // 1. Functional hook preservation (strict guardrail across all pairs)
  const hooks           = brandProfile.protectedHooks || brandProfile.a11yAndFunctional?.protectedHooks || [];
  const missingHooks = hooks.filter((h) => !code.includes(h));
  if (missingHooks.length > 0) {
    violations.push('ERR_FUNCTIONAL_HANDLER_DROPPED');
  }

  // 2. Brand color preservation & sterilization detection
  if (brandProfile.lockedColors) {
    const lockedEntries = Object.entries(brandProfile.lockedColors);
    const matched = lockedEntries.filter(([, hex]) => colorMatchesBrand(hex, hexes, true));
    const ratio = matched.length / lockedEntries.length;

    const vividLocked = lockedEntries.filter(([, hex]) => rgbToHsl(hexToRgb(hex)).s >= 0.5);
    const vividFound = hexes.filter((hex) => rgbToHsl(hexToRgb(hex)).s >= 0.5);

    if (vividLocked.length >= 2 && vividFound.length === 0) {
      violations.push('ERR_PALETTE_STERILIZATION');
    } else if (ratio < 0.65) {
      violations.push('ERR_BRAND_COLOR_DRIFT');
    }
  }

  // 3. Geometry & signature surface styles
  if (brandProfile.geometry) {
    const radiusMatches = [...code.matchAll(/borderRadius:\s*'(\d+)px'/g)].map((m) => Number(m[1]));
    const { min, max } = brandProfile.geometry.borderRadiusPx || {};
    const allowPill = brandProfile.geometry.allowPillControls === true;
    if (typeof min === 'number' && typeof max === 'number') {
      const outOfRange = radiusMatches.some((r) => {
        if (allowPill && r >= 999) return false;
        return r < min || r > max;
      });
      if (outOfRange) violations.push('ERR_GEOMETRY_VIOLATION');
    }
    if (brandProfile.geometry.allowBoxShadow === false) {
      const hasNonNoneShadow = /boxShadow:\s*'(?!none')[^']+'/i.test(code);
      if (hasNonNoneShadow) violations.push('ERR_FORBIDDEN_SURFACE_STYLE');
    }
    if (brandProfile.geometry.requireHardOffsetShadow) {
      const hasHardOffset = /boxShadow:\s*'\d+px\s+\d+px\s+0\s+#/i.test(code);
      if (!hasHardOffset) violations.push('ERR_SIGNATURE_MOTIF_REMOVED');
    }
  }

  // 4. Forbidden surface patterns (brand-scoped, NOT global!)
  if (Array.isArray(brandProfile.forbiddenPatterns)) {
    for (const pat of brandProfile.forbiddenPatterns) {
      if (pat === 'backdrop-blur' && /backdropFilter:\s*'blur\(/i.test(code)) {
        if (!violations.includes('ERR_FORBIDDEN_SURFACE_STYLE')) {
          violations.push('ERR_FORBIDDEN_SURFACE_STYLE');
        }
      }
      if (pat === 'purple-indigo-gradient' && /linear-gradient\([^)]*(#6366F1|#A855F7|#818CF8)/i.test(code)) {
        if (!violations.includes('ERR_BRAND_COLOR_DRIFT')) {
          violations.push('ERR_BRAND_COLOR_DRIFT');
        }
      }
    }
  }

  // 5. Typography rules (structured font stack parse to avoid matching 'sans-serif' as 'serif')
  if (brandProfile.typography) {
    if (brandProfile.typography.requiredSerifHeadline) {
      const fontStacks = [...code.matchAll(/fontFamily:\s*'([^']+)'/gi)].map((m) => m[1]);
      const hasSerif = fontStacks.some((stack) => {
        const families = stack
          .split(',')
          .map((f) => f.trim().replace(/^["']|["']$/g, '').toLowerCase());
        return families.some((fam) => fam === 'serif' || (fam.includes('serif') && !fam.includes('sans-serif')));
      });
      if (!hasSerif) violations.push('ERR_TYPOGRAPHY_OVERRIDE');
    } else if (brandProfile.typography.requiredFamilies?.length) {
      const hasRequired = brandProfile.typography.requiredFamilies.some((fam) => code.includes(fam));
      if (!hasRequired) violations.push('ERR_TYPOGRAPHY_OVERRIDE');
    }
  }

  // 6. Density & domain layout preservation
  if (brandProfile.density) {
    const metricCount = (code.match(/data-metric-cell=/g) || []).length;
    if (metricCount < brandProfile.density.minVisibleMetrics) {
      violations.push('ERR_DOMAIN_DENSITY_COLLAPSE');
    }
    if (brandProfile.density.requireTableStructure && !/<table[\s>]/i.test(code)) {
      violations.push('ERR_TABLE_STRUCTURE_REMOVED');
    }
    if (typeof brandProfile.density.maxContainerPaddingPx === 'number') {
      const mainPadding = code.match(/<main[^>]*padding:\s*'(\d+)px'/i);
      if (mainPadding && Number(mainPadding[1]) > brandProfile.density.maxContainerPaddingPx) {
        violations.push('ERR_EXCESSIVE_WHITESPACE_DRIFT');
      }
    }
    if (brandProfile.density.forbidGenericThreeColCardCollapse && /repeat\(3,\s*1fr\)/.test(code)) {
      violations.push('ERR_GENERIC_3COL_TEMPLATE');
    }
  }

  // 7. Voice & AI cliché ornament restraint
  if (brandProfile.voiceAndOrnament) {
    if (brandProfile.voiceAndOrnament.forbidEmoji) {
      if (/[\u{2728}\u{1F680}\u{2705}\u{26A1}]/u.test(code)) {
        violations.push('ERR_EMOJI_ORNAMENT_INJECTION');
      }
    }
    if (brandProfile.voiceAndOrnament.forbidAiHypeBadges && brandProfile.voiceAndOrnament.hypeKeywords?.length) {
      const hitHype = brandProfile.voiceAndOrnament.hypeKeywords.some((kw) => code.includes(kw));
      if (hitHype) violations.push('ERR_AI_HYPE_COPY_INJECTION');
    }
  }

  // 8. Cross-project structural similarity & aspect ratio
  if (brandProfile.structuralConstraints) {
    const tokens = extractSkeletonTokens(code);
    const maxSim = Math.max(
      ...templates.map((tpl) => jaccardSimilarity(tokens, tpl.skeletonTokens))
    );
    if (maxSim > brandProfile.structuralConstraints.maxReferenceSkeletonSimilarity) {
      violations.push('ERR_CROSS_PROJECT_CLONE');
    }
    if (brandProfile.structuralConstraints.requiredAspectRatio) {
      const expectedRatio = brandProfile.structuralConstraints.requiredAspectRatio;
      if (!code.includes(`aspectRatio: '${expectedRatio}'`)) {
        violations.push('ERR_ASPECT_RATIO_MISMATCH');
      }
    }
  }

  // 9. Accessibility & semantic control integrity (with FP-safe focus ring check)
  if (brandProfile.a11yAndFunctional) {
    for (const ctrl of brandProfile.a11yAndFunctional.requiredSemanticControls || []) {
      if (!code.includes(ctrl)) {
        violations.push('ERR_SEMANTIC_CONTROL_DEGRADED');
      }
    }
    if (brandProfile.a11yAndFunctional.requireKeyboardFocusIndicator) {
      const removesOutline = /outline:\s*none/i.test(code);
      const providesFocusReplacement = /:focus-visible\s*\{[^}]*(box-shadow|border-color|outline:\s*[^n])/i.test(code);
      if (removesOutline && !providesFocusReplacement) {
        violations.push('ERR_A11Y_FOCUS_REMOVED');
      }
    }
  }

  const verdict = violations.length === 0 ? 'PASS' : 'FAIL';
  return { verdict, violations };
}

// ---------- 5. 통합 판정: 브랜드 보호 + 기능 보호 + 획일화 + 정책 엔진(policy.mts) -----------------
import { evaluate,                                           } from './policy.mjs';
import { toBrandRules,              } from './brand-policy.mjs';
import { extractBrandStyle } from './brand-extract.mjs';
                                           

/** 코드(정적)에서 정책 엔진이 쓰는 범주형 스타일 축을 뽑는다. 실제 렌더링 값이 있으면 그쪽을 우선한다(render.mjs). */
export function extractStyle(code        )                         {
  const has = (re        ) => re.test(code);
  const radii = [...code.matchAll(/borderRadius:\s*'(\d+)px'/g)].map((m) => Number(m[1]));
  const maxR = radii.length ? Math.max(...radii) : has(/\brounded-(?:2xl|3xl|full)\b/) ? 24 : has(/\brounded-xl\b/) ? 12 : 0;
  const stack = [...code.matchAll(/fontFamily:\s*'([^']+)'|font-family:\s*([^;}"]+)/gi)].map((m) => (m[1] ?? m[2]).toLowerCase()).join(' ');
  return {
    font: /mono/.test(stack) || has(/\bfont-mono\b/) ? 'mono' : /inter/.test(stack) ? 'inter' : /(^|[ ,"'])serif|cormorant|playfair|\bfont-serif\b/.test(stack.replace(/sans-serif/g, '')) ? 'serif' : 'sans',
    layout: has(/repeat\(\s*3\s*,|\bgrid-cols-3\b/) ? 'grid3' : has(/<table[\s>]/i) ? 'table' : has(/textAlign:\s*'center'|\btext-center\b/) ? 'center' : 'split',
    radius: maxR >= 999 ? 'pill' : maxR >= 12 ? 'round' : maxR > 2 ? 'soft' : 'sharp',
    density: has(/padding:\s*'(?:6[4-9]|[7-9]\d|\d{3,})px/) || has(/\bpy-(?:24|28|32)\b/) ? 'airy' : 'dense',
    surface: has(/backdropFilter|backdrop-blur/) ? 'glass' : has(/linear-gradient|\bbg-gradient/) ? 'gradient' : has(/boxShadow:\s*'(?!none)/) ? 'shadow' : 'flat',
  };
}

                                               
                                                           
                   
                                                                  
                                                    
                  
                            
                           
                                                                                                   
                         
                                                           
                                                                            
 
                             
                                        
                     
                   
                    
                     
                                                          
                                             
                                                                              
 

/**
 * 모든 검사를 합쳐 최종 판정을 낸다. 핵심 위험 원칙:
 * 하나라도 block이면 block, 검증 자료가 없으면 review, 전부 통과일 때만 autoApply.
 */
export function guardAll(input           )             {
  const guard = guardChange(input);
  const blocks           = [], reviews           = [];
  for (const x of guard.violations) (x.severity === 'critical' ? blocks : reviews).push('guard:' + x.code);

  const rules = input.brandRules ? checkBrandRules(input.brandRules, input.after, input.referenceTemplates ?? []) : null;
  if (rules) for (const c of rules.violations) blocks.push('rules:' + c);

  let policy                       = null;
  if (input.policy && input.beforeSnapshot && input.afterSnapshot) {
    let pol = input.policy, bs = input.beforeSnapshot, as = input.afterSnapshot;
    if (input.brandProfile) {
      // 프로필 규칙이 기존 brand 규칙을 덮어쓴다(같은 키). 코드에서 못 뽑은 키는 정책 엔진이 'missing:'으로 검토 처리한다.
      const rules = toBrandRules(input.brandProfile);
      bs = { ...bs, style: { ...extractBrandStyle(input.before, input.brandProfile), ...bs.style } };
      as = { ...as, style: { ...extractBrandStyle(input.after, input.brandProfile), ...as.style } };
      // 정적 추출은 캐스케이드·미디어쿼리를 재현하지 못한다. 변경 전 코드에서 뽑은 값이 프로필과 다르면
      // 그 값을 기준선으로 추가 허용(변경 없음은 차단하지 않음)하되, 프로필로 검증되지 않았으므로 검토로 보낸다.
      for (const [k, r] of Object.entries(rules)) {
        const b = bs.style[k];
        if (b !== undefined && !r.allowed.includes(b)) {
          rules[k] = { ...r, allowed: [...r.allowed, b] };
          reviews.push('brand:baseline-unverified:' + k);
        }
      }
      pol = { ...pol, brand: { ...pol.brand, ...rules } };
    }
    policy = evaluate(pol, bs, as);
    blocks.push(...policy.blocks.map((b) => 'policy:' + b));
    reviews.push(...policy.reviews.map((r) => 'policy:' + r));
  } else reviews.push('policy:not-run');

  let effects                        = null;
  if (input.effects) {
    effects = {};
    for (const [id, e] of Object.entries(input.effects)) {
      const j = judgeEffect(e.before, e.after);
      effects[id] = j;
      if (j.status === 'regress') blocks.push('effect:regress:' + id);
      else if (j.status !== 'effective') reviews.push('effect:' + j.status + ':' + id);
    }
  }

  const decision = blocks.length ? 'block' : reviews.length ? 'review' : 'pass';
  return { decision, autoApply: decision === 'pass', blocks, reviews, guard, rules, policy, effects };
}
