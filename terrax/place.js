// ---- shows the real place in one piece (not exploded), and its height map: exactly what gets saved for SketchUp and Rhino ----
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
let R,scene,cam,ctl,model,box;
const draw=()=>{if(!R||!box.clientWidth)return;R.setPixelRatio(Math.min(2,devicePixelRatio||1));R.setSize(box.clientWidth,box.clientHeight,false);cam.aspect=box.clientWidth/box.clientHeight;cam.updateProjectionMatrix();R.render(scene,cam)};
export function initPlace(el,canvas){box=el;R=new THREE.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true});R.outputColorSpace=THREE.LinearSRGBColorSpace;R.setClearColor(0xe9eced);scene=new THREE.Scene();cam=new THREE.PerspectiveCamera(32,1,1,1e6);cam.up.set(0,0,1);
 scene.add(new THREE.HemisphereLight(0xffffff,0xb9b4a8,2.2).translateZ(1));scene.children[0].position.set(0,0,1);const s=new THREE.DirectionalLight(0xffffff,1.7);s.position.set(-.6,-.45,.9);scene.add(s);
 ctl=new OrbitControls(cam,canvas);ctl.maxPolarAngle=1.5;ctl.addEventListener("change",draw);new ResizeObserver(draw).observe(el)}
export function home(){if(!model)return;const W=model.userData.W,z=model.userData.mid,k=cam.aspect<1.1?1.1/cam.aspect:1;ctl.target.set(0,0,z);cam.position.set(-W*1.05*k,-W*1.35*k,z+W*1.15*k);ctl.minDistance=W*.05;ctl.maxDistance=W*8;ctl.update();draw()}
export function showPlace(site,photo,W){if(model){scene.remove(model);model.traverse(o=>{if(o.geometry){o.geometry.dispose();o.material.map&&o.material.map.dispose();o.material.dispose()}})}
 model=new THREE.Group();for(const p of site.parts){const g=new THREE.Group();g.name=p.name;for(const m of p.mats){const b=new THREE.BufferGeometry();b.setAttribute("position",new THREE.Float32BufferAttribute(m.p,3));let t=null;if(m.t){b.setAttribute("uv",new THREE.Float32BufferAttribute(m.t,2));t=new THREE.CanvasTexture(photo);t.anisotropy=8}b.computeVertexNormals();g.add(new THREE.Mesh(b,new THREE.MeshLambertMaterial({map:t,color:t?0xffffff:new THREE.Color(...m.rgb),side:THREE.DoubleSide})))}model.add(g)}
 model.userData={W,mid:Math.max(0,(site.hi-site.z0)*.35)};scene.add(model);cam.aspect=(box.clientWidth||1)/(box.clientHeight||1);home()}
export function part(name,on){const g=model&&model.getObjectByName(name);if(g){g.visible=on;draw()}}
export {draw as drawPlace};
