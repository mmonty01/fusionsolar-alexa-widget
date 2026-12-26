'use strict';
/** Sparkline als PNG (reines JS, keine Dependencies) statt AVG/VectorGraphic:
 *  AVG-Kurven wurden live auf Echo Show 15 nicht gerendert (26.12.2026,
 *  Achsen da, Kurven leer). PNG per HTTPS-Endpunkt (Tesla-Lambda ?spark=...), weil APL Image
 *  data:-URIs nicht rendert (Simulator-Befund 26.12.2026). 600x56, Kurve + Flaeche + Gridlines. */
const zlib = require('zlib');
const CRC_T = Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(buf){let c=0xFFFFFFFF;for(const b of buf)c=CRC_T[(c^b)&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function chunk(type,data){const len=Buffer.alloc(4);len.writeUInt32BE(data.length);
  const td=Buffer.concat([Buffer.from(type),data]);const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len,td,crc]);}
function hexRgb(h){const m=/^#?([0-9a-f]{6})$/i.exec(h||'');const n=m?parseInt(m[1],16):0x9AA3B2;
  return [(n>>16)&255,(n>>8)&255,n&255];}
function sparkPngBuffer(values,colorHex){
  const W=600,H=56,px=new Uint8Array(W*H*4); // transparent
  const set=(x,y,r,g,b,a)=>{if(x<0||y<0||x>=W||y>=H)return;const i=(y*W+x)*4;
    const sa=a/255,da=px[i+3]/255,oa=sa+da*(1-sa);if(!oa)return;
    px[i]=(r*sa+px[i]*da*(1-sa))/oa;px[i+1]=(g*sa+px[i+1]*da*(1-sa))/oa;
    px[i+2]=(b*sa+px[i+2]*da*(1-sa))/oa;px[i+3]=oa*255;};
  // Gridlines oben/Mitte, Baseline unten staerker
  for(const [gy,a] of [[6,70],[28,50],[50,140]]) for(let x=0;x<W;x++) set(x,gy,154,163,178,a);
  const v=(values||[]).filter(x=>typeof x==='number'&&isFinite(x));
  const [r,g,b]=hexRgb(colorHex);
  if(v.length>=2){
    const min=Math.min(...v),max=Math.max(...v),span=(max-min)||1;
    const pts=v.map((x,i)=>[i*(W-8)/(v.length-1)+4, 50-(x-min)/span*44]);
    // Flaeche unter Kurve
    for(let x=0;x<W;x++){const t=x/(W-1)*(pts.length-1),i=Math.min(pts.length-2,Math.floor(t)),f=t-i;
      const y=pts[i][1]*(1-f)+pts[i+1][1]*f;
      for(let yy=Math.ceil(y);yy<50;yy++) set(x,yy,r,g,b,45);}
    // Kurve 3px, Catmull-Rom geglaettet
    const curve=[];
    for(let i=0;i<pts.length-1;i++){const p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(pts.length-1,i+2)];
      for(let s=0;s<80;s++){const t=s/80,t2=t*t,t3=t2*t;
        curve.push([0.5*((2*p1[0])+(-p0[0]+p2[0])*t+(2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2+(-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3),
                    0.5*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2+(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3)]);}}
    curve.push(pts[pts.length-1]);
    for(const [x,y] of curve) for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++)
      set(Math.round(x)+dx,Math.round(y)+dy,r,g,b,255);
    const [lx,ly]=pts[pts.length-1];
    for(let dy=-3;dy<=3;dy++) for(let dx=-3;dx<=3;dx++) if(dx*dx+dy*dy<=9) set(Math.round(lx)+dx,Math.round(ly)+dy,r,g,b,255);
  } else { for(let x=4;x<W-4;x++) for(let dy=-1;dy<=1;dy++) set(x,28+dy,r,g,b,255); }
  const raw=Buffer.alloc(H*(1+W*4));
  for(let y=0;y<H;y++){raw[y*(1+W*4)]=0;Buffer.from(px.buffer,y*W*4,W*4).copy(raw,y*(1+W*4)+1);}
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(W,0);ihdr.writeUInt32BE(H,4);
  ihdr[8]=8;ihdr[9]=6; // 8bit RGBA
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
  return png;
}
function sparkPngDataUri(values,colorHex){
  return 'data:image/png;base64,'+sparkPngBuffer(values,colorHex).toString('base64');
}
module.exports={sparkPngBuffer,sparkPngDataUri};
