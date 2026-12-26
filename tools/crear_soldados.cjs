// Genera los cinco soldados low-poly del juego (GLB con esqueleto y animaciones, sin dependencias).
// Uso: node tools/crear_soldados.cjs assets/models
// El personaje mira hacia +Z; su derecha es -X. En reposo todos los huesos están alineados con los ejes del mundo.
const fs=require('fs'),path=require('path'),OUT=process.argv[2]||'assets/models';
const {PI,sin,cos,abs,hypot,sqrt,max,min,acos}=Math,TAU=PI*2,D=PI/180;
// ---------- vectores y cuaterniones ----------
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>hypot(...a),nrm=a=>{const l=len(a)||1;return mul(a,1/l)},mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const qm=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],
 qi=q=>[-q[0],-q[1],-q[2],q[3]],qr=(q,v)=>{const t=mul(cross(q,v),2);return add(add(v,mul(t,q[3])),cross(q,t))},ax=(i,a)=>{const q=[0,0,0,cos(a*D/2)];q[i]=sin(a*D/2);return q},
 eu=(x=0,y=0,z=0)=>qm(qm(ax(1,y),ax(0,x)),ax(2,z));   // grados
const qBasis=(X,Y,Z)=>{const m=[X[0],Y[0],Z[0],X[1],Y[1],Z[1],X[2],Y[2],Z[2]],t=m[0]+m[4]+m[8];let s;
  if(t>0){s=sqrt(t+1)*2;return[(m[7]-m[5])/s,(m[2]-m[6])/s,(m[3]-m[1])/s,s/4]}
  if(m[0]>m[4]&&m[0]>m[8]){s=sqrt(1+m[0]-m[4]-m[8])*2;return[s/4,(m[1]+m[3])/s,(m[2]+m[6])/s,(m[7]-m[5])/s]}
  if(m[4]>m[8]){s=sqrt(1+m[4]-m[0]-m[8])*2;return[(m[1]+m[3])/s,s/4,(m[5]+m[7])/s,(m[2]-m[6])/s]}
  s=sqrt(1+m[8]-m[0]-m[4])*2;return[(m[2]+m[6])/s,(m[5]+m[7])/s,s/4,(m[3]-m[1])/s]};
// ---------- esqueleto ----------
const J=[['Hips',null,[0,.95,0]],['Spine','Hips',[0,1.06,0]],['Chest','Spine',[0,1.24,0]],['Neck','Chest',[0,1.51,0]],['Head','Neck',[0,1.58,.01]],['Gun','Chest',[-.12,1.3,.3]]];
for(const[s,k] of[['L',1],['R',-1]])J.push(['Arm'+s,'Chest',[.205*k,1.45,0]],['Fore'+s,'Arm'+s,[.205*k,1.16,0]],['Hand'+s,'Fore'+s,[.205*k,.9,0]],['Leg'+s,'Hips',[.1*k,.91,0]],['Shin'+s,'Leg'+s,[.1*k,.5,0]],['Foot'+s,'Shin'+s,[.1*k,.09,0]]);
const JI={},JP={};J.forEach((j,i)=>{JI[j[0]]=i;JP[j[0]]=j[2]});
// ---------- constructor de malla: caras con color por cara y pesos por vértice ----------
const lin=h=>[16,8,0].map(s=>{const c=(h>>s&255)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4});
let parts;   // cada parte: {mat, tris:[[{p,w},{p,w},{p,w},color]]}
const W=w=>typeof w==='string'?{[w]:1}:w;
let seed=1;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const begin=mat=>{const P={mat,tris:[]};parts.push(P);return P};
const face=(P,vs,col,ref)=>{const n=cross(sub(vs[1].p,vs[0].p),sub(vs[2].p,vs[0].p)),c=mul(vs.reduce((a,v)=>add(a,v.p),[0,0,0]),1/vs.length);if(dot(n,sub(c,ref))<0)vs=vs.slice().reverse();
  for(let i=1;i<vs.length-1;i++){const t=[vs[0],vs[i],vs[i+1]];if(len(cross(sub(t[1].p,t[0].p),sub(t[2].p,t[0].p)))>1e-9)P.tris.push([...t,col])}};
// revolución de anillos horizontales: r=[y,rx,rz,pesos,cx,cz]; o.sq redondea hacia cuadrado, o.camo salpica el color
function loft(mat,rings,N,col,o={}){const P=begin(mat),R=rings.map(r=>{const vs=[];for(let i=0;i<N;i++){const a=(i+.5)/N*TAU,e=o.sq||1,c=cos(a),s=sin(a),x=Math.sign(c)*abs(c)**e,z=Math.sign(s)*abs(s)**e;let p=[(r[4]||0)+x*r[1],r[0],(r[5]||0)+z*r[2]];if(o.xf)p=o.xf(p);let w=typeof r[3]==='function'?r[3](p):W(r[3]);vs.push({p,w})}let c=[r[4]||0,r[0],r[5]||0];return{vs,c:o.xf?o.xf(c):c,w:typeof r[3]==='function'?r[3]([0,r[0],0]):W(r[3])}});
  for(let k=0;k<R.length-1;k++)for(let i=0;i<N;i++){const j=(i+1)%N;if(o.skip&&o.skip(k,i))continue;face(P,[R[k].vs[i],R[k].vs[j],R[k+1].vs[j],R[k+1].vs[i]],o.camo?camo(R[k].vs[i].p,col):col,mix(R[k].c,R[k+1].c,.5))}
  const mid=mix(R[0].c,R[R.length-1].c,.5);if(o.cap!==0){face(P,R[0].vs,col,mid);face(P,R[R.length-1].vs,o.camo?camo(R[R.length-1].vs[0].p,col):col,mid)}return P}
const camo=(p,c)=>{const v=sin(p[0]*19+p[1]*11+1)+sin(p[2]*23-p[1]*17)+sin(p[1]*29+p[0]*13+2);return v>.9?mul(c,.62):v<-.9?mul(c,1.28):c};
// caja con aristas biseladas (b=0: caja simple); o.r rotación en grados, o.t estrechamiento superior
function box(mat,c,s,w,col,b=0,o={}){const P=begin(mat),h=mul(s,.5),q=o.r?eu(...o.r):null,ww=W(w),t=o.t||0,
   V=(x,y,z)=>{const k=1-t*(y/h[1]+1)/2;let p=[x*k,y,z*k];if(q)p=qr(q,p);p=add(p,c);if(o.xf)p=o.xf(p);return{p,w:ww}};const C=o.xf?o.xf(c):c,S=[-1,1];
  if(!b){const v=(x,y,z)=>V(x*h[0],y*h[1],z*h[2]);for(const k of S){face(P,[v(k,-1,-1),v(k,1,-1),v(k,1,1),v(k,-1,1)],col,C);face(P,[v(-1,k,-1),v(1,k,-1),v(1,k,1),v(-1,k,1)],col,C);face(P,[v(-1,-1,k),v(1,-1,k),v(1,1,k),v(-1,1,k)],col,C)}return P}
  const g=mul([1,1,1],b),i=sub(h,g),v=(a,x,y,z)=>V(x*(a===0?h[0]:i[0]),y*(a===1?h[1]:i[1]),z*(a===2?h[2]:i[2]));
  for(const k of S){face(P,[v(0,k,-1,-1),v(0,k,1,-1),v(0,k,1,1),v(0,k,-1,1)],col,C);face(P,[v(1,-1,k,-1),v(1,1,k,-1),v(1,1,k,1),v(1,-1,k,1)],col,C);face(P,[v(2,-1,-1,k),v(2,1,-1,k),v(2,1,1,k),v(2,-1,1,k)],col,C)}
  for(const x of S)for(const y of S){face(P,[v(0,x,y,-1),v(0,x,y,1),v(1,x,y,1),v(1,x,y,-1)],col,C);face(P,[v(1,-1,x,y),v(1,1,x,y),v(2,1,x,y),v(2,-1,x,y)],col,C);face(P,[v(0,x,-1,y),v(0,x,1,y),v(2,x,1,y),v(2,x,-1,y)],col,C);for(const z of S)face(P,[v(0,x,y,z),v(1,x,y,z),v(2,x,y,z)],col,C)}return P}
// ---------- cuerpo común ----------
const U='Main',G='Gear',K={skin:lin(0xc68e66),dk:lin(0x202327),bk:lin(0x121416),strap:lin(0x3b3a30),tan:lin(0x8d7a55),olive:lin(0x565c3c),boot:lin(0x2c221a),steel:lin(0x5b6167),gun:lin(0x25282c),wood:lin(0x5e3a20),gold:lin(0xe0a92c),red:lin(0x9c1f22),glass:lin(0x15333f),lens:lin(0x3fa7c4),white:lin(0xe8e4da),sole:lin(0x17130f)},ONE=[.86,.86,.86];
const side=[['L',1],['R',-1]];
function body(o){const b=o.bulk||1,cu=ONE;   // b: corpulencia
  loft(U,[[.82,.135*b,.105*b,'Hips'],[.9,.168*b,.125*b,'Hips'],[1.0,.158*b,.115*b,{Hips:.7,Spine:.3}],[1.1,.15*b,.108*b,'Spine'],[1.22,.168*b,.118*b,{Spine:.4,Chest:.6}],[1.36,.192*b,.128*b,'Chest'],[1.45,.18*b,.115*b,'Chest'],[1.505,.085,.08,'Chest']],10,cu,{camo:o.camo,sq:.88});
  loft(G,[[1.47,.066,.066,'Neck',0,0],[1.6,.06,.064,{Neck:.4,Head:.6},0,.008]],8,o.neck||K.skin,{cap:0});
  for(const[s,k] of side){const A='Arm'+s,F='Fore'+s,H='Hand'+s,x=.205*k,L='Leg'+s,S='Shin'+s,T='Foot'+s,lx=.1*k,sl=o.sleeves===0;
    loft(U,[[1.5,.04*b,.05*b,{Chest:.6,[A]:.4},x*.86],[1.465,.074*b,.075*b,{Chest:.25,[A]:.75},x*.99],[1.38,.07*b,.072*b,A,x*1.03],[1.24,.058*b,.062*b,A,x*1.02],[1.16,.054*b,.057*b,{[A]:.5,[F]:.5},x],...(sl?[[1.135,.057*b,.06*b,F,x]]:[[1.08,.054*b,.056*b,F,x],[.945,.042*b,.044*b,F,x]])],8,cu,{camo:o.camo});
    if(sl)loft(G,[[1.16,.044,.047,{[A]:.4,[F]:.6},x],[1.08,.047,.049,F,x],[.93,.034,.036,F,x]],7,K.skin,{cap:0});
    // guante: palma, dedos cerrados y pulgar
    loft(G,[[.96,.045,.046,F,x],[.925,.043,.044,{[F]:.4,[H]:.6},x]],7,o.glove||K.dk);box(G,[x,.875,.004],[.058,.09,.08],H,o.glove||K.dk,.014);box(G,[x-.012*k,.825,.026],[.06,.05,.055],H,o.glove||K.dk,.012);box(G,[x-.034*k,.868,.036],[.024,.055,.026],H,o.glove||K.dk,.007);
    loft(U,[[.93,.075*b,.1*b,{Hips:.6,[L]:.4},lx*.85],[.84,.092*b,.107*b,L,lx*1.02],[.68,.082*b,.09*b,L,lx*1.03],[.55,.066*b,.074*b,L,lx],[.5,.064*b,.072*b,{[L]:.5,[S]:.5},lx,.004],[.44,.062*b,.07*b,S,lx],[.32,.066*b,.074*b,S,lx,-.008],[.22,.06*b,.064*b,S,lx,-.004]],8,cu,{camo:o.camo});
    loft(G,[[.25,.058*b,.062*b,S,lx,-.002],[.23,.062*b,.066*b,S,lx,-.002],[.13,.05,.058,{[S]:.6,[T]:.4},lx,.002],[.06,.052,.07,T,lx,.01]],8,o.boot||K.boot);
    box(G,[lx,.06,.065],[.1,.08,.25],T,o.boot||K.boot,.024,{t:.12});box(G,[lx,.014,.064],[.08,.028,.225],T,K.sole)}
  // cabeza: cráneo, mandíbula, nariz, orejas, ojos y cejas
  if(o.head!==0){loft(G,[[1.562,.05,.052,'Head',0,.035],[1.59,.078,.084,'Head',0,.022],[1.65,.092,.1,'Head',0,.012],[1.72,.096,.108,'Head',0,.006],[1.78,.086,.098,'Head',0,.002],[1.81,.05,.058,'Head']],10,K.skin,{sq:.9});
    box(G,[0,1.672,.118],[.026,.045,.034],'Head',mul(K.skin,.92),0,{t:.4});for(const k of[-1,1]){box(G,[.039*k,1.7,.106],[.03,.017,.012],'Head',K.white);box(G,[.037*k,1.7,.1115],[.014,.017,.008],'Head',K.bk);box(G,[.04*k,1.72,.108],[.04,.011,.016],'Head',lin(0x2a1b12),0,{r:[0,0,9*k]});box(G,[.097*k,1.682,.004],[.018,.05,.034],'Head',K.skin)}box(G,[0,1.63,.107],[.046,.009,.014],'Head',lin(0x7a4636))}}
// bandolera/cinturón con hebilla
const belt=(b,c=K.strap)=>{loft(G,[[.965,.172*b,.128*b,'Hips'],[1.01,.17*b,.126*b,'Hips']],10,c,{sq:.88});box(G,[0,.988,.128*b],[.05,.04,.014],'Hips',K.steel)};
// ---------- armas (eje +Z hacia la boca; origen en la empuñadura) ----------
const gx=p=>add(p,JP.Gun),gb=(c,s,col,b=0,r)=>box(G,c,s,'Gun',col,b,{xf:gx,r}),tube=(z0,z1,r,col,y=.05,n=7,x=0)=>loft(G,[[z0,r,r,'Gun'],[z1,r,r,'Gun']],n,col,{xf:p=>gx([x+p[0],y+p[2],p[1]])});
const GUN={
 rifle(){gb([0,.045,.03],[.042,.075,.25],K.gun,.008);gb([0,.045,.25],[.046,.056,.22],K.steel,.01);tube(.34,.52,.0105,K.bk);tube(.5,.56,.017,K.bk);gb([0,-.035,-.03],[.032,.1,.045],K.dk,.008,[18,0,0]);gb([0,-.05,.085],[.028,.15,.055],K.dk,.006,[-10,0,0]);gb([0,.04,-.16],[.03,.03,.15],K.gun);gb([0,.02,-.235],[.036,.115,.05],K.dk,.01);gb([0,.092,.04],[.026,.018,.26],K.bk);gb([0,.122,.03],[.038,.045,.07],K.dk,.008);gb([0,.122,.067],[.026,.03,.005],K.lens);return{fore:[0,.02,.235],stock:-.26}},
 smg(){gb([0,.045,.03],[.044,.08,.22],K.gun,.01);gb([0,.045,.18],[.042,.05,.11],K.dk,.01);tube(.22,.3,.017,K.bk);gb([0,-.035,-.02],[.032,.1,.042],K.dk,.008,[16,0,0]);gb([0,-.075,.09],[.026,.2,.036],K.bk,.005,[-8,0,0]);gb([0,.06,-.13],[.014,.014,.16],K.steel);gb([0,.025,-.21],[.026,.09,.018],K.dk);gb([0,.105,.05],[.028,.032,.05],K.bk,.006);return{fore:[0,.015,.175],stock:-.22}},
 sniper(){gb([0,.045,.06],[.04,.065,.34],K.olive,.012);gb([0,.03,-.17],[.036,.09,.2],K.olive,.014);gb([0,.02,-.275],[.038,.12,.03],K.bk,.006);gb([0,.045,.3],[.036,.045,.2],K.olive,.01);tube(.38,.82,.0125,K.gun);gb([0,.036,.37],[.055,.024,.03],K.steel);tube(.8,.89,.021,K.bk);gb([0,-.035,-.03],[.034,.1,.046],K.olive,.01,[20,0,0]);gb([0,-.02,.1],[.028,.07,.06],K.bk);tube(-.05,.2,.018,K.bk,.125,8);tube(.18,.26,.027,K.bk,.125,8);tube(-.1,-.04,.024,K.bk,.125,8);tube(.258,.263,.022,K.lens,.125,8);gb([0,.095,.06],[.016,.03,.1],K.bk);for(const k of[-1,1])gb([.02*k,.03,.44],[.01,.012,.17],K.steel);return{fore:[0,.018,.25],stock:-.29}},
 lmg(){gb([0,.05,.04],[.062,.1,.34],K.gun,.012);gb([0,.045,.27],[.06,.07,.18],K.dk,.014);tube(.34,.66,.016,K.gun);tube(.62,.7,.025,K.bk);gb([.045,-.075,.09],[.13,.15,.13],K.olive,.014);gb([.045,.004,.09],[.1,.02,.05],K.gold);gb([0,-.035,-.05],[.036,.1,.048],K.dk,.008,[18,0,0]);gb([0,.03,-.2],[.042,.1,.16],K.dk,.014);gb([0,.12,.06],[.022,.02,.18],K.bk);gb([0,.145,.12],[.02,.04,.02],K.bk);for(const k of[-1,1])gb([.026*k,.028,.46],[.012,.014,.2],K.steel);return{fore:[0,.012,.27],stock:-.28}},
 pistol(){gb([0,.045,.07],[.034,.05,.25],K.gold,.008);gb([0,.012,.06],[.03,.03,.19],K.steel,.005);gb([0,-.04,-.02],[.034,.11,.05],K.wood,.01,[14,0,0]);tube(.18,.205,.012,K.bk,.045);return{fore:[.028,-.045,.005],stock:-.05,pistol:1}}};
// ---------- las cinco clases ----------
const helmet=(c,o={})=>{const s=o.s||1;loft(G,[[1.695,.122*s,.137*s,'Head',0,-.004],[1.74,.128*s,.142*s,'Head',0,-.006],[1.8,.118*s,.132*s,'Head',0,-.006],[1.85,.088*s,.1*s,'Head',0,-.006],[1.875,.04*s,.046*s,'Head',0,-.006]],12,c);box(G,[0,1.735,.136*s],[.17,.02,.05],'Head',mul(c,.8),.006,{r:[12,0,0]})};
const CLS={
 asalto:{gun:'rifle',camo:1,make(){const c=K.olive,v=K.tan;body({camo:1});belt(1);
   helmet(c);for(const k of[-1,1]){box(G,[.124*k,1.735,.0],[.022,.03,.12],'Head',K.dk);box(G,[.112*k,1.665,-.005],[.036,.075,.06],'Head',K.dk,.01);box(G,[.09*k,1.62,.03],[.012,.09,.014],'Head',K.strap,0,{r:[-20,0,14*k]})}box(G,[0,1.79,.136],[.05,.05,.02],'Head',K.dk);
   loft(G,[[1.765,.134,.148,'Head',0,-.006],[1.79,.13,.144,'Head',0,-.006]],12,K.strap);box(G,[0,1.815,.128],[.16,.055,.045],'Head',K.dk,.014,{r:[-18,0,0]});box(G,[0,1.816,.148],[.135,.036,.014],'Head',K.lens,0,{r:[-18,0,0]});
   box(G,[0,1.3,.115],[.28,.3,.07],'Chest',v,.022);box(G,[0,1.3,-.115],[.28,.31,.06],'Chest',v,.022);for(const k of[-1,1]){box(G,[.105*k,1.46,0],[.062,.035,.24],'Chest',v,.01);box(G,[.165*k,1.2,0],[.035,.12,.2],'Chest',v,.012)}
   for(const x of[-.088,0,.088]){box(G,[x,1.2,.166],[.076,.13,.042],'Chest',mul(v,.8),.01);box(G,[x,1.262,.17],[.07,.03,.048],'Chest',mul(v,.62))}box(G,[-.08,1.38,.158],[.07,.07,.026],'Chest',K.dk,.008);box(G,[.09,1.37,.155],[.075,.04,.012],'Chest',K.strap);box(G,[-.09,1.47,.1],[.012,.13,.012],'Chest',K.bk);
   box(G,[0,1.29,-.185],[.25,.29,.1],'Chest',mul(v,.85),.03);box(G,[0,1.21,-.245],[.18,.12,.04],'Chest',mul(v,.7),.014);loft(G,[[-.14,.045,.045,'Chest'],[.14,.045,.045,'Chest']],8,c,{xf:p=>[p[1],1.47+p[0],-.19+p[2]]});
   for(const[s,k] of side){box(G,[.1*k,.505,.07],[.105,.13,.035],{['Shin'+s]:.7,['Leg'+s]:.3},K.dk,.014);box(G,[.205*k*1.1,1.14,-.045],[.085,.09,.035],{['Fore'+s]:.6,['Arm'+s]:.4},K.dk,.012)}
   box(G,[-.2,.8,.0],[.035,.16,.09],'LegR',K.dk,.01);box(G,[.19,.9,.02],[.05,.12,.1],'Hips',mul(v,.8),.014)}},
 explorador:{gun:'smg',make(){const c=lin(0x6b6b4a),sh=lin(0xa8956a);body({sleeves:0,glove:lin(0x4a3d2c),boot:lin(0x6a5236)});belt(1,lin(0x5a4329));
   loft(G,[[1.735,.106,.118,'Head',0,.002],[1.775,.108,.12,'Head',0,0],[1.825,.1,.112,'Head',0,-.002],[1.858,.066,.074,'Head',0,-.002]],11,c);box(G,[0,1.748,.155],[.155,.014,.12],'Head',mul(c,.8),.004,{r:[14,0,0]});box(G,[0,1.79,.117],[.06,.04,.012],'Head',lin(0x2c2e22));
   for(const k of[-1,1])box(G,[.11*k,1.685,0],[.04,.075,.062],'Head',K.dk,.014);loft(G,[[-.112,.012,.018,'Head'],[-.06,.012,.018,'Head',.1],[0,.012,.018,'Head',.142],[.06,.012,.018,'Head',.1],[.112,.012,.018,'Head']],5,K.dk,{xf:p=>[p[1],1.735+p[0],p[2]]});box(G,[.075,1.635,.1],[.07,.008,.008],'Head',K.dk,0,{r:[0,35,0]});
   loft(G,[[1.44,.15,.13,'Chest',0,.012],[1.49,.128,.125,'Chest',0,.018],[1.535,.105,.112,'Neck',0,.018],[1.575,.094,.1,{Neck:.4,Head:.6},0,.02]],9,sh,{});box(G,[.02,1.4,.13],[.15,.12,.02],'Chest',mul(sh,.88),.004,{r:[-10,0,45]});
   for(const k of[-1,1]){box(G,[.1*k,1.36,.0],[.04,.2,.262],'Chest',K.strap,.006);box(G,[.075*k,1.21,.135],[.11,.12,.045],'Chest',lin(0x5d5a3a),.012);box(G,[.075*k,1.265,.14],[.112,.03,.048],'Chest',lin(0x47452c))}
   box(G,[.02,1.27,-.17],[.24,.26,.13],'Chest',lin(0x6d5c3a),.034);box(G,[.02,1.38,-.17],[.25,.06,.15],'Chest',lin(0x57482c),.018);box(G,[.17,1.24,-.17],[.05,.16,.09],'Chest',lin(0x57482c),.014);
   loft(G,[[-.16,.05,.05,'Chest'],[.16,.05,.05,'Chest']],8,lin(0x4d5a3e),{xf:p=>[p[1]+.02,1.12+p[0],-.17+p[2]]});box(G,[-.175,.86,.05],[.05,.1,.09],'Hips',lin(0x5a4329),.014);box(G,[.17,.78,.0],[.03,.18,.05],'LegL',K.dk,.006);
   loft(G,[[1.05,.05,.052,'ForeL',.205],[1.03,.05,.052,'ForeL',.205]],7,K.bk);box(G,[.254,1.04,0],[.012,.035,.035],'ForeL',K.lens)}},
 francotirador:{gun:'sniper',camo:1,make(){const c=lin(0x4f5a34),c2=lin(0x6f6a3e),c3=lin(0x39432a);body({camo:1,head:1,glove:lin(0x3f4630)});belt(1);
   loft(G,[[1.55,.075,.075,'Head',0,.02],[1.585,.098,.108,'Head',0,.018],[1.66,.104,.118,'Head',0,.014],[1.678,.09,.128,'Head',0,.012]],10,K.strap);box(G,[0,1.655,.124],[.05,.05,.05],'Head',K.strap,.014);loft(G,[[1.6,.106,.112,'Head',0,-.012],[1.7,.113,.122,'Head',0,-.012],[1.8,.106,.118,'Head',0,-.012]],12,mul(c3,.5),{cap:0,skip:(k,i)=>i>=1&&i<=4});for(const k of[-1,1])box(G,[.107*k,1.7,.062],[.03,.2,.07],'Head',mul(c3,.6),.008);   // braga sobre la boca
   loft(G,[[1.5,.15,.135,{Neck:.5,Chest:.5},0,-.03],[1.6,.128,.125,'Head',0,-.028],[1.7,.13,.142,'Head',0,-.018],[1.79,.122,.138,'Head',0,-.012],[1.85,.09,.108,'Head',0,-.012],[1.885,.034,.05,'Head',0,-.03]],12,c,{camo:1,cap:0,skip:(k,i)=>(i>=1&&i<=4)&&k===2||k===1&&(i===2||i===3)});
   loft(G,[[1.775,.105,.045,'Head',0,.105],[1.815,.1,.04,'Head',0,.095]],10,c3);
   // capa sobre los hombros que cae por la espalda
   const cw=p=>p[0]>.12?{Chest:.45,ArmL:.55}:p[0]<-.12?{Chest:.45,ArmR:.55}:{Chest:1};
   loft(G,[[1.545,.115,.11,'Chest',0,-.01],[1.5,.2,.15,cw,0,-.015],[1.42,.275,.18,cw,0,-.02],[1.3,.29,.2,cw,0,-.03]],12,c,{camo:1,cap:0});
   loft(G,[[1.4,.2,.05,'Chest',0,-.15],[1.15,.22,.05,'Chest',0,-.19],[.9,.24,.045,{Spine:.5,Hips:.5},0,-.22],[.62,.25,.035,'Hips',0,-.25]],9,c3,{camo:1});
   // jirones de camuflaje
   seed=77;for(let i=0;i<46;i++){const a=rnd()*TAU,y=1.3+rnd()*.22,r=1-(y-1.3)*1.7,x=cos(a)*.285*r,z=-.03+sin(a)*.195*r;box(G,[x,y,z],[.022,.085+rnd()*.06,.008],cw([x,y,z]),[c,c2,c3][i%3],0,{r:[(rnd()-.5)*40,90-a/D,(rnd()-.5)*50]})}
   for(let i=0;i<20;i++){const a=PI+rnd()*PI,y=1.62+rnd()*.23,r=y>1.78?.75:1;box(G,[cos(a)*.13*r,y,-.02+sin(a)*.14*r],[.02,.075,.008],'Head',[c2,c3,c][i%3],0,{r:[rnd()*30,90-a/D,(rnd()-.5)*60]})}
   for(let i=0;i<14;i++)box(G,[(rnd()-.5)*.44,.62+rnd()*.5,-.245+(rnd())*.03],[.024,.12,.008],'Hips',[c2,c][i%2],0,{r:[8,0,(rnd()-.5)*50]});
   for(const[s,k] of side)for(let i=0;i<5;i++)box(G,[k*(.165+rnd()*.02),.6+rnd()*.25,(rnd()-.5)*.12],[.008,.1,.022],'Leg'+s,[c2,c3][i%2],0,{r:[0,0,k*12]});box(G,[-.19,.86,.03],[.05,.13,.09],'Hips',K.strap,.012)}},
 pesado:{gun:'lmg',make(){const p=lin(0x33383e),p2=lin(0x4b525a),y=lin(0xc98a1c),b=1.2;body({bulk:b,head:0,glove:K.bk,neck:K.bk,boot:K.bk});belt(1.24,K.bk);
   // casco integral con visera
   loft(G,[[1.55,.105,.11,'Head',0,.012],[1.6,.13,.145,'Head',0,.008],[1.7,.145,.16,'Head'],[1.79,.138,.152,'Head',0,-.002],[1.86,.105,.118,'Head',0,-.004],[1.895,.05,.058,'Head',0,-.004]],12,p);box(G,[0,1.715,.13],[.225,.062,.075],'Head',K.bk,.018);box(G,[0,1.717,.164],[.19,.034,.014],'Head',lin(0xd8571c));box(G,[0,1.62,.145],[.11,.075,.06],'Head',p2,.02);for(const k of[-1,1]){loft(G,[[-.02,.026,.026,'Head'],[.02,.026,.026,'Head']],8,K.bk,{xf:q=>[.05*k+q[0],1.605+q[2],.178+q[1]]});box(G,[.142*k,1.69,0],[.03,.09,.09],'Head',p2,.012)}box(G,[0,1.875,-.005],[.04,.03,.2],'Head',p2,.01);
   // coraza, gola y placas
   loft(G,[[1.44,.21,.18,'Chest'],[1.56,.185,.17,'Chest',0,-.01]],10,p2,{sq:.85});box(G,[0,1.325,.14],[.38,.27,.1],'Chest',p,.04);box(G,[0,1.35,.196],[.2,.13,.02],'Chest',p2,.008);box(G,[0,1.35,.208],[.12,.02,.008],'Chest',y);box(G,[0,1.14,.135],[.32,.11,.075],'Spine',p2,.024);box(G,[0,1.04,.135],[.28,.09,.07],'Hips',p,.022);
   box(G,[0,1.3,-.165],[.36,.36,.12],'Chest',p,.036);box(G,[0,1.3,-.25],[.24,.27,.09],'Chest',K.olive,.024);for(const k of[-1,1])loft(G,[[1.17,.04,.04,'Chest',.07*k,-.31],[1.42,.04,.04,'Chest',.07*k,-.31]],8,p2);
   for(const[s,k] of side){const A='Arm'+s,F='Fore'+s,L='Leg'+s,S='Shin'+s,x=.205*k;
     loft(G,[[1.53,.055,.075,A,x*1.14],[1.505,.105,.12,A,x*1.2],[1.43,.12,.13,A,x*1.26],[1.36,.115,.125,A,x*1.3]],9,p,{sq:.85});box(G,[x*1.82,1.43,0],[.012,.03,.15],A,y);box(G,[x*1.25,1.28,0],[.07,.1,.13],A,p2,.018);box(G,[x*1.16,1.04,0],[.085,.17,.125],F,p,.022);
     box(G,[.1*k*1.05,.73,.085],[.14,.23,.055],L,p,.02);box(G,[.1*k*2,.73,.01],[.03,.2,.13],L,p2,.01);box(G,[.1*k,.5,.09],[.125,.13,.05],{[S]:.6,[L]:.4},p2,.02);box(G,[.1*k,.33,.075],[.12,.2,.05],S,p,.018);box(G,[.1*k,.075,.1],[.13,.09,.2],'Foot'+s,p,.026)}}},
 jefe:{gun:'pistol',make(){const co=lin(0x2b2430),cl=lin(0x3b3142),g=K.gold,b=1.06;body({bulk:b,glove:lin(0xd8d2c4),boot:K.bk});
   // abrigo largo abierto por delante: sus faldones siguen a las piernas
   const sk=q=>{const t=max(0,min(1,(.92-q[1])/.5))*.8,k=max(0,min(1,(q[0]+.1)/.2));return{Hips:1-t,LegL:t*k,LegR:t*(1-k)}};
   loft(G,[[1.5,.125,.105,'Chest'],[1.44,.212,.142,'Chest'],[1.32,.214,.15,'Chest'],[1.16,.186,.138,'Spine'],[1.0,.184,.142,'Hips'],[.9,.215,.17,'Hips'],[.68,.25,.2,sk],[.42,.285,.235,sk]],14,co,{sq:.92,cap:0,skip:(k,i)=>k>=4&&(i===3)});
   loft(G,[[.42,.28,.23,sk],[.68,.244,.194,sk],[.9,.208,.163,'Hips']],14,lin(0x6a1a1e),{sq:.92,cap:0,skip:(k,i)=>i===3,inv:1});
   for(const[s,k] of side){const A='Arm'+s,F='Fore'+s,x=.205*k;loft(G,[[1.515,.05,.06,{Chest:.6,[A]:.4},x*.86],[1.47,.09,.09,{Chest:.2,[A]:.8},x*.99],[1.36,.085,.086,A,x*1.03],[1.16,.069,.072,{[A]:.5,[F]:.5},x],[.98,.062,.064,F,x]],9,co);loft(G,[[1.03,.071,.073,F,x],[.965,.074,.076,F,x]],9,cl);loft(G,[[1.022,.075,.077,F,x],[1.01,.075,.077,F,x]],9,g);
     box(G,[x*.94,1.512,0],[.13,.022,.12],{Chest:.5,[A]:.5},g,.008,{r:[0,0,-14*k]});for(let i=-2;i<=2;i++)box(G,[x*1.32,1.468,i*.024],[.014,.055,.014],A,g);box(G,[.052*k,1.42,.142],[.07,.16,.02],'Chest',cl,.004,{r:[-8,0,-24*k]});for(let i=0;i<4;i++)box(G,[.062*k,1.3-i*.085,.15-i*.002],[.02,.02,.014],i<2?'Chest':'Spine',g,.004)}
   loft(G,[[1.49,.1,.1,'Chest',0,-.004],[1.57,.092,.096,{Chest:.5,Neck:.5},0,-.006]],10,cl,{cap:0});box(G,[0,1.46,.128],[.05,.1,.02],'Chest',K.white);box(G,[0,1.44,.14],[.026,.1,.012],'Chest',K.red);
   loft(G,[[.99,.192,.148,'Hips'],[1.04,.188,.144,'Hips']],12,K.bk,{sq:.92});box(G,[0,1.015,.15],[.07,.055,.014],'Hips',g,.006);loft(G,[[-.2,.026,.006,'Chest'],[.2,.026,.006,'Chest']],6,K.red,{xf:q=>[q[1]*.62-.0,1.26-q[1]*1.0+q[0]*.4,.158+q[2]]});
   for(let i=0;i<3;i++){box(G,[.125-.036*(i%3),1.375,.148],[.026,.02,.01],'Chest',[K.red,lin(0x2a5a9a),lin(0x3a7a3a)][i]);box(G,[.125-.036*(i%3),1.352,.15],[.02,.024,.01],'Chest',g,.004)}
   // gorra de plato, gafas y bigote
   loft(G,[[1.74,.107,.118,'Head',0,.002],[1.785,.108,.12,'Head',0,.004],[1.815,.152,.158,'Head',0,.008],[1.845,.146,.15,'Head',0,-.002],[1.862,.06,.06,'Head',0,-.01]],13,co);loft(G,[[1.755,.111,.122,'Head',0,.002],[1.78,.111,.122,'Head',0,.003]],13,K.red);box(G,[0,1.742,.15],[.165,.013,.1],'Head',K.bk,.004,{r:[24,0,0]});box(G,[0,1.803,.146],[.05,.055,.016],'Head',g,.006);box(G,[0,1.752,.122],[.15,.01,.012],'Head',g);
   for(const k of[-1,1]){box(G,[.041*k,1.7,.117],[.062,.038,.014],'Head',K.bk,.005);box(G,[.026*k,1.643,.113],[.05,.018,.018],'Head',lin(0x35241a),.004,{r:[0,0,-14*k]})}box(G,[0,1.706,.117],[.03,.008,.01],'Head',K.bk);box(G,[-.2,.93,.03],[.05,.14,.09],'Hips',lin(0x4a2f1c),.014)}}};
// ---------- cinemática: pose -> rotaciones locales ----------
const LU=.29,LF=.26,TH=.41,SH=.41;
// IK de dos huesos: el hueso en reposo apunta a -Y y la articulación dobla hacia «pole»
function ik(S,T,a,b,pole,flip){let d=sub(T,S),L=len(d);const mx=(a+b)*.999;if(L>mx){d=mul(d,mx/L);L=mx}const u=nrm(d);let p=sub(pole,mul(u,dot(pole,u)));p=nrm(p);const ca=(a*a+L*L-b*b)/(2*a*L),an=acos(max(-1,min(1,ca))),E=add(S,add(mul(u,cos(an)*a),mul(p,sin(an)*a))),End=add(S,d);
  const d1=nrm(sub(E,S)),d2=nrm(sub(End,E));let X=cross(u,p);X=nrm(X);if(flip)X=mul(X,-1);const rot=q=>{const Y=mul(q,-1);return qBasis(X,Y,nrm(cross(X,Y)))};return{q1:rot(d1),q2:rot(d2),E,End}}
const AIM=g=>g.pistol?{p:[-.03,1.46,.5],r:[0,0,0]}:{p:[-.12,1.42,.29],r:[0,0,0]},LOW=g=>g.pistol?{p:[-.2,1.02,.24],r:[38,6,0]}:{p:[-.16,1.13,.25],r:[30,40,0]};
function solve(P,g){const wp={},wr={},Q=[0,0,0,1],set=(n,q)=>{const pa=J[JI[n]][1];wr[n]=q;wp[n]=pa?add(wp[pa],qr(wr[pa],sub(JP[n],JP[pa]))):P.hips};
  set('Hips',P.hr||Q);set('Spine',qm(wr.Hips,P.sp||Q));set('Chest',qm(wr.Spine,P.ch||Q));set('Neck',qm(wr.Chest,P.nk||Q));set('Head',P.headW||qm(wr.Neck,P.hd||Q));
  const gr=eu(...P.gun.r),gp=P.gun.p;wr.Gun=gr;wp.Gun=gp;
  for(const[s,k] of side){const A='Arm'+s,F='Fore'+s,H='Hand'+s;const S=add(wp.Chest,qr(wr.Chest,sub(JP[A],JP.Chest)));let T,hq;const M=P['hand'+s];
    if(M){T=M.p;hq=M.q?eu(...M.q):null}else{const loc=s==='R'?[0,-.04,-.03]:g.fore,base=add(gp,qr(gr,loc));   // muñeca detrás de la palma
      const off=s==='R'?[-.012,-.02,-.062]:g.pistol?[.03,-.03,-.055]:[.03,-.055,-.035];T=add(base,qr(gr,off));hq=qm(gr,s==='R'?eu(-72,0,8):g.pistol?eu(-72,-14,-10):eu(-62,-18,-58))}
    const I=ik(S,T,LU,LF,P['pole'+s]||(s==='R'?[-.75,-.6,-.35]:[.55,-.85,-.1]),false);
    // el codo flexiona hacia delante en reposo: el eje X local es la bisagra
    set(A,I.q1);set(F,I.q2);set(H,hq||I.q2);
    const L='Leg'+s,N='Shin'+s,O='Foot'+s,ft=P['foot'+s],hp=add(wp.Hips,qr(wr.Hips,sub(JP[L],JP.Hips))),K2=ik(hp,ft.p,TH,SH,ft.pole||[.12*k,0,1],true);set(L,K2.q1);set(N,K2.q2);set(O,ft.q?eu(...ft.q):Q)}
  const out={};for(const[n,pa] of J){out[n]=pa?qm(qi(wr[pa]),wr[n]):wr[n]}out._gunT=qr(qi(wr.Chest),sub(wp.Gun,wp.Chest));out._hipT=P.hips;return out}
const lerpG=(a,b,t)=>({p:mix(a.p,b.p,t),r:mix(a.r,b.r,t)}),ez=t=>t*t*(3-2*t),cl=t=>max(0,min(1,t)),at=(u,a,b)=>ez(cl((u-a)/(b-a)));
const stand=(o={})=>({footL:{p:[.12+(o.w||0),.09,.13+(o.d||0)],q:[0,14,0]},footR:{p:[-.13-(o.w||0),.09,-.13-(o.d||0)],q:[0,-26,0],pole:[-.45,0,1]}});
// ciclo de zancada: apoyo (pie hacia atrás en el suelo) y vuelo (talón arriba)
const foot=(ph,k,st,h,c)=>{ph=((ph%1)+1)%1;const x=.085*k;if(ph<c){const t=ph/c;return{p:[x,.09+.05*at(t,.7,1),st*(1-2*t)*.95],q:[t<.15?-14*(1-t/.15):42*at(t,.55,1),0,0]}}const s=(ph-c)/(1-c);return{p:[x,.14+h*sin(PI*s**.75)-.05*s,-st*.95+1.9*st*ez(s)],q:[42*(1-at(s,.25,.8))-14*at(s,.6,1),0,0]}};
function clips(g){const A=AIM(g),L=LOW(g),bl=g.pistol?-6:-26,bob=(G0,y,x=0,rx=0)=>({p:add(G0.p,[x,y,0]),r:[G0.r[0]+rx,G0.r[1],G0.r[2]]});
  const aimTorso=(lean,y)=>({sp:eu(lean*.5,bl*.4,0),ch:eu(lean*.5,bl*.6,0),headW:eu(4,g.pistol?0:-4,g.pistol?0:-7)});
  const run=(aim,st,h,hy,c,lean)=>u=>{const up=abs(sin(u*TAU))*.05,P={hips:[0,hy+up,0],hr:eu(lean*.4,8*sin(u*TAU),0),footL:foot(u,1,st,h,c),footR:foot(u+.5,-1,st,h,c)},dy=hy+up-.93;
    if(aim){Object.assign(P,aimTorso(lean,0));P.gun=bob(A,dy+.01*sin(u*TAU*2),.008*sin(u*TAU))}else{P.sp=eu(lean*.5,-6*sin(u*TAU),0);P.ch=eu(lean*.5,-8*sin(u*TAU)-8,0);P.headW=eu(3,0,0);P.gun=bob(g.pistol?{p:[-.24,1.12,.2],r:[-28,8,0]}:{p:[-.15,1.17,.27],r:[14,46,0]},dy+.02*sin(u*TAU*2+1),.02*sin(u*TAU));if(g.pistol){const w=sin(u*TAU);P.handL={p:[.27,1.08+dy+.05*w,.1-.22*w]}}}
    return P};
  const idle=aim=>u=>{const b=sin(u*TAU),h=.925+.006*b,P={...stand(aim?{d:.05,w:.02}:{}),hips:[0,h,0]};if(aim){Object.assign(P,aimTorso(9,0));P.gun=bob(A,-.02+.006*b)}else{P.sp=eu(1.5+b,-4,0);P.ch=eu(b*.8,-6,0);P.headW=eu(2-b,8*sin(u*TAU),0);P.gun=bob(L,.008*b);if(g.pistol)P.handL={p:[.17,1.03+.006*b,-.14],q:[20,0,-60]}}return P};
  const death=back=>u=>{const f=at(u,.08,.62),s=at(u,0,.25),dr=at(u,.1,.55),im=sin(PI*cl(u/.72-.0))*(1-f)*.0,bo=u>.62&&u<.85?.03*sin(PI*(u-.62)/.23):0,k=back?-1:1;
    const P={hips:[.05*f,.92-.79*f+bo,k*(.34*f)],hr:eu(k*88*f,0,back?6*f:-5*f),sp:eu(k*(back?-6:8)*s*(1-f*.6),0,0),ch:eu(k*8*s*(1-f),10*f,0)};
    P.hd=eu(back?-14*s*(1-f)+6*f:12*s*(1-f)-8*f,back?28*f:42*f,0);
    P.footL={p:[.12+.13*f,.09,back?.13+.4*f:.13-.68*f],q:[back?-55*f:75*f,14+20*f,0],pole:[.5*f+.1,back?1*f:-.2*f,1-f*.7]};P.footR={p:[-.13-.08*f,.09,back?-.13+.33*f:-.13-.56*f],q:[back?-30*f:80*f,-26,0],pole:[-.5,back?1.2*f:-.2*f,1-f*.5]};
    P.gun=lerpG(A,{p:[-.5,.05,back?.12:.45],r:[0,55,88]},dr);const hy=1.2-1.12*f;P.handL={p:mix([.1,1.25,.35],back?[.52,.07,-.22]:[.42,.07,.9],f)};P.handR={p:mix([-.15,1.3,.25],back?[-.5,.07,-.1]:[-.4,.07,.72],f)};P.poleL=mix([.55,-.85,-.1],[.6,.5,-.4*k],f);P.poleR=mix([-.75,-.6,-.35],[-.6,.5,-.4*k],f);return P};
  return{Idle:[2.6,14,idle(false)],Idle_Shoot:[2,10,idle(true)],Run:[.62,16,run(false,.36,.3,.85,.4,16)],Run_Gun:[.62,16,run(false,.36,.3,.85,.4,16)],Run_Shoot:[.7,16,run(true,.29,.2,.86,.5,9)],Walk:[1.05,16,run(false,.24,.09,.895,.58,4)],Walk_Shoot:[1.05,16,run(true,.22,.08,.885,.6,6)],
   Duck:[2,8,u=>{const b=sin(u*TAU)*.005;return{hips:[0,.52+b,-.04],hr:eu(8,-10,0),...aimTorso(14,0),gun:bob(A,-.42+b),footL:{p:[.13,.09,.27],q:[0,8,0]},footR:{p:[-.13,.13,-.3],q:[48,-10,0],pole:[-.3,-.6,1]}}}],
   HitReact:[.42,8,u=>{const k=sin(PI*u**.6);return{...stand({d:.05}),hips:[-.02*k,.92-.03*k,-.05*k],sp:eu(5-12*k,bl*.4+14*k,0),ch:eu(4-14*k,bl*.6+14*k,-5*k),headW:eu(-14*k,-16*k,-6*k),gun:{p:add(A.p,[.02*k,-.1*k,-.05*k]),r:[22*k,18*k,0]}}}],
   Death:[1.05,18,death(true)],Death_B:[1.05,18,death(false)]}}
// ---------- exportación GLB ----------
function build(name){const C=CLS[name];parts=[];C.make();const g=GUN[C.gun](),ms={[U]:{},[G]:{}};let tris=0;
  for(const k in ms)ms[k]={pos:[],nor:[],col:[],jt:[],wt:[],idx:[],map:new Map()};
  const key=p=>p.map(v=>Math.round(v*2e4)).join();
  for(const P of parts){const at2=new Map(),fn=P.tris.map(t=>nrm(cross(sub(t[1].p,t[0].p),sub(t[2].p,t[0].p))));P.tris.forEach((t,f)=>{for(let i=0;i<3;i++){const k=key(t[i].p);(at2.get(k)||at2.set(k,[]).get(k)).push(f)}});const M=ms[P.mat];
    P.tris.forEach((t,f)=>{tris++;for(let i=0;i<3;i++){let n=[0,0,0];for(const o of at2.get(key(t[i].p)))if(dot(fn[o],fn[f])>.72)n=add(n,fn[o]);n=nrm(n);
      let w=Object.entries(t[i].w).filter(e=>e[1]>.001).sort((a,b)=>b[1]-a[1]).slice(0,4);const s=w.reduce((a,e)=>a+e[1],0),jt=[0,0,0,0],wt=[0,0,0,0];w.forEach((e,q)=>{if(!(e[0] in JI))throw Error('hueso '+e[0]);jt[q]=JI[e[0]];wt[q]=e[1]/s});
      const k=[key(t[i].p),n.map(v=>v.toFixed(2)),t[3].map(v=>v.toFixed(3)),jt,wt.map(v=>v.toFixed(2))].join('|');let id=M.map.get(k);if(id===undefined){id=M.pos.length/3;M.map.set(k,id);M.pos.push(...t[i].p);M.nor.push(...n);M.col.push(...t[3].map(v=>min(1,v)));M.jt.push(...jt);M.wt.push(...wt)}M.idx.push(id)}})}
  const bin=[],views=[],acc=[];let off=0;const put=(arr,T,target,ct,type,ex)=>{const b=Buffer.from(new T(arr).buffer);while(off%4){bin.push(Buffer.alloc(1));off++}views.push({buffer:0,byteOffset:off,byteLength:b.length,...(target?{target}:{})});bin.push(b);off+=b.length;acc.push({bufferView:views.length-1,componentType:ct,count:arr.length/{SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[type],type,...ex});return acc.length-1},
   mm=(a,n)=>{const mn=Array(n).fill(1e9),mx=Array(n).fill(-1e9);a.forEach((v,i)=>{const f=Math.fround(v);mn[i%n]=min(mn[i%n],f);mx[i%n]=max(mx[i%n],f)});return{min:mn,max:mx}};
  const MN=[U,G],primitives=MN.map((k,i)=>{const M=ms[k];return{attributes:{POSITION:put(M.pos,Float32Array,34962,5126,'VEC3',mm(M.pos,3)),NORMAL:put(M.nor,Float32Array,34962,5126,'VEC3'),COLOR_0:put(M.col,Float32Array,34962,5126,'VEC3'),JOINTS_0:put(M.jt,Uint8Array,34962,5121,'VEC4'),WEIGHTS_0:put(M.wt,Float32Array,34962,5126,'VEC4')},indices:put(M.idx,Uint16Array,34963,5123,'SCALAR'),material:i}});
  const ibm=put(J.flatMap(j=>[1,0,0,0,0,1,0,0,0,0,1,0,...mul(j[2],-1),1]),Float32Array,null,5126,'MAT4');
  const nodes=[{name:'CharacterArmature',children:[1]},...J.map((j,i)=>{const ch=J.map((q,k)=>q[1]===j[0]?k+1:0).filter(Boolean);return{name:j[0],translation:j[1]?sub(j[2],JP[j[1]]):j[2],...(ch.length?{children:ch}:{})}}),{name:'Soldado',mesh:0,skin:0}];
  const animations=Object.entries(clips(g)).map(([nm,[dur,n,fn]])=>{const t=[],tr={},sm=[],chn=[];for(let i=0;i<=n;i++){t.push(dur*i/n);const r=solve(fn(i/n),g);for(const[j] of J){const a=tr[j]=tr[j]||[];let q=r[j];const p=a.slice(-4);if(p.length&&p[0]*q[0]+p[1]*q[1]+p[2]*q[2]+p[3]*q[3]<0)q=mul([...q],-1).concat(-q[3]).slice(0,4);a.push(...q)}(tr._h=tr._h||[]).push(...r._hipT);(tr._g=tr._g||[]).push(...r._gunT)}
    if(Object.values(tr).some(a=>a.some(v=>!isFinite(v))))throw Error('NaN en '+nm);
    const ti=put(t,Float32Array,null,5126,'SCALAR',mm(t,1)),ch=(node,path,arr,ty)=>{sm.push({input:ti,output:put(arr,Float32Array,null,5126,ty),interpolation:'LINEAR'});chn.push({sampler:sm.length-1,target:{node,path}})};
    for(const[j] of J)ch(JI[j]+1,'rotation',tr[j],'VEC4');ch(1,'translation',tr._h,'VEC3');ch(JI.Gun+1,'translation',tr._g,'VEC3');return{name:'CharacterArmature|'+nm,samplers:sm,channels:chn}});
  const base={asalto:0x6d7350,explorador:0x8a7a52,francotirador:0x6b7048,pesado:0x3c3f45,jefe:0x3a3340}[name];
  const gl={asset:{version:'2.0',generator:'crackeros-duty crear_soldados'},scene:0,scenes:[{nodes:[0,J.length+1]}],nodes,skins:[{inverseBindMatrices:ibm,joints:J.map((_,i)=>i+1),skeleton:1}],meshes:[{name:'Soldado',primitives}],materials:[{name:U,pbrMetallicRoughness:{baseColorFactor:[...lin(base),1],metallicFactor:0,roughnessFactor:.9}},{name:G,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:.05,roughnessFactor:.7}}],animations,accessors:acc,bufferViews:views,buffers:[{byteLength:0}]};
  let B=Buffer.concat(bin);if(B.length%4)B=Buffer.concat([B,Buffer.alloc(4-B.length%4)]);gl.buffers[0].byteLength=B.length;let js=Buffer.from(JSON.stringify(gl));if(js.length%4)js=Buffer.concat([js,Buffer.alloc(4-js.length%4,32)]);
  const u=(...v)=>{const b=Buffer.alloc(v.length*4);v.forEach((x,i)=>b.writeUInt32LE(x,i*4));return b},f=path.join(OUT,'soldado_'+name+'.glb');
  fs.writeFileSync(f,Buffer.concat([u(0x46546C67,2,28+js.length+B.length),u(js.length,0x4E4F534A),js,u(B.length,0x004E4942),B]));console.log(f,(fs.statSync(f).size/1024).toFixed(0)+' KB',tris,'triángulos',animations.length,'animaciones')}
for(const n of Object.keys(CLS))build(n);
