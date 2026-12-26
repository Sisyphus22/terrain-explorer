// ---- real data for a square of land: heights, satellite photo, map features, wind ----
const {VectorTile}=await import("https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@1.3.1/+esm");
const Pbf=(await import("https://cdn.jsdelivr.net/npm/pbf@3.2.1/+esm")).default;
const WORLD=40075016.686,ESRI="https://server.arcgisonline.com/ArcGIS/rest/services/";
const mx=lon=>(lon+180)/360, my=lat=>{const s=Math.sin(lat*Math.PI/180);return .5-Math.log((1+s)/(1-s))/(4*Math.PI)};
const lonOf=x=>x*360-180, latOf=y=>Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI;
// box in 0..1 world units; km is the true side length on the ground
function boxOf(lat,lon,km){const w=km*1000/(WORLD*Math.cos(lat*Math.PI/180)),x=mx(lon),y=my(lat);return{x0:x-w/2,y0:y-w/2,w}}
const cv=(w,h=w)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
const loadImg=u=>new Promise((ok,no)=>{const i=new Image();i.crossOrigin="anonymous";i.onload=()=>ok(i);i.onerror=()=>no(Error("tile"));i.src=u});
async function pool(jobs,n=12){let k=0;await Promise.all(Array.from({length:n},async()=>{while(k<jobs.length)await jobs[k++]()}))}
async function stitch(url,box,z,px){const n=2**z,X0=box.x0*n,Y0=box.y0*n,W=box.w*n,c=cv(px),g=c.getContext("2d",{willReadFrequently:true}),s=px/W;let miss=0,all=0;g.imageSmoothingQuality="high";const jobs=[];
 for(let ty=Math.floor(Y0);ty<Y0+W;ty++)for(let tx=Math.floor(X0);tx<X0+W;tx++){if(ty<0||ty>=n)continue;all++;jobs.push(async()=>{try{const i=await loadImg(url(z,((tx%n)+n)%n,ty));const x=(tx-X0)*s,y=(ty-Y0)*s;g.drawImage(i,x,y,s+.6,s+.6)}catch(e){miss++}})}
 await pool(jobs);return{c,miss:miss/all}}
const zoomFor=(box,px,max)=>Math.max(1,Math.min(max,Math.round(Math.log2(px/(256*box.w)))));

async function satellite(box,px){let z=zoomFor(box,px,19),r;
 // very close photos don't exist everywhere, so ask for one test tile first
 for(;z>10;z--){const n=2**z;try{await loadImg(`${ESRI}World_Imagery/MapServer/tile/${z}/${Math.floor((box.y0+box.w/2)*n)}/${Math.floor((box.x0+box.w/2)*n)}?blankTile=false`);break}catch(e){}}
 for(let k=0;k<4;k++){r=await stitch((z,x,y)=>`${ESRI}World_Imagery/MapServer/tile/${z}/${y}/${x}?blankTile=false`,box,z,px);if(r.miss<.03)break;z--}if(r.miss>.5)throw Error("Couldn't load the satellite photo.");return r.c}

// heights on an N x N grid, in metres
async function heights(box,N,km){let z=zoomFor(box,420,14),r;const n=2**z,W=box.w*n,px=Math.max(8,Math.round(W*256));
 // stitch at native pixels, unscaled, so the packed colour numbers stay exact
 const X0=Math.floor(box.x0*n)-1,Y0=Math.floor(box.y0*n)-1,X1=Math.floor((box.x0+box.w)*n)+1,Y1=Math.floor((box.y0+box.w)*n)+1,tw=X1-X0+1,th=Y1-Y0+1,c=cv(tw*256,th*256),g=c.getContext("2d",{willReadFrequently:true,colorSpace:"srgb"});let miss=0;
 const jobs=[];for(let ty=Y0;ty<=Y1;ty++)for(let tx=X0;tx<=X1;tx++)jobs.push(async()=>{try{g.drawImage(await loadImg(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${((tx%n)+n)%n}/${ty}.png`),(tx-X0)*256,(ty-Y0)*256)}catch(e){miss++}});await pool(jobs);
 if(miss>jobs.length*.5)throw Error("Couldn't load the ground heights.");
 const w=c.width,d=g.getImageData(0,0,w,c.height).data,raw=new Float32Array(w*c.height);let last=0;for(let i=0;i<raw.length;i++){raw[i]=d[i*4+3]?last=(d[i*4]*256+d[i*4+1]+d[i*4+2]/256)-32768:last}
 const H=new Float32Array(N*N),sx=(box.x0*n-X0)*256-.5,sy=(box.y0*n-Y0)*256-.5,st=px/(N-1)*(W*256/px);
 const cub=(a,b,c2,d2,t)=>b+.5*t*(c2-a+t*(2*a-5*b+4*c2-d2+t*(3*(b-c2)+d2-a)));
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=sx+i*st,y=sy+j*st,ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,R=k=>{const o=(iy+k)*w+ix;return cub(raw[o-1],raw[o],raw[o+1],raw[o+2],fx)};H[j*N+i]=cub(R(-1),R(0),R(1),R(2),fy)}
 // the source has a point about every 30 m, so take out steps smaller than that
 const cell=km*1000/(N-1),rad=Math.max(1,Math.min(14,Math.round(16/cell)));blur(H,N,rad);blur(H,N,rad);return H}
function blur(a,N,r){const t=new Float32Array(N*N),w=2*r+1;for(const [A,B,dx,dy] of [[a,t,1,N],[t,a,N,1]])for(let j=0;j<N;j++){const o=j*dy;let s=0;for(let k=-r;k<=r;k++)s+=A[o+Math.max(0,Math.min(N-1,k))*dx];for(let i=0;i<N;i++){B[o+i*dx]=s/w;s+=A[o+Math.min(N-1,i+r+1)*dx]-A[o+Math.max(0,i-r)*dx]}}return a}

let tileURL=null;
async function features(box,km){if(!tileURL)tileURL=(await fetch("https://tiles.openfreemap.org/planet").then(r=>r.json())).tiles[0];
 const z=km<=9?14:km<=18?13:12,n=2**z,out=[];const jobs=[];let miss=0;
 for(let ty=Math.floor(box.y0*n);ty<(box.y0+box.w)*n;ty++)for(let tx=Math.floor(box.x0*n);tx<(box.x0+box.w)*n;tx++)jobs.push(async()=>{try{
  const b=await fetch(tileURL.replace("{z}",z).replace("{x}",((tx%n)+n)%n).replace("{y}",ty)).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()});if(!b.byteLength)return;
  const t=new VectorTile(new Pbf(b));for(const L of ["water","waterway","landcover","landuse","park","transportation","building","place","poi","mountain_peak","water_name","transportation_name"]){const l=t.layers[L];if(!l)continue;for(let i=0;i<l.length;i++){const f=l.feature(i),e=f.extent||l.extent,q=1/e;
   out.push({l:L,t:f.type,p:f.properties,g:f.loadGeometry().map(r=>r.map(P=>[((tx+P.x*q)/n-box.x0)/box.w,((ty+P.y*q)/n-box.y0)/box.w,P.x>=0&&P.x<e&&P.y>=0&&P.y<e]))})}}}catch(e){miss++}});
 await pool(jobs,8);if(miss==jobs.length)throw Error("Couldn't load the map features.");return out}

// building outlines from Overture Maps (includes houses traced from satellite photos), newest release first
// old city walls, the Great Wall too, with their watchtowers
let ovb=null;async function walls(box,km){if(km>14)return null;try{if(!ovb){const {PMTiles}=await import("https://cdn.jsdelivr.net/npm/pmtiles@3.2.1/+esm");const c=await fetch("https://stac.overturemaps.org/catalog.json").then(r=>r.json());ovb=new PMTiles(`https://tiles.overturemaps.org/${c.latest}/base.pmtiles`)}
  const z=13,n=2**z,lines=[],towers=[],jobs=[];for(let ty=Math.floor(box.y0*n);ty<(box.y0+box.w)*n;ty++)for(let tx=Math.floor(box.x0*n);tx<(box.x0+box.w)*n;tx++)jobs.push(async()=>{const t=await ovb.getZxy(z,((tx%n)+n)%n,ty);if(!t||!t.data)return;const l=new VectorTile(new Pbf(new Uint8Array(t.data))).layers.infrastructure;if(!l)return;for(let i=0;i<l.length;i++){const f=l.feature(i),c=f.properties.class;if(c!="city_wall"&&c!="defensive")continue;const e=f.extent||l.extent,P=f.loadGeometry().map(r=>r.map(p=>[((tx+p.x/e)/n-box.x0)/box.w,((ty+p.y/e)/n-box.y0)/box.w]));if(c=="city_wall"&&f.type>1)lines.push(...P);else if(c=="defensive"&&f.type==1)towers.push(P[0][0])}});
  await pool(jobs,6);return lines.length?{lines,towers}:null}catch(e){ovb=null;console.warn("walls unavailable",e);return null}}
let ovt=null;async function houses(box,km,again=2){if(km>14)return null;try{if(!ovt){const {PMTiles}=await import("https://cdn.jsdelivr.net/npm/pmtiles@3.2.1/+esm");const c=await fetch("https://stac.overturemaps.org/catalog.json").then(r=>r.json());ovt=new PMTiles(`https://tiles.overturemaps.org/${c.latest}/buildings.pmtiles`)}
  const z=14,n=2**z,out=[],parts=[],jobs=[],seen=new Set();let lost=0;for(let ty=Math.floor(box.y0*n);ty<(box.y0+box.w)*n;ty++)for(let tx=Math.floor(box.x0*n);tx<(box.x0+box.w)*n;tx++)jobs.push(async()=>{let t;for(let a=0;a<3;a++)try{t=await ovt.getZxy(z,((tx%n)+n)%n,ty);break}catch(e){if(a==2){lost++;return}await new Promise(r=>setTimeout(r,500*(a+1)))}if(!t||!t.data)return;const vt=new VectorTile(new Pbf(new Uint8Array(t.data)));for(const part of [0,1]){const l=vt.layers[part?"building_part":"building"];if(!l)continue;for(let i=0;i<l.length;i++){const f=l.feature(i);if(f.type!=3||f.properties.is_underground)continue;const e=f.extent||l.extent,q=1/e,g=f.loadGeometry(),id=f.properties.id;
   const mid=g[0].reduce((a,p)=>[a[0]+p.x/g[0].length,a[1]+p.y/g[0].length],[0,0]);if(mid[0]<0||mid[1]<0||mid[0]>=e||mid[1]>=e||seen.has(id))continue;seen.add(id);const h=+f.properties.height,fl=+f.properties.num_floors;const P0=f.properties,num=v=>v==null||!isFinite(+v)?null:+v;(part?parts:out).push({l:"building",t:3,p:{render_height:h>(part?.2:1.5)?h:fl>0?fl*3+1:part?3:4.5,cls:P0.class||P0.subtype,noH:!(h>.2)&&!(fl>0),min:num(P0.min_height)??(num(P0.min_floor)||0)*3,rs:P0.roof_shape,rh:num(P0.roof_height),rd:num(P0.roof_direction),...(part?{bid:P0.building_id}:{id}),fc:P0.facade_color,rc:P0.roof_color},g:g.map(r=>r.map(P=>[((tx+P.x*q)/n-box.x0)/box.w,((ty+P.y*q)/n-box.y0)/box.w,true]))})}}});
  await pool(jobs,6);if(lost==jobs.length)throw Error("no tiles");
  // famous buildings are mapped piece by piece (the legs and levels of the Eiffel Tower, the sails of the Opera House): hang the pieces on their building
  if(parts.length){const by=new Map(out.map(f=>[f.p.id,f]));for(const q of parts){const f=by.get(q.p.bid);if(!f)continue;(f.parts=f.parts||[]).push(q)}
   // only when none of the pieces has a height do they borrow the height of the whole building
   for(const f of by.values())if(f.parts&&!f.p.noH&&f.parts.every(q=>q.p.noH))for(const q of f.parts)q.p.render_height=Math.max(q.p.min+.5,f.p.render_height)}
  const round=q=>/dome|round|spher/.test(q.p.rs||""),shells=L=>{// keep the big shells; the many small ones tucked in between only make a muddle
   const S=L.flatMap(q=>q.g.map(r=>{const c=r.reduce((a,p)=>[a[0]+p[0]/r.length,a[1]+p[1]/r.length],[0,0]);return{...q,g:[r],c,s:Math.max(...r.map(p=>Math.hypot(p[0]-c[0],p[1]-c[1]))),w:r.reduce((a,p,i)=>{const n=r[(i+1)%r.length];return a+p[0]*n[1]-n[0]*p[1]},0)}})).filter(q=>q.w>0).sort((a,b)=>b.s-a.s),K=[];for(const q of S)if(!K.some(k=>Math.hypot(k.c[0]-q.c[0],k.c[1]-q.c[1])<k.s*.62))K.push(q);return K},at=f=>{const r=f.g[0];return[r.reduce((a,p)=>a+p[0],0)/r.length,r.reduce((a,p)=>a+p[1],0)/r.length]};
  // a building made of shells without heights (the Opera House): one calm base, with the shells standing on it
  for(const f of out)if(f.parts&&f.parts.filter(round).length>2&&f.parts.every(q=>q.p.noH)){const b=f.p.render_height*.4;f.parts=[{p:{...f.p,render_height:b,min:0,rs:"flat"},g:f.g},...shells(f.parts.filter(round)).map(q=>({...q,p:{...q.p,min:b*.95}}))]}
  // things mapped as a roof have no walls under them (the open steel rings and legs of the Tokyo Tower)
  const m=1/(km*1000),roofs=out.filter(f=>f.p.cls=="roof"&&!f.p.min),rings=roofs.filter(f=>/pyramid/.test(f.p.rs)&&f.p.rh),legs=roofs.filter(f=>/skillion/.test(f.p.rs)&&f.p.rh>10&&f.p.rd==null),near=(f,L)=>{const a=at(f);let b=null,d=90*m;for(const q of L){const c=at(q),e=Math.hypot(a[0]-c[0],a[1]-c[1]);if(e<d){d=e;b=q}}return b};
  for(const f of roofs)if(!f.p.noH&&!legs.includes(f))f.p.min=Math.max(0,f.p.render_height-Math.max(f.p.rh||0,.6));
  for(const f of legs){const t=near(f,rings);if(!t)continue;const a=at(f),b=at(t);f.p.rd=Math.atan2(a[0]-b[0],b[1]-a[1])*180/Math.PI;f.p.leg=1}
  for(const f of rings)if(!f.p.fc){const l=near(f,legs);if(l){f.p.fc=l.p.fc;f.p.rc=l.p.fc}}
  return out}catch(e){ovt=null;if(again){await new Promise(r=>setTimeout(r,900));return houses(box,km,again-1)}console.warn("Overture buildings unavailable, using OpenStreetMap",e);return null}}

// one year of daily winds, for the direction it mostly blows from
async function wind(lat,lon){const key=`terrax-wind-${lat.toFixed(1)},${lon.toFixed(1)}`;try{const s=localStorage.getItem(key);if(s)return JSON.parse(s)}catch(e){}
 try{const y=new Date().getUTCFullYear()-1,r=await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&start_date=${y}-01-01&end_date=${y}-12-31&daily=wind_direction_10m_dominant,wind_speed_10m_max&timezone=GMT`);if(!r.ok)return null;const d=(await r.json()).daily,bins=new Array(8).fill(0);let n=0,sp=0;
  d.wind_direction_10m_dominant.forEach((a,i)=>{if(a==null)return;bins[Math.round(a/45)%8]++;n++;sp+=d.wind_speed_10m_max[i]||0});if(!n)return null;const w={year:y,bins:bins.map(b=>b/n),from:bins.indexOf(Math.max(...bins))*45,speed:sp/n};try{localStorage.setItem(key,JSON.stringify(w))}catch(e){}return w}catch(e){return null}}

async function locator(lat,lon,km){const b=boxOf(lat,lon,km*7);const z=zoomFor(b,420,16);return(await stitch((z,x,y)=>`${ESRI}World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,b,z,420)).c}
async function search(q,n=1,near){const r=await fetch("https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&outFields=LongLabel,Type&maxLocations="+n+(near?`&location=${near.lng.toFixed(2)},${near.lat.toFixed(2)}`:"")+"&singleLine="+encodeURIComponent(q)).then(r=>r.json());return(r.candidates||[]).map(c=>({...c,address:(c.attributes||{}).LongLabel||c.address}))}
async function nameOf(lat,lon){try{const r=await fetch(`https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?f=json&langCode=en&location=${lon},${lat}`).then(r=>r.json());const a=r.address||{};return[a.City||a.District||a.Subregion||a.Region||a.ShortLabel,a.RegionAbbr||a.Region||a.CntryName].filter((v,i,s)=>v&&s.indexOf(v)==i).join(", ")}catch(e){return""}}
export {houses,walls,boxOf,cv,satellite,heights,blur,features,wind,locator,search,nameOf,lonOf,latOf,mx,my,WORLD,ESRI};
