// Static extractor: improved code (HTML/CSS, inline style, JSX style objects) -> brand style features
// using the same keys as brand-policy.mts (font.primary, color.text, color.bg, radius, gap, h1.size ...).
// Static only: values that JS computes at runtime are not seen (missing keys become 'missing:*' reviews, never a silent pass).
import type { Features } from './policy.mts'
import type { Profile } from './brand-policy.mts'

type Decl = { sel: string; prop: string; val: string }

const kebab = (s: string) => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase())

function parseDecls(body: string, sel: string, out: Decl[]) {
  for (const part of body.split(';')) {
    const i = part.indexOf(':')
    if (i < 0) continue
    const prop = part.slice(0, i).trim().toLowerCase()
    const val = part.slice(i + 1).replace(/!important/i, '').trim()
    if (prop && val) out.push({ sel, prop, val })
  }
}

export function collectDecls(code: string): Decl[] {
  const out: Decl[] = []
  // <style> blocks and plain CSS: selector { ... } (media wrappers are flattened by the regex)
  const css = [...code.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n') || (/^\s*[\w.#:*\[][^{]*\{/.test(code) ? code : '')
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@][^{}]*)\{([^{}]*)\}/g))
    for (const sel of m[1].split(',')) parseDecls(m[2], sel.trim().toLowerCase(), out)
  // inline style="..." with the element tag as selector
  for (const m of code.matchAll(/<(\w+)[^>]*?\sstyle=(?:"([^"]*)"|'([^']*)')/g)) parseDecls(m[2] ?? m[3], m[1].toLowerCase(), out)
  // JSX: <h1 style={{ fontSize: '44px', borderRadius: 8 }}>
  for (const m of code.matchAll(/<(\w+)[^>]*?\sstyle=\{\{([\s\S]*?)\}\}/g)) {
    const body = m[2].split(',').map(kv => {
      const j = kv.indexOf(':'); if (j < 0) return ''
      const k = kebab(kv.slice(0, j).trim()), v = kv.slice(j + 1).trim().replace(/^['"`]|['"`]$/g, '')
      return `${k}:${/^\d+(\.\d+)?$/.test(v) && /radius|size|gap|padding|margin/.test(k) ? v + 'px' : v}`
    }).join(';')
    parseDecls(body, m[1].toLowerCase(), out)
  }
  return out
}

const fmt = (n: number) => `${+n.toFixed(5)}px`
export function toPx(v: string): number | null {
  const m = v.trim().match(/^(-?\d*\.?\d+)(px|rem|em)?$/)
  if (!m) return null
  return Number(m[1]) * (m[2] === 'rem' || m[2] === 'em' ? 16 : 1)
}
export function toRgb(v: string): string | null {
  v = v.trim().toLowerCase()
  const rgb = v.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/)
  if (rgb) return `rgb(${rgb[1]}, ${rgb[2]}, ${rgb[3]})`
  const h = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/)
  if (!h) return null
  const x = h[1].length === 3 ? [...h[1]].map(c => c + c).join('') : h[1]
  return `rgb(${parseInt(x.slice(0, 2), 16)}, ${parseInt(x.slice(2, 4), 16)}, ${parseInt(x.slice(4, 6), 16)})`
}
const firstFamily = (v: string) => v.split(',')[0].trim().replace(/^['"]|['"]$/g, '')
const mode = (xs: string[]) => {
  const c = new Map<string, number>()
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1)
  return [...c].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** Extract features. If a profile is given, pill radii (>=999px) are snapped to the profile's own pill value. */
/** Resolve var(--x[, fallback]) using custom properties found in the same code (last definition wins). Unresolvable vars stay as-is. */
export function resolveVars(d: Decl[]): Decl[] {
  const vars = new Map<string, string>()
  for (const x of d) if (x.prop.startsWith('--')) vars.set(x.prop, x.val)
  const sub = (v: string, depth = 0): string =>
    depth > 8 ? v : v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (m, n, fb) => {
      const r = vars.get(n) ?? fb
      return r == null ? m : sub(r.trim(), depth + 1)
    })
  return d.filter(x => !x.prop.startsWith('--')).map(x => x.val.includes('var(') ? { ...x, val: sub(x.val) } : x)
}

export function extractBrandStyle(code: string, profile?: Profile): Features {
  const d = resolveVars(collectDecls(code))
  const last = (sels: string[], props: string[]) =>
    d.filter(x => sels.includes(x.sel) && props.includes(x.prop)).at(-1)?.val
  const s: Record<string, string> = {}
  const font = last(['h1', 'body', 'html', ':root', '*'], ['font-family']) ?? d.find(x => x.prop === 'font-family')?.val
  if (font) s['font.primary'] = firstFamily(font)
  const text = toRgb(last(['body', 'html', ':root'], ['color']) ?? '')
  if (text) s['color.text'] = text
  const bg = toRgb(last(['body', 'html', ':root'], ['background-color', 'background']) ?? '')
  if (bg) s['color.bg'] = bg
  const radii = d.filter(x => x.prop === 'border-radius').map(x => toPx(x.val.split(/\s+/)[0])).filter((x): x is number => x != null)
  if (radii.length) {
    const r = mode(radii.map(fmt))!
    const pill = profile?.tokens.radii.find(t => parseFloat(t.v) >= 999)
    s['radius.px'] = parseFloat(r) >= 999 && pill ? pill.v : r
  }
  const gaps = d.filter(x => ['gap', 'row-gap', 'column-gap'].includes(x.prop)).map(x => toPx(x.val.split(/\s+/)[0])).filter((x): x is number => x != null)
  if (gaps.length) s['gap'] = mode(gaps.map(fmt))!
  for (const el of ['h1', 'h2', 'p', 'a']) {
    const sz = toPx(last([el], ['font-size']) ?? '')
    if (sz != null) s[`${el}.size`] = fmt(sz)
    const w = last([el], ['font-weight'])
    if (w) s[`${el}.weight`] = w === 'bold' ? '700' : w === 'normal' ? '400' : w
  }
  return s
}
