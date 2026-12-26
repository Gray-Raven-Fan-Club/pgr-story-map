# 服务器上的那一半，deploy-site.mjs 用 ssh 送过来运行，不用留在服务器上。文件按内容存一份，每一版都是硬链接，不多占地方。
import hashlib, json, os, shutil, subprocess, sys, tarfile
AT = '/opt/1panel/www/sites/atlas.050818.xyz'; STORE, RELS = AT + '/store', AT + '/releases'; KEEP = 5
did, *rest = sys.argv[1:]
def link(name): p = f'{AT}/{name}'; return os.path.basename(os.readlink(p)) if os.path.islink(p) else ''
def point(name, to):
    t = f'{AT}/{name}.new'
    if os.path.lexists(t): os.remove(t)
    os.symlink('releases/' + to, t); os.replace(t, f'{AT}/{name}')
def look(url):  # 绕过 Cloudflare，直接问本机的 openresty
    r = subprocess.run(['curl', '-sS', '-m', '10', '-o', '/dev/null', '-w', '%{http_code}', '--resolve', 'atlas.050818.xyz:443:127.0.0.1', 'https://atlas.050818.xyz' + url], capture_output=True, text=True)
    return r.stdout == '200' or print('打不开', url, r.stdout, r.stderr.strip()) is not None
def swap(to):
    if not os.path.isdir(f'{RELS}/{to}'): sys.exit('没有这个版本')
    was, last = link('now'), link('last')
    if was == to: return print('现在就是', to)
    if was: point('last', was)
    point('now', to)
    if os.path.exists('/opt/1panel/www/conf.d/atlas.050818.xyz.conf') and not all([look(u) for u in ['/', '/map/', '/en/map/', '/map/map.bundle.js', '/data/story.json']]):
        if was: point('now', was); last and point('last', last); sys.exit('新版打不开，退回了 ' + was)
        sys.exit('打不开')
    print('换好了：' + to + ('，上一版 ' + was if was else ''))
rels = sorted(os.listdir(RELS)) if os.path.isdir(RELS) else []
if did == 'need':
    have = {f for d in (os.listdir(STORE) if os.path.isdir(STORE) else []) for f in os.listdir(f'{STORE}/{d}')}
    print(json.dumps([h for h in json.load(sys.stdin) if h not in have]))
elif did == 'add':
    T = tarfile.open(fileobj=sys.stdin.buffer, mode='r|')
    for h in T:
        n = os.path.basename(h.name); s = n.split('.')[0]
        if h.isdir(): continue
        if not h.isfile() or len(s) != 64 or set(s) - set('0123456789abcdef'): sys.exit('传来的文件不对 ' + h.name)
        d = f'{STORE}/{n[:2]}'; os.makedirs(d, exist_ok=True); b = T.extractfile(h).read()
        if not n.endswith('.gz') and hashlib.sha256(b).hexdigest() != s: sys.exit('传坏了 ' + n)
        with open(f'{d}/{n}.new', 'wb') as f: f.write(b)
        os.chmod(f'{d}/{n}.new', 0o644); os.replace(f'{d}/{n}.new', f'{d}/{n}')
elif did == 'make':
    to = rest[0]; t = f'{RELS}/{to}.new'; shutil.rmtree(t, ignore_errors=True); os.makedirs(t)
    for p, h in json.load(sys.stdin):
        q = os.path.normpath(f'{t}/{p}')
        if not q.startswith(t + '/'): sys.exit('路径不对 ' + p)
        os.makedirs(os.path.dirname(q), exist_ok=True); s = f'{STORE}/{h[:2]}/{h}'; os.link(s, q)
        if os.path.exists(s + '.gz'): os.link(s + '.gz', q + '.gz')
    shutil.rmtree(f'{RELS}/{to}', ignore_errors=True) if to != link('now') else sys.exit('现在用的就是这一版')
    os.rename(t, f'{RELS}/{to}'); swap(to)
    keep = {link('now'), link('last'), *sorted(os.listdir(RELS))[-KEEP:]}
    for r in os.listdir(RELS): r in keep or shutil.rmtree(f'{RELS}/{r}')
    for d in os.listdir(STORE):
        for f in os.listdir(f'{STORE}/{d}'): p = f'{STORE}/{d}/{f}'; os.stat(p).st_nlink > 1 or os.remove(p)
elif did == 'use': swap(rest[0] if rest and rest[0] else sys.exit('写上版本'))
elif did == 'back': swap(link('last') or sys.exit('没有上一版'))
elif did == 'look':
    print('在用', link('now'), '，上一版', link('last')); print('有这些版本：', *rels); subprocess.run(['du', '-sh', AT])
