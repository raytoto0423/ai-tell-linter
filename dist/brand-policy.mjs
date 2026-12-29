// Converts measured brand profiles (measure/Claude-brand-profiles.json) into policy.mts brand rules.
// Feature keys are single categorical values per snapshot, e.g. style['font.primary']='Mona Sans'.
                                                

                                   
                       
               
                    
           
                                                                   
                                                                                   
   
 

const vals = (t       ) => t.map(x => x.v)

// locked = brand identity (blocks on change); unlocked = preference (needs review).
export function toBrandRules(p         )                       {
  const t = p.tokens
  const rules                       = {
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

export function toPolicy(p         , rest                       )         {
  return { brand: toBrandRules(p), ...rest }
}
