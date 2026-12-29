// Converts measured brand profiles (measure/Claude-brand-profiles.json) into policy.mts brand rules.
// Feature keys are single categorical values per snapshot, e.g. style['font.primary']='Mona Sans'.
import type { Rule, Policy } from './policy.mts'

type Tok = { v: string; n: number }
export type Profile = {
  scope: string
  autoApply: boolean
  tokens: {
    fonts: Tok[]; text: Tok[]; bg: Tok[]; radii: Tok[]; gaps: Tok[]
    scale: Record<string, { size: string; weight: string; lh: string; ls: string }>
  }
}

const vals = (t: Tok[]) => t.map(x => x.v)

// locked = brand identity (blocks on change); unlocked = preference (needs review).
export function toBrandRules(p: Profile): Record<string, Rule> {
  const t = p.tokens
  const rules: Record<string, Rule> = {
    'font.primary': { allowed: vals(t.fonts), weight: 30, locked: true },
    'color.text': { allowed: vals(t.text), weight: 15, locked: true },
    'color.bg': { allowed: vals(t.bg), weight: 15, locked: true },
    // 'radius.px' = measured px value (distinct from the categorical 'radius' axis sharp/soft/round/pill in extractStyle). Square corners = '0px'.
    'radius.px': { allowed: t.radii.length ? vals(t.radii) : ['0px'], weight: 10, locked: true },
  }
  // Token classes with no measured values must not become rules: an empty allowed list is invalid, not a constraint.
  if (t.gaps.length) rules['gap'] = { allowed: vals(t.gaps), weight: 5 }
  for (const el of ['h1', 'h2', 'p', 'a']) {
    const s = t.scale[el]
    if (!s) continue
    const lock = el === 'h1' || el === 'h2'
    rules[`${el}.size`] = { allowed: [s.size], weight: lock ? 10 : 5, locked: lock }
    rules[`${el}.weight`] = { allowed: [s.weight], weight: 5 }
  }
  return rules
}

export function toPolicy(p: Profile, rest: Omit<Policy, 'brand'>): Policy {
  return { brand: toBrandRules(p), ...rest }
}
