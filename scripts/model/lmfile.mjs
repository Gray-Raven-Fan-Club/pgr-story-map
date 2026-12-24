// 读旧 .lm；把点整理成新格式用的 16 字节一个点（无损，只有贴图坐标从小数变成整数）
import fs from 'node:fs';
export const readLm=f=>{const b=fs.readFileSync(f),ab=b.buffer.slice(b.byteOffset,b.byteOffset+b.length),l=new DataView(ab).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,4,l)));let o=4+l;
 const pos=new Int16Array(ab.slice(o,o+=h.n*8)),uv=new Float32Array(ab.slice(o,o+=h.n*8)),lit=h.lit?new Uint8Array(ab.slice(o,o+=h.n*4)):null,ix=Uint32Array.from(h.wide?new Uint32Array(ab.slice(o,o+h.i*4)):new Uint16Array(ab.slice(o,o+h.i*2)));return{h,pos,uv,lit,ix,bytes:b.length}};
// 贴图坐标分四档量程，档号放在层号的高两位：小图块精度 0.008 像素，重复几十上百次的大面也不会溢出
export const UVK=[2,16,256,8192];
export const packVerts=({h,pos,uv,lit})=>{if(h.layers>64)throw Error('贴图超过 64 层，层号放不下');const n=h.n,buf=new ArrayBuffer(n*16),s=new Int16Array(buf),u=new Uint16Array(buf),c=new Uint8Array(buf);let worst=0;
 for(let i=0;i<n;i++){const a=uv[i*2],b=uv[i*2+1],m=Math.max(a,b);if(Math.min(a,b)<0||m>UVK[3])throw Error('贴图坐标超出范围 '+a+','+b);const k=m<=2?0:m<=16?1:m<=256?2:3,w=pos[i*4+3]&65535;s[i*8]=pos[i*4];s[i*8+1]=pos[i*4+1];s[i*8+2]=pos[i*4+2];u[i*8+3]=(k<<14)|w;u[i*8+4]=Math.round(a/UVK[k]*65535);u[i*8+5]=Math.round(b/UVK[k]*65535);if(lit)c.set(lit.subarray(i*4,i*4+4),i*16+12);if(!k)worst=Math.max(worst,Math.abs(u[i*8+4]/65535*2-a))}
 return{verts:new Uint8Array(buf),worst}};
// 合并完全相同的点
export const weld=(verts,ix)=>{const q=new BigUint64Array(verts.buffer,verts.byteOffset,verts.length/8),n=verts.length/16,map=new Map(),re=new Uint32Array(n),keep=[];for(let i=0;i<n;i++){const k=q[i*2]+'|'+q[i*2+1];let j=map.get(k);if(j==null){j=keep.length;map.set(k,j);keep.push(i)}re[i]=j}const out=new Uint8Array(keep.length*16);keep.forEach((i,j)=>out.set(verts.subarray(i*16,i*16+16),j*16));return{verts:out,ix:ix.map(i=>re[i])}};
// 去掉没用到的点，并按压缩效果重排
export const reorder=(ME,verts,ix,opt=true)=>{const I=ix.slice(),[re,n]=ME.reorderMesh(I,true,opt),out=new Uint8Array(n*16);for(let i=0;i<re.length;i++)if(re[i]!==0xffffffff)out.set(verts.subarray(i*16,i*16+16),re[i]*16);return{verts:out,ix:I,n}};
