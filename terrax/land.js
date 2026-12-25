// ---- turns the raw data into facts and painted textures, one per layer ----
import {cv,blur} from "./data.js";
export const N=257,T=2048,M=512;
const cl=(v,a=0,b=1)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t, ss=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)};
export const hash=(x,y)=>{let h=(x*374761393+y*668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
export function noise(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)}
export const fbm=(x,y,o=4)=>{let s=0,a=.5;for(let k=0;k<o;k++){s+=a*noise(x,y);x=x*2.03+11;y=y*2.03+7;a*=.5}return s/(1-2*a*.5+1e-9)};
export function sample(H,u,v){const x=cl(u)*(N-1),y=cl(v)*(N-1),i=Math.min(N-2,x|0),j=Math.min(N-2,y|0),f=x-i,g=y-j,o=j*N+i;return mix(mix(H[o],H[o+1],f),mix(H[o+N],H[o+N+1],f),g)}
function trace(g,f,s,close){g.beginPath();for(const r of f.g){r.forEach((p,i)=>i?g.lineTo(p[0]*s,p[1]*s):g.moveTo(p[0]*s,p[1]*s));if(close)g.closePath()}}
const MAJOR={motorway:3.4,trunk:3,primary:2.7,secondary:2.3,tertiary:2,minor:1.5,service:.9,track:.8,raceway:1.2};
const isPath=f=>/path|track|footway|pedestrian/.test(f.p.class), isRail=f=>/rail|transit/.test(f.p.class);

export function analyse(D){const {H,sat,F,km}=D,A={};
 let lo=1e9,hi=-1e9,hiAt=0;for(let i=0;i<H.length;i++){if(H[i]<lo)lo=H[i];if(H[i]>hi){hi=H[i];hiAt=i}}A.lo=lo;A.hi=hi;A.peak=[(hiAt%N)/(N-1),(hiAt/N|0)/(N-1)];
 const by=l=>F.filter(f=>f.l==l);A.water=by("water").filter(f=>f.t==3&&f.p.intermittent!=1||f.t==3);A.ways=by("waterway").filter(f=>f.t==2);
 {const oc=A.water.filter(f=>f.p.class=="ocean"),c=cv(N),g=c.getContext("2d",{willReadFrequently:true});g.fillStyle="#fff";for(const f of oc){trace(g,f,N,1);g.fill("evenodd")}const d=g.getImageData(0,0,N,N).data,wet=new Uint8Array(N*N);let nw=0;for(let i=0;i<N*N;i++)if(d[i*4+3]>127){wet[i]=1;nw++}A.sea=nw/(N*N)>.01;
  if(A.sea){ // distance from shore, then a gentle made-up sea floor (depths near the coast aren't in the height data)
   const D1=new Float32Array(N*N).fill(1e6),q=km*1000/(N-1);for(let i=0;i<N*N;i++)if(!wet[i])D1[i]=0;for(const s of [1,-1])for(let k=0;k<N*N;k++){const i=s>0?k:N*N-1-k,x=i%N,y=i/N|0;for(const [a,b,w] of [[-s,0,1],[0,-s,1],[-s,-s,1.414],[s,-s,1.414]]){const X=x+a,Y=y+b;if(X>=0&&Y>=0&&X<N&&Y<N)D1[i]=Math.min(D1[i],D1[Y*N+X]+w)}}
   for(let i=0;i<N*N;i++)H[i]=wet[i]?-(.4+Math.min(D1[i]*q*.05,km*28)*(.6+.8*fbm(i%N/22,(i/N|0)/22,3))):Math.max(H[i],.5)}
  lo=1e9;for(const h of H)lo=Math.min(lo,h);A.lo=lo;
  // for the floating layers, leave out rocks too small to hold together
  D.HU=H;if(A.sea){const U=H.slice(),seen=new Uint8Array(N*N);for(let k=0;k<N*N;k++){if(seen[k]||U[k]<=0)continue;const q=[k];seen[k]=1;for(let i=0;i<q.length;i++){const x=q[i]%N,y=q[i]/N|0;for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a,Y=y+b,o=Y*N+X;if(X>=0&&Y>=0&&X<N&&Y<N&&!seen[o]&&U[o]>0){seen[o]=1;q.push(o)}}}if(q.length<N*N*.006)for(const o of q)U[o]=-1}D.HU=U;
   let sx=0,sy=0,sn=0;for(let k=0;k<N*N;k++)if(U[k]>0){sx+=k%N;sy+=k/N|0;sn++}A.mid=[sx/sn/(N-1),sy/sn/(N-1)]}}
 A.roads=by("transportation").filter(f=>f.t==2&&!isPath(f)&&!isRail(f)&&MAJOR[f.p.class]);A.paths=by("transportation").filter(f=>f.t==2&&isPath(f));A.rail=by("transportation").filter(f=>f.t==2&&isRail(f));
 A.bld=by("building").filter(f=>f.t==3);if(D.B&&D.B.length>=A.bld.length)A.bld=D.B;
 A.wood=[...by("landcover"),...by("landuse")].filter(f=>f.t==3&&/wood|forest/.test(f.p.class));
 // masks at M x M
 const mask=(fs,fn)=>{const c=cv(M),g=c.getContext("2d",{willReadFrequently:true});g.fillStyle=g.strokeStyle="#fff";g.lineCap="round";fn(g,fs);const d=g.getImageData(0,0,M,M).data,m=new Uint8Array(M*M);for(let i=0;i<m.length;i++)m[i]=d[i*4+3];return m};
 const fill=(g,fs)=>{for(const f of fs){trace(g,f,M,1);g.fill("evenodd")}};
 const mWater=mask(A.water,fill),mWood=mask(A.wood,fill),mA=mask(A.bld,fill),mB=mask(A.bld,(g,fs)=>{fill(g,fs);g.lineWidth=2;for(const f of fs){trace(g,f,M,1);g.stroke()}});
 const mpp=km*1000/M,mR=mask(A.roads,(g,fs)=>{for(const f of fs){g.lineWidth=Math.max(1,(MAJOR[f.p.class]*2.6+1.5)/mpp);trace(g,f,M);g.stroke()}});
 if(A.sea)for(let j=0;j<M;j++)for(let i=0;i<M;i++)if(sample(H,(i+.5)/M,(j+.5)/M)<-.5&&!mWood[j*M+i])mWater[j*M+i]=Math.max(mWater[j*M+i],mWater[j*M+i]?255:0);
 A.mWater=mWater;A.mB=mB;
 // tree cover: dark green spots on the photo, plus mapped woodland
 const c=cv(M),g=c.getContext("2d",{willReadFrequently:true});g.imageSmoothingQuality="high";g.drawImage(sat,0,0,M,M);const p=g.getImageData(0,0,M,M).data,lum=new Float32Array(M*M);for(let i=0;i<lum.length;i++)lum[i]=.3*p[i*4]+.59*p[i*4+1]+.11*p[i*4+2];
 A.photoM=p;const land=[];for(let i=0;i<lum.length;i+=5)if(!mWater[i])land.push(lum[i]);land.sort((a,b)=>a-b);const med=land[land.length>>1]||90,cut=cl(med*.70,30,88);
 const tr=new Float32Array(M*M);let nT=0,nW=0,nB=0,nR=0;
 for(let i=0;i<tr.length;i++){if(mWater[i]>100){nW++;continue}if(mA[i]>127)nB++;if(mB[i]>100)continue;if(mR[i]>100){nR++;continue}const r=p[i*4],gr=p[i*4+1],b=p[i*4+2],green=gr-(r+b)/2,L=lum[i];let s=0;
  if(green>2.5&&gr>=b&&gr>=r-1&&L<cut)s=cl((cut-L)/12)*cl((green-1)/5);
  if(green>11&&L<cut*1.25)s=Math.max(s,.8);
  if(mWood[i]>100&&L<med*1.35&&r<gr*1.22)s=Math.max(s,.75);tr[i]=s}
 blur(tr,M,1);for(const v of tr)if(v>.42)nT++;A.tree=tr;const tot=M*M;A.cover={trees:nT/tot,water:nW/tot,built:nB/tot,roads:nR/tot};A.cover.open=Math.max(0,1-nT/tot-nW/tot-nB/tot-nR/tot);
 // a real spot of each kind, for the round colour samples
 const spot=(ok)=>{let best=-1,at=null;const R=13;for(let k=0;k<700;k++){const x=R+Math.floor(hash(k,3)*(M-2*R)),y=R+Math.floor(hash(k,8)*(M-2*R));let s=0;for(let a=-10;a<=10;a+=4)for(let b=-10;b<=10;b+=4)if(ok((y+b)*M+x+a))s++;if(s>best){best=s;at=[x/M,y/M]}}return best>8?at:null};
 A.spots={trees:spot(i=>tr[i]>.42),water:spot(i=>mWater[i]>100),open:spot(i=>tr[i]<.1&&!mWater[i]&&!mB[i]&&!mR[i]),built:spot(i=>mB[i]||mR[i])};
 // slope and lengths
 const cell=km*1000/(N-1);let mxS=0,sum=0;const sl=[];for(let j=1;j<N-1;j+=2)for(let i=1;i<N-1;i+=2){const o=j*N+i,s=Math.atan(Math.hypot(H[o+1]-H[o-1],H[o+N]-H[o-N])/(2*cell))*180/Math.PI;sl.push(s);sum+=s}sl.sort((a,b)=>a-b);A.steep=sl[Math.floor(sl.length*.99)];A.slope=sum/sl.length;
 const len=fs=>{let s=0;for(const f of fs)for(const r of f.g)for(let i=1;i<r.length;i++){const a=r[i-1],b=r[i],x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;if(x>=0&&x<=1&&y>=0&&y<=1&&a[2])s+=Math.hypot(a[0]-b[0],a[1]-b[1])}return s*km};
 A.kmRoad=len(A.roads);A.kmPath=len(A.paths);A.kmRail=len(A.rail);A.kmWater=len(A.ways);
 const inside=f=>{const q=f.g[0]&&f.g[0][0];return q&&q[0]>=0&&q[0]<=1&&q[1]>=0&&q[1]<=1};
 A.bld=A.bld.filter(f=>f.g.some(r=>r.some(q=>q[0]>0&&q[0]<1&&q[1]>0&&q[1]<1)));A.nBld=A.bld.filter(inside).length;
 const nm=f=>f.p["name:en"]||f.p["name:latin"]||f.p.name,uniq=a=>[...new Set(a.filter(Boolean))];
 const near=f=>f.g.some(r=>r.some(q=>q[0]>=0&&q[0]<=1&&q[1]>=0&&q[1]<=1));
 A.waterNames=uniq([...A.ways,...by("water_name")].filter(near).map(nm)).slice(0,3);A.roadNames=uniq(by("transportation_name").filter(f=>near(f)&&/motorway|trunk|primary|secondary|tertiary/.test(f.p.class)).map(nm)).slice(0,3);
 A.places=[...by("poi").filter(f=>/park|school|hospital|railway|stadium|castle|attraction|college|golf|campsite|library|town_hall|place_of_worship/.test(f.p.class)),...by("park"),...by("mountain_peak"),...by("place")].filter(f=>inside(f)&&f.t==1&&nm(f)).sort((a,b)=>(a.p.rank||9)-(b.p.rank||9)).map(f=>({n:nm(f),u:f.g[0][0][0],v:f.g[0][0][1]})).filter((q,i,s)=>s.findIndex(o=>o.n==q.n)==i).slice(0,5);
 A.flow=drain(H,D.km);if(A.sea)A.flow=A.flow.map(l=>l.filter(p=>sample(H,p[0],p[1])>0)).filter(l=>l.length>6);
 const range=hi-lo;A.step=[.25,.5,1,2,5,10,20,50,100,200,500].find(s=>range/s<=14)||1000;A.cont=contours(H,A.step);
 return A}

// where rain runs: fill the hollows, send each cell to its lowest neighbour, count what arrives
function drain(H,km){const n=N*N,F=new Float32Array(n).fill(1e9),done=new Uint8Array(n),to=new Int32Array(n).fill(-1),order=[];const heap=[];const push=(k,v)=>{heap.push([v,k]);let i=heap.length-1;while(i){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}},pop=()=>{const r=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=heap[i][0])break;[heap[c],heap[i]]=[heap[i],heap[c]];i=c}}return r};
 for(let i=0;i<N;i++)for(const k of [i,(N-1)*N+i,i*N,i*N+N-1])if(!done[k]){done[k]=1;push(k,H[k])}
 while(heap.length){const [v,k]=pop();order.push(k);const x=k%N,y=k/N|0;for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){if(!a&&!b)continue;const X=x+a,Y=y+b;if(X<0||Y<0||X>=N||Y>=N)continue;const q=Y*N+X;if(done[q])continue;done[q]=1;to[q]=k;push(q,Math.max(H[q],v+1e-4))}}
 const acc=new Float32Array(n).fill(1);for(let i=order.length-1;i>=0;i--){const k=order[i];if(to[k]>=0)acc[to[k]]+=acc[k]}
 const min=n*.0045,lines=[],used=new Uint8Array(n),heads=[];for(let k=0;k<n;k++)if(acc[k]>min){heads.push(k)}
 const fed=new Uint8Array(n);for(const k of heads)if(to[k]>=0)fed[to[k]]=1;
 for(const h of heads.filter(k=>!fed[k]).sort((a,b)=>acc[b]-acc[a])){const L=[];let k=h;while(k>=0){L.push([(k%N)/(N-1),(k/N|0)/(N-1),acc[k]/n]);if(used[k])break;used[k]=1;k=to[k]}if(L.length>9){let q=L;for(let r=0;r<2;r++)q=q.map((p,i)=>{let a=0,b=0,c=0;for(let d=-3;d<=3;d++){const o=q[cl(i+d,0,q.length-1)];a+=o[0];b+=o[1];c++}return i&&i<q.length-1?[a/c,b/c,p[2]]:p});lines.push(q)}}
 return lines}
function contours(H,step){const segs=[];for(let j=0;j<N-1;j++)for(let i=0;i<N-1;i++){const o=j*N+i,q=[H[o],H[o+1],H[o+N+1],H[o+N]],mn=Math.min(...q),mxx=Math.max(...q);for(let L=Math.ceil(mn/step)*step;L<mxx;L+=step){const P=[],C=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]];for(let k=0;k<4;k++){const a=q[k],b=q[(k+1)%4];if((a<L)!=(b<L)){const t=(L-a)/(b-a),A=C[k],B=C[(k+1)%4];P.push([(A[0]+(B[0]-A[0])*t)/(N-1),(A[1]+(B[1]-A[1])*t)/(N-1)])}}const maj=Math.round(L/step)%5==0;for(let k=0;k+1<P.length;k+=2)segs.push([P[k],P[k+1],maj,L])}}return segs}

// ---- paint ----
export function paint(D,A,exag,names){const {H,sat,km}=D,out=[];const ppm=T/(km*1000);
 // light from the upper left, plus darker hollows
 const S=512,sh=new Float32Array(S*S),cell=km*1000/S,hs=new Float32Array(S*S);for(let j=0;j<S;j++)for(let i=0;i<S;i++)hs[j*S+i]=sample(H,i/(S-1),j/(S-1));const bl=hs.slice();blur(bl,S,9);blur(bl,S,9);const rng=Math.max(4,A.hi-A.lo);
 for(let j=0;j<S;j++)for(let i=0;i<S;i++){const o=j*S+i,dx=(hs[j*S+Math.min(S-1,i+1)]-hs[j*S+Math.max(0,i-1)])/(2*cell)*exag,dy=(hs[Math.min(S-1,j+1)*S+i]-hs[Math.max(0,j-1)*S+i])/(2*cell)*exag,l=Math.hypot(dx,dy,1);sh[o]=cl(.36+.80*((dx*.55+dy*.5+.67)/l),.25,1.35)*cl(1+(hs[o]-bl[o])/rng*3.2,.7,1.14)}
 const sc=cv(S),sg=sc.getContext("2d"),sd=sg.createImageData(S,S);for(let i=0;i<sh.length;i++){sd.data[i*4]=sd.data[i*4+1]=sd.data[i*4+2]=cl(sh[i]/1.4)*255;sd.data[i*4+3]=255}sg.putImageData(sd,0,0);const big=cv(T),bg=big.getContext("2d",{willReadFrequently:true});bg.imageSmoothingQuality="high";bg.drawImage(sc,0,0,T,T);const SH=bg.getImageData(0,0,T,T).data;
 bg.drawImage(sat,0,0,T,T);const src=bg.getImageData(0,0,T,T),P=src.data;
 // even out exposure so dark and pale photos end up similar
 let m=0,n=0;for(let i=0;i<P.length;i+=404){m+=.3*P[i]+.59*P[i+1]+.11*P[i+2];n++}m/=n;const gain=cl(112/m,.8,1.75);
 const soft=cv(T),so=soft.getContext("2d",{willReadFrequently:true});so.filter="blur(24px)";so.drawImage(sat,0,0,T,T);so.filter="none";const PB=so.getImageData(0,0,T,T).data;
 const wm=cv(M),wg=wm.getContext("2d"),wd=wg.createImageData(M,M);for(let i=0;i<M*M;i++){wd.data[i*4]=wd.data[i*4+1]=wd.data[i*4+2]=255;wd.data[i*4+3]=A.mWater[i]}wg.putImageData(wd,0,0);
 const make=(fn,P=PB)=>{const c=cv(T),g=c.getContext("2d"),im=g.createImageData(T,T),Q=im.data,o=[0,0,0];for(let i=0;i<P.length;i+=4){const r=P[i]*gain,gr=P[i+1]*gain,b=P[i+2]*gain,L=.3*r+.59*gr+.11*b;fn(o,r,gr,b,L,SH[i]/255*1.4);Q[i]=o[0];Q[i+1]=o[1];Q[i+2]=o[2];Q[i+3]=255}g.putImageData(im,0,0);g.lineCap=g.lineJoin="round";return[c,g]};
 const set=(o,a,b,c)=>{o[0]=a;o[1]=b;o[2]=c};
 const fillAll=(g,fs,col)=>{g.fillStyle=col;for(const f of fs){trace(g,f,T,1);g.fill("evenodd")}};
 const strokeAll=(g,fs,col,w,dash)=>{g.strokeStyle=col;g.setLineDash(dash||[]);for(const f of fs){g.lineWidth=typeof w=="function"?w(f):w;trace(g,f,T);g.stroke()}g.setLineDash([])};
 const px=T/1100; // one drawn pixel
 { // 1 ground: the photo, a touch greyer, with strong light
  const [c]=make((o,r,g,b,L,s)=>{const k=.62;set(o,mix(L*1.03,r,k)*s,mix(L*1.0,g,k)*s,mix(L*.96,b,k)*s)},src.data);out.push(c)}
 { // 2 plants: greener, trees darker underneath
  const [c,g]=make((o,r,g,b,L,s)=>{const v=.9+.1*s;set(o,mix(r,L*.80,.5)*v,mix(g,L*.95,.45)*v*1.02,mix(b,L*.62,.5)*v)},src.data);
  const t=cv(M),tg=t.getContext("2d"),d=tg.createImageData(M,M);for(let i=0;i<M*M;i++){d.data[i*4]=34;d.data[i*4+1]=48;d.data[i*4+2]=26;d.data[i*4+3]=cl((A.tree[i]-.2)*1.6)*150}tg.putImageData(d,0,0);g.imageSmoothingQuality="high";g.drawImage(t,3*px,4*px,T,T);out.push(c)}
 const soft2=[];{const wood=g=>{const t=cv(M),tg=t.getContext("2d"),d=tg.createImageData(M,M);for(let i=0;i<M*M;i++){d.data[i*4]=62;d.data[i*4+1]=84;d.data[i*4+2]=48;d.data[i*4+3]=cl((A.tree[i]-.25)*1.7)*150}tg.putImageData(d,0,0);g.imageSmoothingQuality="high";g.drawImage(t,0,0,T,T)},roads=(g,a)=>{strokeAll(g,A.roads,`rgba(250,243,226,${a})`,f=>Math.max(px*(MAJOR[f.p.class]*1.1+.6),MAJOR[f.p.class]*2.2*ppm));fillAll(g,A.water,"#5b93ab");strokeAll(g,A.ways,"#5b93ab",px*4);fillAll(g,A.bld,"#6d6257")};
  const [a,ag]=make((o,r,g,b,L,s)=>{const v=.30+.74*s;set(o,mix(r,L,.15)*1.12*v,mix(g,L,.15)*1.10*v,mix(b,L,.15)*1.05*v)});wood(ag);roads(ag,.8);const [b2,bg2]=make((o,r,g,b,L,s)=>{const v=.42+.62*s;set(o,mix(r,L*.98,.5)*1.1*v,mix(g,L*1.16,.5)*1.1*v,mix(b,L*.72,.5)*1.1*v)});roads(bg2,.45);soft2.push(a,b2)}
 { // 3 water: misty pale land, blue water, where rain runs
  const [c,g]=make((o,r,g,b,L,s)=>{const v=mix(L,150,.35)*.62+112,k=.42+.60*s;set(o,v*.93*k,v*.985*k,v*1.01*k)});
  for(const l of A.flow){g.strokeStyle="rgba(66,132,172,.85)";for(let i=1;i<l.length;i++){g.lineWidth=px*(1.6+Math.sqrt(l[i][2])*9);g.beginPath();g.moveTo(l[i-1][0]*T,l[i-1][1]*T);g.lineTo(l[i][0]*T,l[i][1]*T);g.stroke()}}
  strokeAll(g,A.ways,"rgba(240,250,255,.9)",f=>px*(/river/.test(f.p.class)?14:10));strokeAll(g,A.ways,"#2f7ea6",f=>Math.max(px*(/river/.test(f.p.class)?9:5.5),0));
  strokeAll(g,A.water,"rgba(240,250,255,.85)",px*4);fillAll(g,A.water,"rgba(52,124,160,.86)");
  if(A.sea){const w=seaTex(H,.9);g.drawImage(w,0,0,T,T)}out.push(c)}
 { // 4 ways: warm pale land, cream roads, orange paths
  const [c,g]=make((o,r,g,b,L,s)=>{const v=mix(L,128,.25)*.66+82,k=.42+.60*s;set(o,v*1.05*k,v*.99*k,v*.86*k)});g.globalAlpha=.5;fillAll(g,A.water,"#7fa3b0");g.globalAlpha=1;
  const w=f=>Math.max(px*(MAJOR[f.p.class]*1.6+1.3),MAJOR[f.p.class]*2.6*ppm);
  strokeAll(g,A.roads,"rgba(74,60,42,.8)",f=>w(f)+px*2.8);strokeAll(g,A.roads,"#fbf1d8",w);
  strokeAll(g,A.rail,"#2c2a28",px*4);strokeAll(g,A.rail,"#f5efe2",px*2,[px*8,px*8]);
  strokeAll(g,A.paths,"rgba(70,40,15,.55)",px*5.4);strokeAll(g,A.paths,"#ee8b26",px*3.6,[px*9,px*5]);out.push(c)}
 { // 5 buildings: quiet pale ground
  const [c,g]=make((o,r,g,b,L,s)=>{const v=mix(L,140,.4)*.55+118,k=.42+.60*s;set(o,v*1.0*k,v*1.0*k,v*.955*k)});g.globalAlpha=.55;fillAll(g,A.water,"#8fb0bc");g.globalAlpha=1;
  strokeAll(g,A.roads,"rgba(255,255,255,.62)",f=>Math.max(px*(MAJOR[f.p.class]*1.1),MAJOR[f.p.class]*2.4*ppm));
  g.save();g.translate(px*3,px*3.4);fillAll(g,A.bld,"rgba(35,35,40,.42)");g.restore();fillAll(g,A.bld,"#6d6257");out.push(c)}
 { // 6 contours and section lines
  const [c,g]=make((o,r,g,b,L,s)=>{const v=.45+.58*s,q=mix(L,196,.6);set(o,mix(r,q*1.06,.72)*v,mix(g,q*1.09,.72)*v,mix(b,q*.94,.72)*v)});g.globalAlpha=.6;fillAll(g,A.water,"#6f9fb1");g.globalAlpha=1;
  for(const maj of [0,1]){g.strokeStyle=maj?"rgba(38,32,24,.92)":"rgba(52,44,32,.8)";g.lineWidth=px*(maj?3.2:1.7);g.beginPath();for(const s of A.cont)if(s[2]==maj){g.moveTo(s[0][0]*T,s[0][1]*T);g.lineTo(s[1][0]*T,s[1][1]*T)}g.stroke()}
  g.strokeStyle="#c2341d";g.lineWidth=px*3.4;g.setLineDash([px*16,px*6,px*4,px*6]);g.beginPath();g.moveTo(T*.03,T/2);g.lineTo(T*.97,T/2);g.moveTo(T/2,T*.03);g.lineTo(T/2,T*.97);g.stroke();g.setLineDash([]);out.push(c)}
 return{tex:[...out,...soft2],gain}}

// sea surface: pale and foamy in the shallows, deep blue further out
export function seaTex(H,a){const S=768,c=cv(S),g=c.getContext("2d"),d=g.createImageData(S,S);for(let j=0;j<S;j++)for(let i=0;i<S;i++){const u=i/(S-1),v=j/(S-1),h=sample(H,u,v),o=(j*S+i)*4;if(h>.6){d.data[o]=60;d.data[o+1]=120;d.data[o+2]=140;continue}const w=fbm(u*46,v*46,4),dep=cl(-h/28),foam=ss(.0,1,cl(1-(-h)/5))*ss(.42,.66,fbm(u*70+9,v*70,3))*.95+ss(.60,.80,fbm(u*150,v*150,2))*.07,t=Math.sqrt(dep);
  d.data[o]=mix(mix(118,24,t)+w*16,244,foam);d.data[o+1]=mix(mix(168,66,t)+w*18,250,foam);d.data[o+2]=mix(mix(176,92,t)+w*18,252,foam);d.data[o+3]=255*a*cl(mix(.62,.95,t)+foam*.4)*ss(.6,-.2,h)}g.putImageData(d,0,0);return c}

// four small flat maps for the board
export function minis(D,A){const S=220,km=D.km,cell=km*1000/(N-1),ramp=(st,t)=>{t=cl(t)*(st.length-1);const i=Math.min(st.length-2,t|0),f=t-i;return st[i].map((v,k)=>mix(v,st[i+1][k],f))},mk=fn=>{const c=cv(S),g=c.getContext("2d"),d=g.createImageData(S,S);for(let j=0;j<S;j++)for(let i=0;i<S;i++){const u=i/(S-1),v=j/(S-1),w=A.mWater[Math.min(M-1,v*M|0)*M+Math.min(M-1,u*M|0)]>100,q=w?[150,186,200]:fn(u,v),o=(j*S+i)*4;const e=1/(N-1),sh=cl(1+((sample(D.H,u-e,v)-sample(D.H,u+e,v))+(sample(D.H,u,v-e)-sample(D.H,u,v+e)))/(2*cell)*-1.4,.72,1.16);for(let k=0;k<3;k++)d.data[o+k]=q[k]*sh;d.data[o+3]=255}g.putImageData(d,0,0);return[c,g]};
 const lo=Math.max(A.lo,A.sea?0:-1e4),e=1/(N-1),slope=(u,v)=>Math.atan(Math.hypot(sample(D.H,u+e,v)-sample(D.H,u-e,v),sample(D.H,u,v+e)-sample(D.H,u,v-e))/(2*cell))*180/Math.PI,top=Math.max(8,A.steep);
 const [h]=mk((u,v)=>ramp([[126,150,120],[196,196,150],[206,172,122],[164,122,92],[236,232,226]],(sample(D.H,u,v)-lo)/Math.max(1,A.hi-lo))),[s]=mk((u,v)=>ramp([[240,236,222],[236,196,128],[214,120,70],[134,44,40]],slope(u,v)/top)),[w,wg]=mk(()=>[238,238,230]),[t]=mk((u,v)=>A.tree[Math.min(M-1,v*M|0)*M+Math.min(M-1,u*M|0)]>.42?[92,124,72]:[236,234,220]);
 wg.lineCap="round";wg.strokeStyle="#3b82a8";for(const l of A.flow)for(let i=1;i<l.length;i++){wg.lineWidth=.8+Math.sqrt(l[i][2])*7;wg.beginPath();wg.moveTo(l[i-1][0]*S,l[i-1][1]*S);wg.lineTo(l[i][0]*S,l[i][1]*S);wg.stroke()}
 const [hG]=mk((u,v)=>{const q=(sample(D.H,u,v)-lo)/Math.max(1,A.hi-lo),k=30+225*q;return[k,k,k]}),[sG]=mk((u,v)=>{const k=255-235*cl(slope(u,v)/top);return[k,k,k]});return[["Height",h,"green low, white high",hG,"dark low, pale high"],["Steepness",s,`red is ${Math.round(top)}° or more`,sG,`dark is ${Math.round(top)}° or more`],["Where rain runs",w,"thicker, more water"],["Trees",t,"from the photo"]]}

// ---------- graphic styles: flat paper, dashed contours, line-drawn trees, bold outlines ----------
export const PAL={
 ink:{name:"Ink",bg:["#f4f5f5","#ffffff"],ground:"#fcfcfc",hs:.16,cont:"#212121",line:"#0d0d0d",roof:"#ededee",wallL:"#ffffff",wallD:"#838384",water:"#e4e8ea",waterL:"#4a4b4c",tree:"#161616",side:["#f1f1f1","#a3a4a5"],road:"#ffffff",roadL:"#575858",path:"#212121",acc:"#212121",ink:"#141414",mut:"#575858",sh:"rgba(60,62,63,.62)"},
 blue:{name:"Blue",bg:["#bfd1ed","#e0e8f7"],ground:"#e1e9f8",hs:.20,cont:"#7fa4cd",line:"#245f87",roof:"#edf2fc",wallL:"#4c86b5",wallD:"#0f3049",water:"#c3d8f3",waterL:"#4c86b5",tree:"#7299c6",side:["#4c86b5","#0f3049"],road:"#ffffff",roadL:"#4c86b5",path:"#245f87",acc:"#245f87",ink:"#0f3049",mut:"#39607f",sh:"rgba(15,48,73,.72)"},
 dusk:{name:"Dusk",bg:["#4b4142","#5f3841"],ground:"#5a4a4e",hs:.30,cont:"#e6dfdc",line:"#ffffff",roof:"#3b5743",wallL:"#93b26c",wallD:"#2b3d32",water:"#486672",waterL:"#a9d3d9",tree:"#e9e4e1",side:["#4c6d53","#26372c"],road:"#f3ece6",roadL:"#33292c",path:"#c5de8e",acc:"#a9cf74",ink:"#fbf6f3",mut:"#d3c8c5",sh:"rgba(137,118,73,.75)"},
 pink:{name:"Pink",bg:["#dcdfdc","#cbe3e1"],ground:"#e6ece6",hs:.18,cont:"#a9bd2c",line:"#e0328c",roof:"#f6e0ec",wallL:"#e6c1d6",wallD:"#844b70",water:"#d5e5fb",waterL:"#7ea4dd",tree:"#64b878",side:["#dba6c5","#6b3c5c"],road:"#ffffff",roadL:"#d879ac",path:"#e0328c",acc:"#e0328c",ink:"#47233f",mut:"#735069",sh:"rgba(40,32,62,.62)"},
 pencil:{name:"Pencil",bg:["#f7f2e6","#f1ebdc"],ground:"#f6f1e5",hs:.24,cont:"#57534d",line:"#2f2c29",roof:"#f2ede1",wallL:"#f6f1e5",wallD:"#aaa59a",water:"#dfdfd8",waterL:"#5f5e5a",tree:"#35322e",side:["#e3ded2","#a09b90"],road:"#faf7ee",roadL:"#5a5752",path:"#3f3c38",acc:"#4a4742",ink:"#2c2926",mut:"#5d5953",sh:"rgba(70,66,60,.5)"}};
export const hx=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
// join loose contour pieces into long lines so the dashes run evenly
function chains(segs){const key=p=>Math.round(p[0]*4e4)+","+Math.round(p[1]*4e4),at=new Map(),used=new Uint8Array(segs.length),out=[];segs.forEach((s,i)=>{for(const e of [0,1]){const k=key(s[e])+"|"+s[3];if(!at.has(k))at.set(k,[]);at.get(k).push(i)}});
 for(let i=0;i<segs.length;i++){if(used[i])continue;used[i]=1;const L=[segs[i][0],segs[i][1]];for(const end of [1,0])for(;;){const p=end?L[L.length-1]:L[0],c=(at.get(key(p)+"|"+segs[i][3])||[]).find(j=>!used[j]);if(c==null)break;used[c]=1;const s=segs[c],q=key(s[0])==key(p)?s[1]:s[0];end?L.push(q):L.unshift(q)}out.push({p:L,maj:segs[i][2],h:segs[i][3]})}return out}
export function paintG(D,A,p,exag){const {H,km}=D,out=[],px=T/1100,ppm=T/(km*1000),S=512,cell=km*1000/S,G0=hx(p.ground);if(!A.chains)A.chains=chains(A.cont);
 const sc=cv(S),sg=sc.getContext("2d"),sd=sg.createImageData(S,S),e=1/(S-1);for(let j=0;j<S;j++)for(let i=0;i<S;i++){const u=i*e,v=j*e,dx=(sample(H,u+e,v)-sample(H,u-e,v))/(2*cell)*exag,dy=(sample(H,u,v+e)-sample(H,u,v-e))/(2*cell)*exag,l=Math.hypot(dx,dy,1),q=1+p.hs*cl(((dx*.6+dy*.45+.6)/l-.6)*1.7,-1,.5),o=(j*S+i)*4;for(let k=0;k<3;k++)sd.data[o+k]=cl(G0[k]*q,0,255);sd.data[o+3]=255}sg.putImageData(sd,0,0);
 const make=()=>{const c=cv(T),g=c.getContext("2d");g.imageSmoothingQuality="high";g.drawImage(sc,0,0,T,T);g.lineCap=g.lineJoin="round";return[c,g]};
 const str=(g,fs,col,w,dash)=>{g.strokeStyle=col;g.setLineDash(dash||[]);for(const f of fs){g.lineWidth=typeof w=="function"?w(f):w;trace(g,f,T);g.stroke()}g.setLineDash([])},fil=(g,fs,col)=>{g.fillStyle=col;for(const f of fs){trace(g,f,T,1);g.fill("evenodd")}};
 const cont=(g,a,w=1)=>{g.save();g.globalAlpha=a;g.strokeStyle=p.cont;g.lineCap="butt";for(const c of A.chains){if(A.sea&&c.h<=0)continue;g.lineWidth=px*(c.maj?3.4:2.2)*w;g.setLineDash([px*8,px*4.6]);g.beginPath();c.p.forEach((q,i)=>i?g.lineTo(q[0]*T,q[1]*T):g.moveTo(q[0]*T,q[1]*T));g.stroke()}g.restore()};
 const river=f=>/river/.test(f.p.class),wet=(g,a=1)=>{g.save();g.globalAlpha=a;fil(g,A.water,p.water);str(g,A.water,p.waterL,px*2);str(g,A.ways,p.waterL,f=>px*(river(f)?6:3.6));str(g,A.ways,p.water,f=>px*(river(f)?3:1.4));g.restore()};
 const M2=f=>MAJOR[f.p.class],rw=f=>Math.max(px*(M2(f)*1.5+1),M2(f)*2.4*ppm),roads=(g,a)=>{g.save();g.globalAlpha=a;str(g,A.roads,p.roadL,f=>rw(f)+px*2.6);str(g,A.roads,p.road,rw);g.restore()};
 {const [c,g]=make();cont(g,.95);wet(g);out.push(c)}
 {const [c,g]=make();cont(g,.42);wet(g,.7);out.push(c)}
 {const [c,g]=make();cont(g,.25);g.strokeStyle=p.waterL;for(const l of A.flow){g.globalAlpha=.75;for(let i=1;i<l.length;i++){g.lineWidth=px*(1.2+Math.sqrt(l[i][2])*8);g.beginPath();g.moveTo(l[i-1][0]*T,l[i-1][1]*T);g.lineTo(l[i][0]*T,l[i][1]*T);g.stroke()}}g.globalAlpha=1;fil(g,A.water,p.water);str(g,A.water,p.waterL,px*3);str(g,A.ways,p.waterL,f=>px*(river(f)?12:8));str(g,A.ways,p.water,f=>px*(river(f)?7:4));out.push(c)}
 {const [c,g]=make();cont(g,.25);wet(g,.45);roads(g,1);str(g,A.rail,p.line,px*4.6);str(g,A.rail,p.road,px*2.2,[px*8,px*8]);str(g,A.paths,p.path,px*3.4,[px*9,px*6]);out.push(c)}
 {const [c,g]=make();cont(g,.25);wet(g,.45);roads(g,.55);const q=cv(T),qg=q.getContext("2d");for(const f of A.bld){const n=10,L=Math.max(2.5,+f.p.render_height||4.5)*1.5*ppm;for(let k=0;k<=n;k++){qg.save();qg.translate(L*k/n*.86,L*k/n*.5);trace(qg,f,T,1);qg.fillStyle="#000";qg.fill("evenodd");qg.restore()}}qg.globalCompositeOperation="source-in";qg.fillStyle=p.sh;qg.fillRect(0,0,T,T);g.drawImage(q,0,0);fil(g,A.bld,p.wallD);out.push(c)}
 {const [c,g]=make();wet(g,.6);cont(g,1,1.15);g.strokeStyle=p.acc;g.lineWidth=px*3;g.setLineDash([px*16,px*6,px*4,px*6]);g.beginPath();g.moveTo(T*.03,T/2);g.lineTo(T*.97,T/2);g.moveTo(T/2,T*.03);g.lineTo(T/2,T*.97);g.stroke();out.push(c)}
 return out}
export function seaG(D,p){const S=1024,c=cv(S),g=c.getContext("2d");g.fillStyle=p.water;g.globalAlpha=.94;g.fillRect(0,0,S,S);g.globalAlpha=1;const w=hx(p.waterL),d=g.getImageData(0,0,S,S),lv=[.5,2.2,5,10,18,30];for(let j=0;j<S;j++)for(let i=0;i<S;i++){const h=sample(D.H,i/(S-1),j/(S-1)),o=(j*S+i)*4;if(h>.35){d.data[o+3]=0;continue}const gx=Math.hypot(sample(D.H,(i+1)/(S-1),j/(S-1))-h,sample(D.H,i/(S-1),(j+1)/(S-1))-h)+1e-4;let a=0;for(const L of lv)a=Math.max(a,(1-cl(Math.abs(-h-L)/gx-.35))*(1-L/42));for(let k=0;k<3;k++)d.data[o+k]=mix(d.data[o+k],w[k],a)}g.putImageData(d,0,0);return c}
// four outline trees, drawn once per colour set
export function lineTrees(p){const S=384,c=cv(S*4,S),g=c.getContext("2d"),fill=p.ground;g.lineCap=g.lineJoin="round";for(let k=0;k<4;k++){const R=(i,j=0)=>hash(i+k*57,j+k*13+3);g.save();g.translate(k*S,0);const base=S*.985,cx=S/2,top=[.47,.40,.52,.44][k]*S,W=[.40,.43,.34,.41][k]*S,Hh=[.33,.27,.38,.30][k]*S;
  const blobs=(n,x,y,w,h,r,s)=>Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2+R(i,s),q=.55+.45*R(i,s+1);return[x+Math.cos(a)*w*q,y+Math.sin(a)*h*q,r*(.65+.6*R(i,s+2))]});
  const leaf=(L,lw)=>{const path=grow=>{for(const [x,y,r] of L){g.beginPath();const n=16;for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,q=r*(1+.20*(hash(Math.round(x*3+i%n*11),Math.round(y*3)+k)-.5)*2)+grow;const X=x+Math.cos(a)*q,Y=y+Math.sin(a)*q;i?g.lineTo(X,Y):g.moveTo(X,Y)}g.closePath();g.fill()}};g.fillStyle=p.tree;path(lw*1.45);g.fillStyle=fill;path(0)};
  const trunk=()=>{g.strokeStyle=p.tree;const br=(x,y,a,l,w,d)=>{const X=x+Math.cos(a)*l,Y=y+Math.sin(a)*l;for(const [col,ww] of [[p.tree,w+7],[fill,w]]){g.strokeStyle=col;g.lineWidth=Math.max(2,ww);if(w<2&&col==fill)continue;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a-.12)*l*.5,y+Math.sin(a-.12)*l*.5,X,Y);g.stroke()}if(d)for(const s of [-1,0,1])if(s||R(d,9)>.4)br(X,Y,a+s*(.42+.2*R(d*3+s,7)),l*.66,w*.55,d-1)};br(cx,base,-Math.PI/2,S*.30,13,3)};
  if(k%2){trunk();for(let i=0;i<6;i++){const a=Math.PI+(i+.5)/6*Math.PI;leaf(blobs(8,cx+Math.cos(a)*W*.72,top+Math.sin(a)*Hh*.75+S*.05,W*.27,Hh*.24,S*.042,i*5),3.2)}}
  else{trunk();leaf(blobs(15,cx,top,W*.80,Hh*.84,S*.082,1).concat([[cx,top,Math.min(W,Hh)*.86]]),3.4);for(let i=0;i<9;i++){const x=cx+(R(i,31)-.5)*W*1.25,y=top+(R(i,32)-.5)*Hh*1.3,r=S*(.03+.035*R(i,33));g.strokeStyle=p.tree;g.lineWidth=3.6;g.beginPath();for(let q=0;q<=7;q++){const a=Math.PI*(1.05+q/7*(.9+R(i,34)*.5)),rr=r*(1+.24*(R(q,i+40)-.5));q?g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr):g.moveTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}g.stroke()}
   for(const [col,w] of [[p.tree,19],[fill,12]]){g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(cx,base);g.lineTo(cx,top+Hh*.72);g.stroke()}}
  g.restore()}return c}
