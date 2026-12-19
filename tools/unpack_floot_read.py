import re, sys, os, hashlib, json, glob
out = sys.argv[1]
want = set(json.load(open(sys.argv[2])))
srcs = sys.argv[3:]
head = re.compile(r'^(\S+) — lines (\d+)-(\d+) of (\d+) \(version: \d+, sha256: ([0-9a-f]{64})\)$')
got, bad = {}, []
for src in srcs:
    lines = open(src, encoding='utf-8').read().split('\n')
    i = 0
    while i < len(lines):
        m = head.match(lines[i])
        if not m:
            i += 1; continue
        path, a, b, total, sha = m.group(1), int(m.group(2)), int(m.group(3)), int(m.group(4)), m.group(5)
        body = []
        i += 1
        while i < len(lines) and len(body) < (b - a + 1):
            lm = re.match(r'^\s*(\d+)\t(.*)$', lines[i])
            if lm and int(lm.group(1)) == a + len(body):
                body.append(lm.group(2)); i += 1
            else:
                break
        if b != total or len(body) != total:
            bad.append((path, 'partial', len(body), total)); continue
        text = '\n'.join(body)
        cands = [text, text + '\n']
        ok = [c for c in cands if hashlib.sha256(c.encode()).hexdigest() == sha]
        if not ok:
            bad.append((path, 'sha mismatch')); text_final = cands[1]
        else:
            text_final = ok[0]
        dest = os.path.join(out, path)
        os.makedirs(os.path.dirname(dest) or '.', exist_ok=True)
        open(dest, 'w', encoding='utf-8').write(text_final)
        got[path] = 'ok' if ok else 'unverified'
missing = sorted(want - set(got))
print('written', len(got), 'verified', sum(v == 'ok' for v in got.values()))
print('missing', missing)
print('bad', bad)
