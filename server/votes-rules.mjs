// 投票的规则：哪几票算同一处、哪些票计数、哪一处领先。只有计算，不碰网络和文件，时间由外面给。
// 没有“正式”这回事，一直在投票：票最多的那处显示得最清楚，被超过就换过去。标过的位置不会自己消失，只有投的人都改了、撤了才没有。
// 一票是 { id, t, who, net, at, why }，why 是标的人写的一句原因，可以没有，改投以后原来那句就不算了。at 是 [纬度, 经度] 或 [横, 纵, 哪张图]，'keep' 是“原来那样就好”，null 是撤票。每人对每个地点只有最后一票算数。
import { near, apart } from '../src/map/marks-text.mjs';
export const RULES = {
  sameNet: 3,                 // 同一个网络在一处最多计几票
  stand: 3, standNets: 2,     // 领先的那处有这么多票、来自这么多个网络，原来有位置的才换过去；原来没位置的，一票网页就立过去
  rush: 20, rushIn: 36e5, freeze: 1728e5, // 一处在一小时内新来这么多人，领先的退回到涌来以前，两天内不换
};

// 一个地点的票箱。票按先后一张张放进来，同样的票放两遍结果一样，所以作废几张以后重放就是新的结果
export class Box {
  constructor(R = RULES) { this.R = R; this.cands = new Map(); this.votes = new Map(); this.nets = new Map(); this.came = []; this.led = [{ t: -Infinity, id: null }]; this.frozen = 0; }
  put(v) {
    this.lead(v.t); const had = this.votes.get(v.who); let to = null;
    if (v.at === 'keep') to = 'keep';
    else if (v.at) { let best = Infinity; for (const c of this.cands.values()) if (near(c.at, v.at) && apart(c.at, v.at) < best) { best = apart(c.at, v.at); to = c.id; } if (to == null) { this.cands.set(v.id, { id: v.id, at: v.at }); to = v.id; } }
    if (to == null) this.votes.delete(v.who); else if (had) { had.to = to; had.why = v.why; } else { const g = this.nets.get(v.net) ?? this.nets.size + 1; this.nets.set(v.net, g); this.votes.set(v.who, { to, t: v.t, g, why: v.why }); this.crowd(v, g); }
    const used = new Set([...this.votes.values()].map(x => x.to)); for (const id of this.cands.keys()) if (!used.has(id)) this.cands.delete(id);
    this.lead(v.t); return to;
  }
  // 一小时里来了多少人。反复撤了又投的只算一个，同一个网络里多出来的本来就不计票，也不算，免得一个人就能把一处冻住
  crowd(v, g) { this.came = this.came.filter(x => v.t - x.t < this.R.rushIn && x.who !== v.who); if (this.came.filter(x => x.g === g).length < this.R.sameNet) this.came.push({ who: v.who, g, t: v.t }); if (this.came.length < this.R.rush) return; if (v.t >= this.frozen) this.led.push({ t: v.t, id: this.led.findLast(l => l.t < this.came[0].t).id }); this.frozen = v.t + this.R.freeze; }
  // 数票。同一个网络只计最早来的几票
  tally() { const per = new Map(), by = new Map(), out = { total: 0, keep: 0, by, counted: new Set() }; for (const [who, x] of [...this.votes].sort((a, b) => a[1].t - b[1].t)) { const n = per.get(x.g) || 0; if (n >= this.R.sameNet) continue; per.set(x.g, n + 1); out.total++; out.counted.add(who); if (x.to === 'keep') { out.keep++; continue; } const c = by.get(x.to) || { n: 0, nets: new Set(), why: [] }; c.n++; c.nets.add(x.g); if (x.why && c.why.length < 3 && !c.why.includes(x.why)) c.why.push(x.why); by.set(x.to, c); } return out; }
  // 领先的是哪一处。平票时不换，免得来回跳；“原来那样就好”和它一样多或更多，就没有领先的。冻住的时候不换，除非那一处已经没有了
  lead(now, s = this.tally()) { const n = id => s.by.get(id)?.n || 0, was = this.led.at(-1).id; let id = this.cands.has(was) ? was : null; if (now >= this.frozen) { for (const c of this.cands.keys()) if (n(c) > n(id)) id = c; if (n(id) <= s.keep) id = null; } if (id !== was) this.led.push({ t: now, id }); return id; }
  // 给网页看的：[总票数, 原来那样就好几票, 各处 [编号, 几票, ...位置]，票多的在前, 领先的编号或 null, 够不够立模型, { 编号: [原因，最早的在前，最多三句] }]
  view(now) { const s = this.tally(), id = this.lead(now, s), c = s.by.get(id); return [s.total, s.keep, [...this.cands.values()].map(c => [c.id, s.by.get(c.id)?.n || 0, ...c.at]).sort((a, b) => (b[0] === id) - (a[0] === id) || b[1] - a[1] || a[0] - b[0]).slice(0, 60), id, !!c && c.n >= this.R.stand && c.nets.size >= this.R.standNets, Object.fromEntries([...s.by].filter(([, c]) => c.why.length).map(([id, c]) => [id, c.why]))]; }
}
