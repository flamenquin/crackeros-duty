// Genera un personaje low-poly con esqueleto y animaciones (formato GLB, sin dependencias). Uso: node tools/crear_personaje.cjs assets/models/personaje_muestra.glb
const fs=require('fs');
const out=process.argv[2];
// ---- esqueleto: [nombre, padre, posición mundo del pivote]
const J=[['Hips',-1,[0,.95,0]],['Spine',0,[0,1.07,0]],['Head',1,[0,1.6,0]],['ArmL',1,[-.27,1.49,0]],['ArmR',1,[.27,1.49,0]],['LegL',0,[-.12,.9,0]],['LegR',0,[.12,.9,0]]];
const ji=n=>J.findIndex(j=>j[0]===n);
// ---- cajas: [centro, tamaño, articulación, material]
const MATS=[{name:'Main',c:[.36,.42,.26,1],m:0,r:.85},{name:'Skin',c:[.85,.66,.5,1],m:0,r:.9},{name:'Dark',c:[.14,.15,.16,1],m:.3,r:.6},{name:'Visor',c:[.1,.16,.22,1],m:.6,r:.2}];
const B=[
 [[0,.98,0],[.42,.2,.25],'Hips',0],[[0,1.3,0],[.46,.5,.26],'Spine',0],[[0,1.32,.02],[.5,.34,.3],'Spine',2],[[0,1.25,-.2],[.3,.4,.12],'Spine',2],
 [[0,1.72,0],[.25,.27,.25],'Head',1],[[0,1.86,0],[.3,.14,.3],'Head',2],[[0,1.89,0],[.26,.1,.26],'Head',0],[[0,1.74,.125],[.2,.07,.03],'Head',3],
 [[-.31,1.28,0],[.12,.5,.12],'ArmL',0],[[-.31,1.0,0],[.1,.1,.1],'ArmL',1],[[.31,1.28,0],[.12,.5,.12],'ArmR',0],[[.31,1.0,0],[.1,.1,.1],'ArmR',1],
 [[-.12,.48,0],[.16,.9,.16],'LegL',0],[[-.12,.05,.06],[.17,.1,.3],'LegL',2],[[.12,.48,0],[.16,.9,.16],'LegR',0],[[.12,.05,.06],[.17,.1,.3],'LegR',2]];
// ---- geometría
const FACES=[[[1,0,0],[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]]],[[-1,0,0],[[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,-1,-1]]],[[0,1,0],[[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]]],[[0,-1,0],[[-1,-1,1],[-1,-1,-1],[1,-1,-1],[1,-1,1]]],[[0,0,1],[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]],[[0,0,-1],[[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]]]];
const prims=MATS.map(()=>({pos:[],nor:[],jt:[],wt:[],idx:[]}));
for(const[c,s,jn,mi] of B){const P=prims[mi],j=ji(jn),base=P.pos.length/3;
  for(const[n,vs] of FACES){const b0=P.pos.length/3;for(const v of vs){P.pos.push(c[0]+v[0]*s[0]/2,c[1]+v[1]*s[1]/2,c[2]+v[2]*s[2]/2);P.nor.push(...n);P.jt.push(j,0,0,0);P.wt.push(1,0,0,0)}P.idx.push(b0,b0+1,b0+2,b0,b0+2,b0+3)}}
// ---- animaciones (rotaciones en X y traslación de la cadera)
const qx=a=>[Math.sin(a/2),0,0,Math.cos(a/2)];
const sam=(dur,n,fn)=>{const t=[],v=[];for(let i=0;i<=n;i++){t.push(dur*i/n);v.push(...fn(i/n))}return{t,v}};
const TAU=Math.PI*2,sin=Math.sin;
const run=(arm,leanArm)=>({dur:.64,ch:{Hips:{trs:sam(.64,16,u=>[0,.95+Math.abs(sin(u*TAU))*.06,0])},Spine:{rot:sam(.64,16,u=>qx(.12+.02*sin(u*TAU*2)))},
  LegL:{rot:sam(.64,16,u=>qx(.95*sin(u*TAU)))},LegR:{rot:sam(.64,16,u=>qx(-.95*sin(u*TAU)))},
  ArmL:{rot:sam(.64,16,u=>qx(leanArm?-1.3+.05*sin(u*TAU*2):-.8*sin(u*TAU)*-1*-1))},ArmR:{rot:sam(.64,16,u=>qx(leanArm?-1.45+.05*sin(u*TAU*2):.8*sin(u*TAU)))}}});
const ANIM={
 Idle:{dur:2,ch:{Spine:{rot:sam(2,8,u=>qx(.02*sin(u*TAU)))},Head:{rot:sam(2,8,u=>qx(-.02*sin(u*TAU)))},ArmL:{rot:sam(2,8,u=>qx(.04*sin(u*TAU)))},ArmR:{rot:sam(2,8,u=>qx(-.04*sin(u*TAU)))}}},
 Idle_Shoot:{dur:2,ch:{Spine:{rot:sam(2,8,u=>qx(.02*sin(u*TAU)))},ArmL:{rot:sam(2,8,u=>qx(-1.3+.02*sin(u*TAU)))},ArmR:{rot:sam(2,8,u=>qx(-1.45+.02*sin(u*TAU)))}}},
 Run:run(0,false),Run_Shoot:run(0,true),Run_Gun:run(0,true),
 Death:{dur:1,loop:false,ch:{Hips:{rot:sam(1,10,u=>qx(-Math.PI/2*.97*(u*u*(3-2*u)))),trs:sam(1,10,u=>{const e=u*u*(3-2*u);return[0,.95-.78*e,-.25*e]})},LegL:{rot:sam(1,10,u=>qx(.5*u))},LegR:{rot:sam(1,10,u=>qx(-.3*u))},ArmL:{rot:sam(1,10,u=>qx(-1.1*u))},ArmR:{rot:sam(1,10,u=>qx(-.7*u))}}}};
// ---- ensamblado del glTF
const bin=[];let off=0;const views=[],acc=[];
const add=(arr,Type,target,compType,type,extra)=>{const t=new Type(arr),buf=Buffer.from(t.buffer);while(off%4){bin.push(Buffer.alloc(1));off++}
  views.push({buffer:0,byteOffset:off,byteLength:buf.length,...(target?{target}:{})});bin.push(buf);off+=buf.length;acc.push({bufferView:views.length-1,componentType:compType,count:arr.length/(type==='VEC3'?3:type==='VEC4'?4:type==='MAT4'?16:1),type,...extra});return acc.length-1};
const mm=(a,n)=>{const mn=Array(n).fill(1e9),mx=Array(n).fill(-1e9);for(let i=0;i<a.length;i+=n)for(let k=0;k<n;k++){mn[k]=Math.min(mn[k],a[i+k]);mx[k]=Math.max(mx[k],a[i+k])}return{min:mn,max:mx}};
const primitives=prims.map((P,i)=>({attributes:{POSITION:add(P.pos,Float32Array,34962,5126,'VEC3',mm(P.pos,3)),NORMAL:add(P.nor,Float32Array,34962,5126,'VEC3'),JOINTS_0:add(P.jt,Uint8Array,34962,5121,'VEC4'),WEIGHTS_0:add(P.wt,Float32Array,34962,5126,'VEC4')},indices:add(P.idx,Uint16Array,34963,5123,'SCALAR'),material:i}));
const ibm=[];for(const j of J)ibm.push(1,0,0,0,0,1,0,0,0,0,1,0,-j[2][0],-j[2][1],-j[2][2],1);
const ibmA=add(ibm,Float32Array,null,5126,'MAT4');
// nodos: 0 armadura, 1..7 articulaciones, 8 malla
const nodes=[{name:'CharacterArmature',children:[1]}];
J.forEach((j,i)=>{const p=j[1]<0?[0,0,0]:J[j[1]][2],tr=[j[2][0]-p[0],j[2][1]-p[1],j[2][2]-p[2]];nodes.push({name:j[0],translation:tr,rotation:[0,0,0,1],children:J.map((q,k)=>q[1]===i?k+1:-1).filter(k=>k>=0)})});
nodes.push({name:'Character',mesh:0,skin:0});
const nodeOf=n=>ji(n)+1,anims=[];
for(const[name,A] of Object.entries(ANIM)){const samplers=[],channels=[];
  for(const[jn,c] of Object.entries(A.ch)){const base=J[ji(jn)][2],p=J[ji(jn)][1]<0?[0,0,0]:J[J[ji(jn)][1]][2];
    for(const[kind,d] of Object.entries(c)){const inA=add(d.t,Float32Array,null,5126,'SCALAR',mm(d.t,1));
      const vals=kind==='trs'?d.v.map((x,i)=>x-p[i%3]):d.v;const outA=add(vals,Float32Array,null,5126,kind==='rot'?'VEC4':'VEC3');samplers.push({input:inA,output:outA,interpolation:'LINEAR'});channels.push({sampler:samplers.length-1,target:{node:nodeOf(jn),path:kind==='rot'?'rotation':'translation'}})}}
  anims.push({name:'CharacterArmature|'+name,samplers,channels})}
const gltf={asset:{version:'2.0',generator:'crackeros-duty procedural'},scene:0,scenes:[{nodes:[0,J.length+1]}],nodes,skins:[{inverseBindMatrices:ibmA,joints:J.map((_,i)=>i+1),skeleton:1}],
 meshes:[{name:'Character',primitives}],materials:MATS.map(m=>({name:m.name,pbrMetallicRoughness:{baseColorFactor:m.c,metallicFactor:m.m,roughnessFactor:m.r}})),animations:anims,accessors:acc,bufferViews:views,buffers:[{byteLength:0}]};
let binBuf=Buffer.concat(bin);while(binBuf.length%4)binBuf=Buffer.concat([binBuf,Buffer.alloc(1)]);gltf.buffers[0].byteLength=binBuf.length;
let js=Buffer.from(JSON.stringify(gltf));while(js.length%4)js=Buffer.concat([js,Buffer.from(' ')]);
const hd=Buffer.alloc(12);hd.writeUInt32LE(0x46546C67,0);hd.writeUInt32LE(2,4);hd.writeUInt32LE(12+8+js.length+8+binBuf.length,8);
const c1=Buffer.alloc(8);c1.writeUInt32LE(js.length,0);c1.writeUInt32LE(0x4E4F534A,4);const c2=Buffer.alloc(8);c2.writeUInt32LE(binBuf.length,0);c2.writeUInt32LE(0x004E4942,4);
fs.writeFileSync(out,Buffer.concat([hd,c1,js,c2,binBuf]));console.log('GLB',out,fs.statSync(out).size,'bytes',anims.length,'animaciones');
