// AI-Tell 규칙 15개 — 유일한 원본(single source of truth).
// guard.ts(검증 엔진)는 이 파일을 import 하고, ai-tell-linter.html 은 `node sync-html.mjs` 로 이 파일 내용을
// 그대로 안에 복사해 넣는다(HTML 은 file:// 에서 열리므로 import 불가). 규칙을 고칠 땐 여기만 고친다.
// 이 파일은 import 문이 없는 순수 코드여야 한다(HTML 에 그대로 들어가므로).

/** 코드에서 정규식에 걸린 곳을 {line, match, text} 로 돌려준다. 큰 파일에서도 선형 시간. */
export function scan(code, re) {
  const out = [];
  re = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  let starts = null;
  const lineOf = (idx) => {
    if (!starts) { starts = [0]; for (let i = 0; i < code.length; i++) if (code.charCodeAt(i) === 10) starts.push(i + 1); }
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= idx) lo = mid; else hi = mid - 1; }
    return lo;
  };
  let m;
  while ((m = re.exec(code))) {
    if (m[0] === '') { re.lastIndex++; continue; }
    const li = lineOf(m.index);
    const end = code.indexOf('\n', m.index);
    const short = (end === -1 ? code.length : end) - starts[li] <= 200; // 짧은 줄은 줄 전체, 압축된 긴 줄은 일치 지점 주변만
    const from = short ? starts[li] : Math.max(starts[li], m.index - 40);
    out.push({ index: m.index, line: li + 1, match: m[0], text: code.slice(from, from + 110).trim() });
  }
  return out;
}

// min = 허용 토큰을 걸러낸 뒤에도 이 개수 이상 남아야 "해당". w = 점수 가중치(합 100 초과 시 100).
export const RULES = [
  { id: 'gradient', fid: 'purple-gradient', name: '보라·인디고 그라데이션', w: 12, min: 1,
    why: 'AI가 가장 자주 고르는 기본 배경입니다. 브랜드 색이 아니라 학습된 평균 색입니다.',
    fix: '브랜드 단색 1개 + 중립색으로 바꾸고, 그라데이션이 필요하면 브랜드 색 안에서 명도만 변주하세요.',
    test: (c) => scan(c, /\b(?:from|via|to)-(?:purple|violet|indigo|fuchsia)-\d{2,3}\b|linear-gradient\([^)]*(?:#6366f1|#8b5cf6|#7c3aed|#a855f7|#4f46e5|#667eea|#764ba2)[^)]*\)/i) },
  { id: 'gradtext', fid: 'gradient-text', name: '그라데이션 글자', w: 8, min: 1,
    why: '헤드라인에 bg-clip-text 그라데이션을 얹는 것은 AI 랜딩페이지의 서명 같은 장식입니다.',
    fix: '헤드라인은 단색 잉크로 두고, 강조는 굵기·크기·밑줄로 하세요.',
    test: (c) => scan(c, /bg-clip-text|background-clip\s*:\s*text|-webkit-background-clip\s*:\s*text/i) },
  { id: 'grid3', fid: 'grid-3col', name: '3열 균일 카드 그리드', w: 8, min: 1,
    why: '정보의 중요도와 상관없이 같은 크기 카드 3개를 나란히 놓습니다.',
    fix: '가장 중요한 항목을 크게, 나머지는 목록이나 표로 위계를 만드세요.',
    // repeat(3, 1fr)처럼 같은 폭 3열만 본다. 폭이 다른 3열(minmax·고정폭)은 일반 레이아웃이라 제외 — 실측 오탐 근거
    test: (c) => scan(c, /\b(?:[a-z]+:)?grid-cols-3\b|repeat\(\s*3\s*,\s*(?:1fr|minmax\(\s*0(?:px)?\s*,\s*1fr\s*\))\s*\)/) },
  { id: 'radius', fid: 'big-radius', name: '모든 요소에 같은 큰 둥근 모서리', w: 6, min: 4,
    why: 'rounded-xl/2xl이 4번 이상 반복되면 의도 없이 기본값을 복사한 것입니다.',
    fix: '모서리 반경을 2~3단계 토큰(0, 4px, 12px)으로 정하고 역할별로 나눠 쓰세요.',
    test: (c) => scan(c, /\brounded-(?:xl|2xl|3xl)\b/) },
  { id: 'shadow', fid: 'heavy-shadow', name: '그림자 남발', w: 6, min: 3,
    why: 'shadow-lg/xl이 여러 요소에 반복되면 깊이가 아니라 장식이 됩니다.',
    fix: '그림자는 떠 있는 요소(메뉴, 모달)에만 쓰고 나머지는 1px 선으로 구분하세요.',
    // 클래스(shadow-lg…)는 3개 이상이면 해당. 직접 쓴 box-shadow 는 CSS 정의에 흔해서 8개 이상일 때만 센다.
    test: (c) => {
      const cls = scan(c, /(?<![\w-])shadow-(?:lg|xl|2xl)\b/);
      const raw = scan(c, /box-shadow\s*:\s*0\s+\d+px\s+\d+px\s+[^;]*rgba\(0,\s*0,\s*0,\s*0?\.[12]/);
      return raw.length >= 8 ? cls.concat(raw) : cls;
    } },
  { id: 'emoji', fid: 'emoji-ui', name: 'UI 안의 이모지', w: 6, min: 3,
    why: '✨🚀⚡ 같은 이모지가 아이콘과 불릿 대용으로 쓰입니다.',
    fix: '브랜드 아이콘 세트나 텍스트로 대체하세요. 이모지는 콘텐츠일 때만 남깁니다.',
    // ©®™ ▶ ✓ 같은 기호는 이모지가 아니므로 제외 — 실제 사이트 측정에서 오탐의 주 원인이었음
    test: (c) => scan(c, /\p{Emoji_Presentation}|[\u2764\u2B50]/u) },
  { id: 'icons', fid: 'icon-overuse', name: '아이콘 라이브러리 과다 사용', w: 6, min: 1,
    why: 'Lucide·Heroicons 아이콘을 5개 이상 가져오면 기능마다 아이콘을 붙이는 패턴일 가능성이 높습니다.',
    fix: '정말 의미가 달라지는 곳만 남기고, 나머지는 텍스트 라벨로 두세요.',
    test: (c) => {
      const hits = [];
      const re = /import\s*\{([^}]*)\}\s*from\s*['"](?:lucide-react|@heroicons\/react[^'"]*|react-icons[^'"]*)['"]/g;
      let m;
      while ((m = re.exec(c))) {
        const n = m[1].split(',').map((s) => s.trim()).filter(Boolean).length;
        if (n >= 5) hits.push({ line: c.slice(0, m.index).split('\n').length, match: m[0], text: `아이콘 ${n}개 import` });
      }
      return hits;
    } },
  { id: 'copy', fid: 'cliche-copy', name: '상투적인 마케팅 카피', w: 10, min: 1,
    why: '“Revolutionize”, “Seamless” 같은 단어는 AI 생성 문구의 지문입니다.',
    fix: '제품이 실제로 하는 일을 숫자와 명사로 쓰세요. 예: “주문 처리 시간 12초 → 3초”.',
    // 한글은 \b 가 동작하지 않으므로 영어/한글 패턴을 분리한다.
    test: (c) => scan(c, /\b(?:revolutioni[sz]e|seamless(?:ly)?|unlock(?:\s+the)?\s+(?:power|potential)|supercharge|elevate\s+your|effortless(?:ly)?|cutting-edge|next-gen(?:eration)?|game-?changer|streamline|all-in-one|take\s+your\s+\w+\s+to\s+the\s+next\s+level)\b|혁신적인|원활한|차세대/i) },
  { id: 'inter', fid: 'inter-only', name: 'Inter 단일 폰트', w: 5, min: 1,
    why: 'Inter만 쓰고 다른 서체가 없으면 타이포그래피에 선택이 없다는 뜻입니다.',
    fix: '제목용 서체 1개를 더해 대비를 만들고, 한국어는 Pretendard 등 본문 서체를 지정하세요.',
    test: (c) => {
      const inter = scan(c, /font-family[^;\n]*\bInter\b|family=Inter|fontFamily:\s*'[^']*\bInter\b|import\s*\{[^}]*\bInter\b[^}]*\}\s*from\s*['"]next\/font\/google['"]/);
      // 폼 요소 리셋(button,input,…{font-family:Inter})만 있고 본문/제목 서체 변수가 따로 있으면 Inter 단일이 아니다
      const customVar = /--[\w-]*font-family\s*:\s*['"]?(?!Inter\b|var\(|inherit|system-ui|-apple-system|sans-serif)[A-Za-z]/i.test(c);
      if (customVar) return [];
      const other = /Playfair|Fraunces|Space\s*Grotesk|IBM\s*Plex|Noto|Pretendard|Newsreader|Instrument|DM\s*Serif|Lora|Merriweather|Cormorant|JetBrains|font-(?:serif|mono)|\bmonospace\b|\bserif\b(?!-)/i.test(c.replace(/sans-serif/gi, ''));
      return other ? [] : inter;
    } },
  { id: 'ctapair', fid: 'cta-pair', name: '“시작하기 + 더 알아보기” 버튼 한 쌍', w: 6, min: 1,
    why: '중앙 정렬 히어로에 주 버튼과 보조 버튼을 나란히 두는 정형 패턴입니다.',
    fix: '페이지의 행동 하나만 정하고 버튼 하나로 줄이세요. 보조 행동은 텍스트 링크로 충분합니다.',
    test: (c) => {
      const a = scan(c, /get\s+started|start\s+(?:for\s+)?free|try\s+(?:it\s+)?free|무료로\s*시작/i);
      const b = scan(c, /learn\s+more|watch\s+(?:the\s+)?demo|view\s+demo|see\s+how\s+it\s+works|더\s*알아보기|데모\s*보기/i);
      // 두 버튼이 나란히(약 500자 안) 있을 때만 "한 쌍"으로 본다 — 페이지 양끝에 따로 있으면 해당 없음
      const near = (h) => b.some((x) => Math.abs(x.index - h.index) < 500);
      return a.filter(near);
    } },
  { id: 'glass', fid: 'glass', name: '글래스모피즘', w: 6, min: 1,
    why: 'backdrop-blur + 반투명 흰색 패널은 어두운 그라데이션 위에 얹는 AI 기본 처방입니다.',
    fix: '배경과 패널을 불투명 색으로 분리하고 1px 테두리로 경계를 주세요.',
    test: (c) => (/bg-(?:white|black)\/(?:5|10|20)\b|rgba\(255,\s*255,\s*255,\s*0?\.(?:0\d|1\d?|2)\)/.test(c))
      ? scan(c, /backdrop-blur(?:-\w+)?|backdrop-filter\s*:\s*blur/) : [] },
  { id: 'blob', fid: 'blob', name: '흐릿한 장식 원(블롭)', w: 6, min: 1,
    why: 'blur-3xl로 번지는 색 원을 배경에 깔아 “분위기”만 냅니다.',
    fix: '장식을 빼고 실제 제품 화면이나 사진을 보여 주세요.',
    test: (c) => scan(c, /\bblur-(?:2xl|3xl)\b|filter\s*:\s*blur\(\s*(?:6\d|8\d|1\d\d)px\)/) },
  { id: 'motion', fid: 'meaningless-motion', name: '의미 없는 움직임', w: 4, min: 4,
    why: 'animate-pulse·bounce, hover:scale, transition-all이 여러 곳에 붙어 있습니다.',
    fix: '움직임은 상태 변화(로딩, 완료)를 알릴 때만 쓰고, transition은 속성을 지정하세요.',
    test: (c) => scan(c, /\banimate-(?:pulse|bounce|float|spin-slow)\b|\bhover:(?:scale|-translate-y)-[\w[\].]+|\btransition-all\b/) },
  { id: 'space', fid: 'wide-spacing', name: '과도하게 넓은 구획 여백', w: 4, min: 3,
    why: 'py-24 이상이 섹션마다 반복되면 내용 부족을 여백으로 메운 느낌이 납니다.',
    fix: '섹션 여백을 내용 양에 맞춰 2단계로 줄이고 밀도에 변화를 주세요.',
    test: (c) => scan(c, /\bpy-(?:24|28|32)\b|\bmy-(?:24|32)\b|padding\s*:\s*(?:96|128)px/) },
  { id: 'palette', fid: 'default-gray-only', name: '기본 회색 팔레트만 사용', w: 7, min: 6,
    why: 'gray/slate-숫자 클래스만 있고 직접 정한 색(hex, CSS 변수)이 없습니다.',
    fix: '배경·글자·강조 색 3~4개를 CSS 변수로 정의하고 그 값만 쓰세요.',
    test: (c) => (/\[#|var\(--|#[0-9a-f]{6}\b/i.test(c) ? [] : scan(c, /\b(?:bg|text|border)-(?:gray|slate|zinc|neutral)-\d{2,3}\b/)) },
  { id: 'inlinedef', fid: 'inline-defaults', name: '인라인 CSS 기본값 묶음', w: 32, min: 4,
    why: '둥근 모서리 8~20px, 중앙 정렬, max-width 600~1200px, 은은한 그림자, hover 이동, #4CAF50 같은 흔한 기본값이 한 페이지에 4가지 이상 겹칩니다.',
    fix: '브랜드 토큰(색·반경·그림자 단계)을 먼저 정하고 그 값만 쓰세요. 기본값은 의도가 있는 곳에만 남깁니다.',
    // dev 측정(websim 400 vs 사람 102)으로 정한 묶음. 한 가지씩은 사람 페이지에도 흔하므로 4가지 이상 겹칠 때만 해당.
    test: (c) => {
      const T = [/border-radius\s*:\s*(?:8|10|12|15|16|20)px/i, /max-width\s*:\s*(?:600|800|1000|1200)px/i, /box-shadow\s*:\s*0\s+\d+px\s+\d+px\s+rgba\(/i,
        /:hover\s*\{[^}]*transform\s*:\s*(?:translateY|scale)/i, /#4CAF50/i, /auto-(?:fit|fill)/i, /transition\s*:\s*all/i,
        /(?:text|box)-shadow\s*:[^;]*0\s+0\s+\d+px/i, /font-family\s*:\s*[^;]*(?:Segoe UI|Arial|-apple-system|Roboto)/i, /text-align\s*:\s*center/i];
      // 소형 단일 페이지(약 30KB 이하)에만 적용 — 큰 실제 사이트는 CSS가 많아 기본값이 우연히 겹치므로 제외(dev 오탐 근거)
      if (c.length > 30000) return [];
      return T.flatMap((r) => scan(c, r).slice(0, 1));
    } },
  { id: 'smallbundle', fid: 'small-page-defaults', name: '소형 페이지 즉석 스타일 묶음', w: 32, min: 5,
    why: '어두운 배경, hover, cursor:pointer, transition, flex, gap, rgba, px 패딩이 작은 단일 페이지에 5가지 이상 겹치고 box-sizing 초기화가 없습니다.',
    fix: '박스 모델 초기화와 디자인 토큰(색·간격·반경)을 먼저 정하고, 상호작용 스타일은 필요한 요소에만 쓰세요.',
    // dev 측정(websim 400 vs 사람 102): 임계 5 + box-sizing 없음에서 재현율 0.83, 오탐 3/102(기존과 동일). box-sizing 조건은 사람 튜토리얼 페이지에 맞춘 약한 신호라 일반화는 미검증.
    test: (c) => {
      if (c.length > 30000 || /box-sizing/i.test(c)) return [];
      const T = [/background(?:-color)?\s*:\s*(?:#[0-2][0-9a-f]{2,5}\b|#000|black)/i, /:hover/i, /cursor\s*:\s*pointer/i, /transition\s*:/i, /display\s*:\s*flex/i,
        /gap\s*:\s*\d+px/i, /rgba\(/i, /padding\s*:\s*\d+px/i, /<canvas/i, /opacity\s*:/i];
      return T.flatMap((r) => scan(c, r).slice(0, 1));
    } },
];

/** 규칙 하나를 돌린다: 허용 토큰(match 에 포함되면 제외)을 거른 뒤 min 개 이상이어야 해당. */
export function runRule(rule, code, allowed = []) {
  const al = allowed.map((a) => a.toLowerCase()).filter(Boolean);
  const hits = rule.test(code).filter((h) => !al.some((a) => h.match.toLowerCase().includes(a)));
  return hits.length >= rule.min ? hits : [];
}

/** 점수 = 걸린 규칙 가중치 합(최대 100). disabled 는 Set<규칙 id>. */
export function analyze(code, allowed = [], disabled = new Set()) {
  const results = [];
  for (const r of RULES) {
    if (disabled.has(r.id)) continue;
    const hits = runRule(r, code, allowed);
    if (hits.length) results.push({ rule: r, hits });
  }
  return { results, score: Math.min(100, results.reduce((s, x) => s + x.rule.w, 0)) };
}

// 점수는 '디자인 획일성(기본값 반복) 신호'이지 AI 생성 여부 판별이 아니다(벤치마크 6~7차: 짧은 사람 사이트 오탐 14.8%, 긴 AI 페이지 98% 미탐).
export function verdict(s) {
  // 구간은 실제 사이트 측정으로 보정: 사람이 만든 사이트 13곳은 0~26점, 기본 디자인시스템·AI 도구 사이트 5곳은 42~66점
  if (s <= 25) return '획일적 기본값 신호가 적습니다';
  if (s <= 39) return '획일적 기본값 신호가 조금 있습니다';
  if (s <= 60) return '획일적 기본값 신호가 많습니다';
  return '획일적 기본값 신호가 매우 많습니다';
}

/**
 * 반복 진단 — 점수에는 넣지 않고 근거만 보여 준다(획일성의 "어디가 복붙처럼 반복되는가").
 * kind: class(같은 클래스 묶음) | structure(같은 태그·클래스 뼈대 연속 구간) | phrase(같은 문구 시작).
 * 반환: [{ kind, count, sample, lines }] — 반복 횟수 많은 순.
 */
export function repetition(code) {
  const out = [];
  const lineAt = (idx) => { let n = 1; for (let i = 0; i < idx; i++) if (code.charCodeAt(i) === 10) n++; return n; };
  // 1) 같은 class 값이 3번 이상(20자 이상 = 유틸리티 여러 개가 통째로 복사된 경우)
  const cls = new Map();
  const reC = /\bclass(?:Name)?\s*=\s*["']([^"'{}]{20,})["']/g;
  let m;
  while ((m = reC.exec(code))) {
    const k = m[1].trim().replace(/\s+/g, ' ');
    const e = cls.get(k) || { count: 0, lines: [] };
    e.count++; if (e.lines.length < 5) e.lines.push(lineAt(m.index));
    cls.set(k, e);
  }
  for (const [k, e] of cls) if (e.count >= 3) out.push({ kind: 'class', count: e.count, sample: k.slice(0, 90), lines: e.lines });
  // 2) 여는 태그 4개 연속(태그명+class)이 같은 뼈대로 3번 이상
  const tags = [];
  const reT = /<([a-z][a-z0-9]*)\b([^<>]*?)>/gi;
  while ((m = reT.exec(code))) {
    const c = /\bclass(?:Name)?\s*=\s*["']([^"']*)["']/.exec(m[2]);
    tags.push({ sig: m[1].toLowerCase() + (c ? '.' + c[1].trim().replace(/\s+/g, '.') : ''), idx: m.index });
  }
  const W = 4, win = new Map();
  for (let i = 0; i + W <= tags.length; i++) {
    const parts = tags.slice(i, i + W).map((t) => t.sig);
    if (parts.every((p) => !p.includes('.'))) continue; // class 없는 평범한 뼈대는 제외
    const k = parts.join('>');
    const e = win.get(k) || { starts: [] };
    e.starts.push(i); win.set(k, e);
  }
  for (const [k, e] of win) {
    // 겹치지 않는 반복만 센다(한 칸씩 밀린 같은 구간 제외)
    const s = []; for (const i of e.starts) if (!s.length || i - s[s.length - 1] >= W) s.push(i);
    if (s.length >= 3) out.push({ kind: 'structure', count: s.length, sample: k.slice(0, 90), lines: s.slice(0, 5).map((i) => lineAt(tags[i].idx)) });
  }
  // 3) 태그 사이 글자 중 3단어 이상인 것들이 같은 앞 두 단어로 시작하는 경우 3번 이상
  const ph = new Map();
  const reX = />([^<>{}]{8,120})</g;
  while ((m = reX.exec(code))) {
    const w = m[1].trim().split(/\s+/);
    if (w.length < 3) continue;
    const k = w.slice(0, 2).join(' ').toLowerCase();
    const e = ph.get(k) || { count: 0, lines: [] };
    e.count++; if (e.lines.length < 5) e.lines.push(lineAt(m.index));
    ph.set(k, e);
  }
  for (const [k, e] of ph) if (e.count >= 3) out.push({ kind: 'phrase', count: e.count, sample: k + ' …', lines: e.lines });
  return out.sort((a, b) => b.count - a.count).slice(0, 12);
}
