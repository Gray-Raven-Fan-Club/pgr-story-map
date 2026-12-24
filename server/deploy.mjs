// node server/deploy.mjs   把已经提交的收件程序发到服务器，重新做镜像并换上。待审的东西和密钥不动。
// 服务器地址用 ~/.ssh/config 里的名字，默认 pgr-server，换别的写环境变量 PGR_DEPLOY_HOST。
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), host = process.env.PGR_DEPLOY_HOST || 'pgr-server', at = process.env.PGR_UPLOAD_ROOT || '/srv/pgr-map-upload', PARTS = ['server', 'scripts', 'src/shared/where.mjs'];
if (execFileSync('git', ['status', '--porcelain', '--', ...PARTS], { cwd: root, encoding: 'utf8' }).trim()) { console.error('收件程序还有没提交的改动，先提交'); process.exit(1); }
const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const far = `set -e; test -d ${at} || { sudo -n mkdir -p ${at}; sudo -n chown "$(id -u):$(id -g)" ${at}; }; cd ${at}; mkdir -p state jobs secret code; chmod 700 state secret; chmod 755 jobs; rm -rf code/${sha}; mkdir code/${sha}; tar x -C code/${sha}; cd code/${sha}; sudo -n docker compose -f server/compose.yml up -d --build --remove-orphans 2>&1 | tail -15; for i in 1 2 3 4 5 6 7 8 9 10; do curl -fsS http://127.0.0.1:8788/ok && break; sleep 1; done; echo; sudo -n docker compose -f server/compose.yml ps`;
const pack = spawn('git', ['archive', '--format=tar', 'HEAD', ...PARTS], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] }), send = spawn('ssh', ['-o', 'BatchMode=yes', host, far], { stdio: ['pipe', 'inherit', 'inherit'] }); pack.stdout.pipe(send.stdin); send.on('exit', c => process.exit(c ?? 1));
