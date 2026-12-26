// 右下角的聊天按钮。只有按钮先出现，点开才去下载聊天框（chat-box.mjs）、才连上聊天室；收起以后还连着，有新消息按钮上亮一个点。
// 位置和样子都在 chat.css，不写进各页自己的样式里。服务端见 docs/聊天.md。
import { el, btn, icon, tr, say } from './shell.mjs';
const KEY = 'pgr-map-chat';
export async function chat(page) {
  await new Promise(done => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'shared/chat.css'; l.onload = done; l.onerror = done; document.head.append(l); });
  const root = el('div', ''), dot = el('i', 'dot'), open = btn('chat-open', '聊天', () => toggle(), icon('chat-circle-dots'), dot); root.id = 'chat'; root.dataset.page = page; dot.hidden = true; let box = null, loading = null, on = false;
  const draw = () => { root.classList.toggle('on', on); open.setAttribute('aria-expanded', on); if (on) { dot.hidden = true; open.title = tr('聊天'); open.setAttribute('aria-label', open.title); } };
  async function toggle(v = !on, quiet = false) { on = v; draw(); try { sessionStorage.setItem(KEY, on ? '1' : ''); } catch { /* 换一页就要重新点开 */ }
    if (on && !box) { loading ||= import('./chat-box.mjs'); try { const m = await loading; box ||= m.make(root, { close() { toggle(false); open.focus(); }, news() { if (!on) { dot.hidden = false; open.title = tr('聊天，有新消息'); open.setAttribute('aria-label', open.title); } } }); } catch (e) { console.error(e); loading = null; on = false; draw(); return say('聊天没打开，再点一次试试'); } }
    box?.show(on, quiet); }
  root.append(open); document.body.append(root); let was = ''; try { was = sessionStorage.getItem(KEY); } catch { /* 同上 */ } if (was) toggle(true, true); // 换一页，原来开着的接着开
}
