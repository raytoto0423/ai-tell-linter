# WebSight parquet에서 시드 고정으로 N개 추출: python -I websight-extract-Claude.py <parquet> <seed> <outdir> [N]
import sys, hashlib, os, json
import pyarrow.parquet as pq
src, seed, out = sys.argv[1:4]; n = int(sys.argv[4]) if len(sys.argv) > 4 else 400
h = lambda s: hashlib.sha256(s.encode('utf8')).hexdigest()
seen, items = set(), []
pf = pq.ParquetFile(src)
for g in range(pf.num_row_groups):
    for t in pf.read_row_group(g, columns=['text']).column('text').to_pylist():
        if not isinstance(t, str) or not t.strip(): continue
        i = h(t.strip().replace('\r\n', '\n'))
        if i in seen: continue
        seen.add(i); items.append((h(seed + i), i, t))
items.sort(); sel = items[:n]
os.makedirs(out, exist_ok=False)
idx = []
for k, (key, i, t) in enumerate(sel):
    f = 'wsight-%03d-%s.html' % (k, i[:8])
    open(os.path.join(out, f), 'w', encoding='utf8', newline='').write(t); idx.append(f)
json.dump({'seed': seed, 'source': os.path.basename(src), 'eligible': len(items), 'files': idx}, open(os.path.join(out, 'index.json'), 'w'), indent=1)
print(seed, 'eligible', len(items), 'saved', len(sel))
