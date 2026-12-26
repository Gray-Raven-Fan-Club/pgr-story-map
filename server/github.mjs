// 和 GitHub 打交道：读现在的模型和数据，用 GitHub App 开 PR。密钥只在服务器的 app.json 里，令牌一小时失效。
import fs from 'node:fs';
import crypto from 'node:crypto';
const API = process.env.GH_API || 'https://api.github.com', RAW = process.env.GH_RAW || 'https://raw.githubusercontent.com', WEB = process.env.GH_WEB || 'https://github.com', FILE = process.env.APP_FILE || '/secret/app.json';
import { REPO as NAME } from '../scripts/names.mjs';
export const REPO = process.env.REPO || NAME, sha256 = b => crypto.createHash('sha256').update(b).digest('hex');
export const app = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return null; } }; // 每次现读，接上 App 以后不用重启
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
async function call(path, { token, method = 'GET', body } = {}) {
  const r = await fetch(API + path, { method, signal: AbortSignal.timeout(60000), headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'pgr-story-map-upload', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(`GitHub 回了 ${r.status}：${j.message || ''}（${method} ${path.split('?')[0]}）`), { status: r.status }); return j;
}
let kept = null;
async function token() {
  if (kept && kept.until > Date.now()) return kept.token; const a = app(); if (!a) throw Error('还没接上 GitHub App');
  const now = Math.floor(Date.now() / 1000), head = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iat: now - 60, exp: now + 540, iss: String(a.id) }), jwt = head + '.' + crypto.sign('RSA-SHA256', Buffer.from(head), a.pem).toString('base64url');
  const { id } = await call(`/repos/${REPO}/installation`, { token: jwt }).catch(e => { throw e.status === 404 ? Error('GitHub App 还没装到仓库上') : e; });
  const t = await call(`/app/installations/${id}/access_tokens`, { token: jwt, method: 'POST', body: { repositories: [REPO.split('/')[1]], permissions: { contents: 'write', pull_requests: 'write' } } }); kept = { token: t.token, until: Date.now() + 50 * 6e4 }; return kept.token;
}
let head = null;
export async function main(fresh) { if (!fresh && head && head.until > Date.now()) return head.sha; const j = await call(`/repos/${REPO}/git/ref/heads/main`, { token: app() ? await token().catch(() => undefined) : undefined }); head = { sha: j.object.sha, until: Date.now() + 12e4 }; return head.sha; }
// 某次提交里的一个文件，没有就返回 null
export async function file(sha, path) { const r = await fetch(`${RAW}/${REPO}/${sha}/${path}`, { signal: AbortSignal.timeout(60000) }); if (r.status === 404) return null; if (!r.ok) throw Error(`从 GitHub 读 ${path} 时回了 ${r.status}`); return Buffer.from(await r.arrayBuffer()); }
export async function data(sha) { const [earth, other, boards] = await Promise.all(['earth', 'other', 'boards'].map(async n => { const b = await file(sha, `public/data/${n}.json`); if (!b) throw Error(`仓库里没有 ${n}.json`); return b; })); return { earth, other, boards }; }
// 建分支、开 PR。files 是 [路径, 内容]。中途断过再来一次，也只会有一个 PR。
export async function pull({ base, branch, title, message, body, files }) {
  const t = await token(), at = `/repos/${REPO}`, post = (p, body, method = 'POST') => call(at + p, { token: t, method, body }), owner = REPO.split('/')[0], had = await call(`${at}/pulls?state=all&head=${owner}:${branch}`, { token: t }); if (had[0]) return had[0].html_url;
  const { tree } = await call(`${at}/git/commits/${base}`, { token: t }), rows = []; for (const [path, b] of files) rows.push({ path, mode: '100644', type: 'blob', sha: (await post('/git/blobs', { content: b.toString('base64'), encoding: 'base64' })).sha });
  const next = await post('/git/trees', { base_tree: tree.sha, tree: rows }), c = await post('/git/commits', { message, tree: next.sha, parents: [base] });
  await post('/git/refs', { ref: 'refs/heads/' + branch, sha: c.sha }).catch(e => { if (e.status !== 422) throw e; return post('/git/refs/heads/' + branch, { sha: c.sha, force: true }, 'PATCH'); });
  return (await post('/pulls', { title, head: branch, base: 'main', body: body(c.sha), maintainer_can_modify: true })).html_url;
}
// 待审页的登录：只问 GitHub “你是谁”，拿到编号就把令牌丢掉
export const askWho = (state, back) => `${WEB}/login/oauth/authorize?${new URLSearchParams({ client_id: app().client_id, redirect_uri: back, state, allow_signup: 'false' })}`;
export async function whoIs(code, back) { const a = app(), r = await fetch(`${WEB}/login/oauth/access_token`, { method: 'POST', signal: AbortSignal.timeout(30000), headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify({ client_id: a.client_id, client_secret: a.client_secret, code, redirect_uri: back }) }), j = await r.json(); if (!j.access_token) throw Error('GitHub 没有认这次登录'); const u = await call('/user', { token: j.access_token }); return String(u.id); }
