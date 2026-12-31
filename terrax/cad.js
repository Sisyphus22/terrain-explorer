// ---- the real place as separate parts (land, water, roads, buildings, trees) for SketchUp (.dae) and Rhino (.obj) ----
// metres, Z up, north is +Y, the middle of the square is 0,0 and the lowest land is height 0
import {M,sample,hash} from "./land.js";
const ROAD={motorway:14,trunk:11,primary:10,secondary:8.5,tertiary:7.5,minor:6,service:4,track:3,raceway:8};
// heights with the water put right: harbours and river mouths carry their sea floor in the height data, so lay those at sea level
export function levels(D,A,n){const H=new Float32Array(n*n),V=new Float32Array(n*n);let lo=1e9,hi=-1e9,deep=0;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=j*n+i,x=Math.round(i/(n-1)*M),y=Math.round(j/(n-1)*M);H[o]=sample(D.H,i/(n-1),j/(n-1));let s=0,k=0;for(let b=-1;b<1;b++)for(let a=-1;a<1;a++){const p=x+a,q=y+b;if(p>=0&&q>=0&&p<M&&q<M){s+=A.mWater[q*M+p];k++}}V[o]=s/k-127;if(V[o]>0&&H[o]<-4)deep++}
 let sea=!!A.sea;if(!sea&&deep>n*n*.004){const S=[];for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){const o=j*n+i;if(V[o]<=0&&(V[o-1]>0||V[o+1]>0||V[o-n]>0||V[o+n]>0))S.push(H[o])}S.sort((a,b)=>a-b);const m=S[S.length>>1];sea=S.length>0&&m>-15&&m<15}   // a deep salt lake far below sea level is left alone
 if(sea)for(let o=0;o<H.length;o++)if(V[o]>0&&H[o]<(A.sea?1.5:12)){H[o]=Math.max(-5,Math.min(H[o],-1));V[o]=-1}else if(H[o]<.3)H[o]=A.sea?Math.max(H[o],-5):.3;
 for(const h of H){lo=Math.min(lo,h);hi=Math.max(hi,h)}return{H,V,sea,z0:sea?0:lo,hi}}
export function siteParts({D,A,km,buildings}){
 const n=161,W=km*1000,c=W/(n-1),{H,V,sea,z0,hi}=levels(D,A,n),parts=[];for(let i=0;i<H.length;i++)H[i]-=z0;
 const X=u=>(u-.5)*W,Y=v=>(.5-v)*W;
 // height of the land model itself at a spot, so draped things sit exactly on its triangles
 const at=(u,v)=>{const x=Math.max(0,Math.min(n-1.0001,u*(n-1))),y=Math.max(0,Math.min(n-1.0001,v*(n-1))),i=x|0,j=y|0,f=x-i,g=y-j,o=j*n+i,a=H[o],b=H[o+1],d=H[o+n],e=H[o+n+1];return f+g<1?a+f*(b-a)+g*(d-a):e+(1-f)*(d-e)+(1-g)*(b-e)};
 const mat=(name,rgb,tex)=>({name,rgb,tex,p:[],t:tex?[]:null}),tri=(m,...q)=>{for(const v of q)m.p.push(v[0],v[1],v[2])};
 {const m=mat("Satellite_photo",[.6,.6,.55],1);const q=(i,j)=>{m.p.push(X(i/(n-1)),Y(j/(n-1)),H[j*n+i]);m.t.push(i/(n-1),1-j/(n-1))};
  for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){q(i,j);q(i,j+1);q(i+1,j);q(i+1,j);q(i,j+1);q(i+1,j+1)}parts.push({name:"Land",mats:[m]})}
 // sides and a flat bottom, so the land becomes one solid piece
 {const m=mat("Earth_brown",[.55,.47,.38]),lo=H.reduce((a,b)=>Math.min(a,b),1e9),B=lo-Math.max(4,W*.03),rim=[];for(let j=0;j<n-1;j++)rim.push([0,j]);for(let i=0;i<n-1;i++)rim.push([i,n-1]);for(let j=n-1;j>0;j--)rim.push([n-1,j]);for(let i=n-1;i>0;i--)rim.push([i,0]);
  rim.forEach(([i,j],k)=>{const[a,b]=rim[(k+1)%rim.length],p=[X(i/(n-1)),Y(j/(n-1))],q=[X(a/(n-1)),Y(b/(n-1))],P=[...p,H[j*n+i]],Q=[...q,H[b*n+a]],p0=[...p,B],q0=[...q,B];tri(m,p0,q0,Q);tri(m,p0,Q,P);tri(m,[0,0,B],q0,p0)});parts.push({name:"Solid base",mats:[m]})}
 {const m=mat("Water_blue",[.36,.58,.70]);
  if(sea){const h=W/2;tri(m,[-h,-h,0],[h,-h,0],[h,h,0]);tri(m,[-h,-h,0],[h,h,0],[-h,h,0])}
  // lakes and rivers: cut the land's own triangles along the water's edge
  const lift=.15,cut=T=>{const o=[];for(let k=0;k<3;k++){const a=T[k],b=T[(k+1)%3],va=V[a[1]*n+a[0]],vb=V[b[1]*n+b[0]],P=([i,j])=>[X(i/(n-1)),Y(j/(n-1)),H[j*n+i]+lift];if(va>0)o.push(P(a));if(va>0!=vb>0){const t=va/(va-vb),p=P(a),q=P(b);o.push(p.map((v,k)=>v+(q[k]-v)*t))}}for(let k=2;k<o.length;k++)tri(m,o[0],o[k-1],o[k])};
  for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){cut([[i,j],[i,j+1],[i+1,j]]);cut([[i+1,j],[i,j+1],[i+1,j+1]])}
  if(m.p.length)parts.push({name:"Water",mats:[m]})}
 {const ribbon=(m,fs,wide)=>{const step=c*.75/W;for(const f of fs){const w=wide(f)/2;for(const r of f.g)for(let i=1;i<r.length;i++){const a=r[i-1],b=r[i];if(!a[2]&&!b[2])continue;const l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<1e-9)continue;const k=Math.max(1,Math.ceil(l/step)),dx=-(b[1]-a[1])/l*w/W,dy=(b[0]-a[0])/l*w/W;
    for(let s=0;s<k;s++){const E=[s/k,(s+1)/k].map(t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);if(E.some(e=>Math.min(e[0]-Math.abs(dx),e[1]-Math.abs(dy))<0||Math.max(e[0]+Math.abs(dx),e[1]+Math.abs(dy))>1))continue;
     if(sea&&E.some(e=>at(...e)<.2))continue;   // tunnels under the harbour
     const z=E.map(e=>Math.max(at(...e),at(e[0]+dx,e[1]+dy),at(e[0]-dx,e[1]-dy))+.25),q=(e,z,g)=>[X(e[0]+dx*g),Y(e[1]+dy*g),z],P=[q(E[0],z[0],1),q(E[0],z[0],-1),q(E[1],z[1],-1),q(E[1],z[1],1)];
     const up=(P[1][0]-P[0][0])*(P[2][1]-P[0][1])-(P[1][1]-P[0][1])*(P[2][0]-P[0][0])>0;if(up){tri(m,P[0],P[1],P[2]);tri(m,P[0],P[2],P[3])}else{tri(m,P[0],P[2],P[1]);tri(m,P[0],P[3],P[2])}}}}},
   r=mat("Road_grey",[.55,.55,.55]),p=mat("Path_sand",[.80,.70,.52]),big=km>5?/motorway|trunk|primary|secondary|tertiary/:/./;
  ribbon(r,A.roads.filter(f=>big.test(f.p.class)),f=>ROAD[f.p.class]||5);if(km<=5)ribbon(p,A.paths,()=>2);const mats=[r,p].filter(m=>m.p.length);if(mats.length)parts.push({name:"Roads",mats})}
 {const b=buildings();if(b){const p=b.geometry.attributes.position.array,col=b.geometry.attributes.color.array,k=W/10,base=(A.sea?0:A.lo)-z0,wall=mat("Walls",[.93,.92,.89]),roofs=new Map();
   for(let o=0;o<p.length;o+=9){const q=[0,3,6].map(i=>[p[o+i]*k,-p[o+i+2]*k,p[o+i+1]*k+base]),u=q[1].map((v,i)=>v-q[0][i]),v=q[2].map((w,i)=>w-q[0][i]),nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0],l=Math.hypot(nx,ny,nz);if(l<1e-4)continue;
    let m=wall;if(nz/l>.25){const g=[0,1,2].map(i=>Math.max(2,Math.min(7,Math.round(col[o+i]*8)))),key=g.join("");m=roofs.get(key);if(!m)roofs.set(key,m=mat("Roof_"+key,g.map(v=>v/8)))}tri(m,...q)}
   b.geometry.dispose();b.material.dispose();const mats=[wall,...roofs.values()].filter(m=>m.p.length);if(mats.length)parts.push({name:"Buildings",mats})}}
 {const m=mat("Leaves_green",[.38,.50,.30]),sp=Math.max(6,W/150),q=Math.floor(W/sp),pts=[];for(let j=0;j<q;j++)for(let i=0;i<q;i++){const u=(i+.15+.7*hash(i,j))/q,v=(j+.15+.7*hash(j+99,i))/q;if(A.tree[Math.min(M-1,v*M|0)*M+Math.min(M-1,u*M|0)]<.45)continue;const z=at(u,v);if(sea&&z<.3)continue;pts.push([u,v,z,hash(i+7,j+3)])}
  const keep=Math.min(1,1500/Math.max(1,pts.length));for(const [i,[u,v,z,s]] of pts.entries()){if(hash(i,41)>keep)continue;const h=6+7*s,r=h*.32,x=X(u),y=Y(v),R=Array.from({length:6},(_,k)=>[x+Math.cos(k*Math.PI/3)*r,y+Math.sin(k*Math.PI/3)*r,z+h*.42]);for(let k=0;k<6;k++){const a=R[k],b=R[(k+1)%6];tri(m,a,b,[x,y,z+h]);tri(m,b,a,[x,y,z])}}
  if(m.p.length)parts.push({name:"Trees",mats:[m]})}
 return{parts,z0,hi,sea,tris:ps=>ps.reduce((a,p)=>a+p.mats.reduce((b,m)=>b+m.p.length/9,0),0)}}
const f3=v=>+v.toFixed(3),esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
// share corners that sit in the same spot
function weld(m){const at=new Map(),V=[],I=[];for(let i=0;i<m.p.length;i+=3){const v=[f3(m.p[i]),f3(m.p[i+1]),f3(m.p[i+2])],k=v.join(" ");let o=at.get(k);if(o==null){o=V.length;at.set(k,o);V.push(k)}I.push(o)}const T=[];for(let i=0;i<I.length;i+=3)if(I[i]!=I[i+1]&&I[i+1]!=I[i+2]&&I[i]!=I[i+2])T.push(i);return{V,I,T}}
export function dae(site,photo){const mats=new Map(),geo=[],nodes=[];
 for(const p of site.parts){p.mats.forEach((m,q)=>{mats.set(m.name,m);const{V,I,T}=weld(m),id=`${p.name.replace(/ /g,"_")}-${q}`,src=(k,a,ps)=>`<source id="${id}-${k}"><float_array id="${id}-${k}-a" count="${a.length*ps.length}">${a.join(" ")}</float_array><technique_common><accessor source="#${id}-${k}-a" count="${a.length}" stride="${ps.length}">${ps.map(s=>`<param name="${s}" type="float"/>`).join("")}</accessor></technique_common></source>`;
   let uv="",ix;if(m.t){const U=[];for(let i=0;i<m.t.length;i+=2)U.push((+m.t[i].toFixed(5))+" "+(+m.t[i+1].toFixed(5)));uv=src("uv",U,["S","T"]);ix=T.flatMap(i=>[I[i],i,I[i+1],i+1,I[i+2],i+2])}else ix=T.flatMap(i=>[I[i],I[i+1],I[i+2]]);
   geo.push(`<geometry id="${id}" name="${id}"><mesh>${src("pos",V,["X","Y","Z"])}${uv}<vertices id="${id}-v"><input semantic="POSITION" source="#${id}-pos"/></vertices><triangles count="${T.length}" material="${m.name}"><input semantic="VERTEX" source="#${id}-v" offset="0"/>${m.t?`<input semantic="TEXCOORD" source="#${id}-uv" offset="1" set="0"/>`:""}<p>${ix.join(" ")}</p></triangles></mesh></geometry>`)});
  nodes.push(`<node id="${p.name.replace(/ /g,"_")}" name="${p.name}">${p.mats.map((m,q)=>`<instance_geometry url="#${p.name.replace(/ /g,"_")}-${q}"><bind_material><technique_common><instance_material symbol="${m.name}" target="#mat-${m.name}">${m.t?'<bind_vertex_input semantic="UVMap" input_semantic="TEXCOORD" input_set="0"/>':""}</instance_material></technique_common></bind_material></instance_geometry>`).join("")}</node>`)}
 const M0=[...mats.values()];return`<?xml version="1.0" encoding="utf-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1"><asset><contributor><author>Terrax, coded by Valerija Morich</author></contributor><created>${new Date().toISOString()}</created><modified>${new Date().toISOString()}</modified><unit name="meter" meter="1"/><up_axis>Z_UP</up_axis></asset>
<library_images><image id="photo" name="photo"><init_from>${photo}</init_from></image></library_images>
<library_effects>${M0.map(m=>`<effect id="fx-${m.name}"><profile_COMMON>${m.t?'<newparam sid="surf"><surface type="2D"><init_from>photo</init_from></surface></newparam><newparam sid="samp"><sampler2D><source>surf</source></sampler2D></newparam>':""}<technique sid="common"><lambert><diffuse>${m.t?'<texture texture="samp" texcoord="UVMap"/>':`<color>${m.rgb.map(v=>v.toFixed(3)).join(" ")} 1</color>`}</diffuse></lambert></technique></profile_COMMON></effect>`).join("")}</library_effects>
<library_materials>${M0.map(m=>`<material id="mat-${m.name}" name="${m.name}"><instance_effect url="#fx-${m.name}"/></material>`).join("")}</library_materials>
<library_geometries>${geo.join("\n")}</library_geometries>
<library_visual_scenes><visual_scene id="scene" name="Terrax">${nodes.join("")}</visual_scene></library_visual_scenes><scene><instance_visual_scene url="#scene"/></scene></COLLADA>`}
export function obj(site,name,photo,lib){const out=[`# Terrax, coded by Valerija Morich`,`# ${String(name).replace(/[\r\n]/g," ")}, metres, Z up, north is +Y`,`mtllib ${lib}`],mats=new Map();let b=0,tb=0;
 for(const p of site.parts){out.push("o "+p.name.replace(/ /g,"_"),"g "+p.name.replace(/ /g,"_"));for(const m of p.mats){mats.set(m.name,m);const{V,I,T}=weld(m);for(const v of V)out.push("v "+v);if(m.t)for(let i=0;i<m.t.length;i+=2)out.push(`vt ${+m.t[i].toFixed(5)} ${+m.t[i+1].toFixed(5)}`);out.push("usemtl "+m.name);
   for(const i of T)out.push("f "+[0,1,2].map(k=>I[i+k]+b+1+(m.t?"/"+(i+k+tb+1):"")).join(" "));b+=V.length;if(m.t)tb+=m.t.length/2}}
 return{obj:out.join("\n")+"\n",mtl:[...mats.values()].map(m=>`newmtl ${m.name}\nKd ${m.t?"1 1 1":m.rgb.map(v=>v.toFixed(3)).join(" ")}\nd 1${m.t?`\nmap_Kd ${photo}`:""}\n`).join("\n")}}
