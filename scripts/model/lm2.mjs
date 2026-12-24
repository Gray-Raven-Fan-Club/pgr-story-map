// node lm2.mjs <输入目录> <输出目录> [id…]
// 把旧的 .lm + .webp + .n.webp 转成两档：
//   <id>.lm2   精细版几何：点、层号、遮蔽、光影逐字节不变，贴图坐标改成 16 位整数；meshopt 压缩（编码版本 1）
//   <id>.far   远处用的小模型：几千个面 + 32 格小贴图 + 影子轮廓，一个文件装完
//   index.json 每座的大小、误差和内容指纹；网页按它决定什么时候换精细版
// 贴图 webp 不改，只在输入输出目录不同时复制一份。
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {createRequire} from 'node:module';import {pathToFileURL,fileURLToPath} from 'node:url';
import {readLm,packVerts,weld,reorder,UVK} from './lmfile.mjs';
const req=createRequire(import.meta.url),{MeshoptEncoder:ME,MeshoptDecoder:MD,MeshoptSimplifier:MS}=await import(pathToFileURL(req.resolve('meshoptimizer')).href),sharp=req('sharp');await Promise.all([ME.ready,MD.ready,MS.ready]);
const FAR={tris:+process.env.FAR_TRIS||3000,err:.025,cell:32,ncell:16};
const box=(d,W,x,y,c,to)=>{const k=c/to;if(k%1)throw Error(`贴图格 ${c} 不能整除成 ${to}`);const o=Buffer.alloc(to*to*4);for(let Y=0;Y<to;Y++)for(let X=0;X<to;X++)for(let e=0;e<4;e++){let v=0;for(let a=0;a<k;a++)for(let b=0;b<k;b++)v+=d[((y+Y*k+a)*W+x+X*k+b)*4+e];o[(Y*to+X)*4+e]=Math.round(v/k/k)}return o};
// 小贴图取平均，和显卡自己缩小时算的一样，所以换档时颜色不会跳
const tiny=async(f,from,to,n)=>{const {data,info}=await sharp(f).ensureAlpha().raw().toBuffer({resolveWithObject:true}),H=Math.max(1,Math.ceil(n/8))*to,out=Buffer.alloc(8*to*H*4);for(let i=0;i<n;i++){const c=box(data,info.width,i%8*from,(i>>3)*from,from,to);for(let y=0;y<to;y++)c.copy(out,(((i>>3)*to+y)*8*to+i%8*to)*4,y*to*4,(y+1)*to*4)}return sharp(out,{raw:{width:8*to,height:H,channels:4}}).webp({quality:92,alphaQuality:100,exact:true,effort:6}).toBuffer()};
// 影子轮廓：和 engine.mjs 的 foot 同一算法，用精细版算好存下，换档时影子不动
const foot=(pos,k,ix)=>{const n=64,at=v=>(v*k/2.7+.5)*n;let a=new Float32Array(n*n);for(let i=0;i<ix.length;i+=3){const p=ix[i]*4,q=ix[i+1]*4,r=ix[i+2]*4;if(Math.min(pos[p+1],pos[q+1],pos[r+1])*k>.07)continue;for(let s=0;s<6;s++){const u=[.33,.6,.2,.2,.05,.48][s],v=[.33,.2,.6,.2,.48,.05][s],w=1-u-v,x=at(pos[p]*u+pos[q]*v+pos[r]*w)|0,y=at(pos[p+2]*u+pos[q+2]*v+pos[r+2]*w)|0;if(x>=0&&y>=0&&x<n&&y<n)a[y*n+x]=1}}
 for(let t=0;t<3;t++)for(const[dx,dy]of[[1,0],[0,1]]){const b=a.slice();for(let y=0;y<n;y++)for(let x=0;x<n;x++){let s=0;for(let e=-1;e<2;e++){const X=x+e*dx,Y=y+e*dy;if(X>=0&&Y>=0&&X<n&&Y<n)s+=b[Y*n+X]}a[y*n+x]=s/3}}return Buffer.from(Uint8Array.from(a,v=>v*255))};
// 远处版只画几十个像素，数值取粗一点再合并点，文件小三成
const coarse=(verts,ix)=>{const o=verts.slice(),s=new Int16Array(o.buffer),u=new Uint16Array(o.buffer),r=(v,k,m)=>Math.min(m,Math.round(v/k)*k);for(let i=0;i<o.length/16;i++){for(let a=0;a<3;a++)s[i*8+a]=r(s[i*8+a],16,32752);u[i*8+3]=(u[i*8+3]&0xff00)|r(u[i*8+3]&255,8,248);for(let a=4;a<6;a++)u[i*8+a]=r(u[i*8+a],256,65280);for(let a=12;a<16;a++)o[i*16+a]=r(o[i*16+a],4,252)}const w=weld(o,ix),J=[];for(let k=0;k<w.ix.length;k+=3){const[a,b,c]=w.ix.subarray(k,k+3);if(a!==b&&b!==c&&a!==c)J.push(a,b,c)}return{verts:w.verts,ix:Uint32Array.from(J)}};
const file=(head,parts)=>{let o=0;const body=[];head.parts={};for(const[k,b]of Object.entries(parts)){head.parts[k]=[o,b.length];const p=(4-b.length%4)%4;body.push(b,Buffer.alloc(p));o+=b.length+p}const j=Buffer.from(JSON.stringify(head)),q=Buffer.alloc((4-j.length%4)%4,32),h=Buffer.alloc(8);h.write('LM2 ',0,'latin1');h.writeUInt32LE(j.length+q.length,4);return Buffer.concat([h,j,q,...body])};
const S=[['p',0,8],['c',8,4],['l',12,4]]; // 位置+层号+遮蔽、贴图坐标、光影
const geo=(verts,ix,lit)=>{const a=reorder(ME,verts,ix),z=a.n<65536?2:4,I=z===2?new Uint8Array(Uint16Array.from(a.ix).buffer):new Uint8Array(a.ix.buffer),parts={};for(const[k,at,w]of S){if(k==='l'&&!lit)continue;const b=new Uint8Array(a.n*w);for(let i=0;i<a.n;i++)b.set(a.verts.subarray(i*16+at,i*16+at+w),i*w);const v=ME.encodeGltfBuffer(b,a.n,w,'ATTRIBUTES',1),o=new Uint8Array(b.length);MD.decodeGltfBuffer(o,a.n,w,v,'ATTRIBUTES');if(Buffer.compare(o,b))throw Error('解出来和原来不一样');parts[k]=Buffer.from(v)}
 parts.x=Buffer.from(ME.encodeGltfBuffer(I,a.ix.length,z,'TRIANGLES',1));return{n:a.n,i:a.ix.length,wide:z===4,parts,size:Object.values(parts).reduce((a,b)=>a+b.length,0)}};
export function shrink(m,verts,ix,want=FAR.tris,maxErr=FAR.err){const n=verts.length/16,s=new Int16Array(verts.buffer,verts.byteOffset),u=new Uint16Array(verts.buffer,verts.byteOffset),K=m.h.scale/32767,P=new Float32Array(n*3),A=new Float32Array(n*7),layer=i=>(u[i*8+3]>>8)&63;
 for(let i=0;i<n;i++){for(let a=0;a<3;a++)P[i*3+a]=s[i*8+a]*K;const k=UVK[u[i*8+3]>>14]/65535;A[i*7]=u[i*8+4]*k;A[i*7+1]=u[i*8+5]*k;A[i*7+2]=(u[i*8+3]&255)/255;for(let a=0;a<4;a++)A[i*7+3+a]=verts[i*16+12+a]/255}
 // 不同贴图层的接缝只许沿着缝收，不许跨过去
 const re=MS.generatePositionRemap(P,3),lay=new Int16Array(n).fill(-1),lock=new Uint8Array(n),mix=new Uint8Array(n);for(let i=0;i<n;i++){const r=re[i];if(lay[r]<0)lay[r]=layer(i);else if(lay[r]!==layer(i))mix[r]=1}for(let i=0;i<n;i++)if(mix[re[i]])lock[i]=2;
 const W=[.02,.02,.1,.25,.25,.25,.25];let [I,e]=MS.simplifyWithAttributes(ix,P,3,A,7,W,lock,want*3,maxErr,['Permissive','Prune']);let rough=0;
 if(I.length>want*3*3.6){rough=1;// 碎片太多收不下去：按层分开粗收
  const G=new Map();for(let k=0;k<ix.length;k+=3){const l=layer(ix[k]);(G.get(l)||G.set(l,[]).get(l)).push(ix[k],ix[k+1],ix[k+2])}const f=want*3/ix.length,o=[];for(const g of G.values()){const g0=Uint32Array.from(g);const t=Math.min(g.length,Math.max(12,Math.floor(g.length*f/3)*3));const[x,ee]=MS.simplifySloppy(g0,P,3,null,t,maxErr*1.5);e=Math.max(e,ee);for(const v of x)o.push(v)}I=Uint32Array.from(o)}
 // 收完后角上层号不一致的面：先找同一位置、同一层的原有点，没有才复制一个改层号
 const at=new Map();for(let i=0;i<n;i++){const k=re[i]*64+layer(i);if(!at.has(k))at.set(k,i)}
 let V=verts,add=[];const J=I.slice();for(let k=0;k<J.length;k+=3)for(let c=1;c<3;c++)if(layer(J[k+c])!==layer(J[k])){const same=at.get(re[J[k+c]]*64+layer(J[k]));if(same!=null){J[k+c]=same;continue}const b=Buffer.from(verts.subarray(J[k+c]*16,J[k+c]*16+16)),w=u[J[k+c]*8+3];b.writeUInt16LE((w&0xc0ff)|(layer(J[k])<<8),6);J[k+c]=n+add.length;add.push(b)}if(add.length)V=new Uint8Array(Buffer.concat([verts,...add]));
 return{verts:V,ix:J,err:e,fixed:add.length,rough}}
if(process.argv[1]?.endsWith('lm2.mjs')){const [IN,OUT,...ids]=process.argv.slice(2);fs.mkdirSync(OUT,{recursive:true});const F=path.join(OUT,'index.json'),index=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{v:2,lm:{}};let sum=[0,0,0,0];
 for(const id of ids.length?ids:fs.readdirSync(IN).filter(f=>f.endsWith('.lm')).map(f=>f.slice(0,-3))){const t0=performance.now(),A=e=>path.join(IN,id+e),m=readLm(A('.lm')),{h}=m,p=packVerts(m),w=weld(p.verts,m.ix),g=geo(w.verts,w.ix,h.lit),{n,i,wide,...keep}=h,head={...keep,uvk:UVK};
  const near=file({...head,n:g.n,i:g.i,wide:g.wide},g.parts);
  const s=shrink(m,w.verts,w.ix),co=coarse(s.verts,s.ix),q=geo(co.verts,co.ix,h.lit),c=Math.min(FAR.cell,h.cell),nc=Math.min(FAR.ncell,h.ncell||0),parts={...q.parts,t:await tiny(A('.webp'),h.cell,c,h.layers)};if(h.lit)parts.b=await tiny(A('.n.webp'),h.ncell,nc,h.layers);parts.f=foot(m.pos,h.scale/32767,m.ix);
  const far=file({...head,cell:c,...(h.lit?{ncell:nc}:{}),n:q.n,i:q.i,wide:q.wide,err:+s.err.toFixed(4)},parts);
  for(const[e,b]of[['.lm2',near],['.far',far]])fs.writeFileSync(path.join(OUT,id+e),b);let tex=0;for(const e of['.webp','.n.webp'])if(fs.existsSync(A(e))){tex+=fs.statSync(A(e)).size;if(path.resolve(IN)!==path.resolve(OUT))fs.copyFileSync(A(e),path.join(OUT,id+e))}
  index.lm[id]={far:far.length,near:near.length,tex,tris:h.i/3,farTris:q.i/3,err:+s.err.toFixed(4),layers:h.layers,key:crypto.createHash('sha256').update(near).update(far).update(fs.readFileSync(A('.webp'))).update(h.lit?fs.readFileSync(A('.n.webp')):'').digest('hex').slice(0,8)};
  sum[0]+=m.bytes;sum[1]+=near.length;sum[2]+=far.length;sum[3]+=tex;console.log(id,`${m.bytes>>10}→${near.length>>10} KB，远 ${far.length>>10} KB（几何${q.size>>10} 贴图${parts.t.length+(parts.b?.length||0)>>10}），面 ${h.i/3}→${q.i/3}，误差 ${s.err.toFixed(4)}${s.rough?' 粗收':''} 改层${s.fixed}，${Math.round(performance.now()-t0)}ms`)}
 fs.writeFileSync(F,JSON.stringify(index));console.log('合计 MB',sum.map(v=>(v/1048576).toFixed(1)).join(' / '),'（旧几何 / 精细版 / 远处版 / 贴图）')}
