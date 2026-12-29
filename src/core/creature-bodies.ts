/**
 * Creature's bodies, as numbers for one shader (CreatureRenderer). Every kind of body is a list of parts: tapered limbs, balls, bones,
 * eyes and mouths. Random draws never depend on time or sliders, so a creature stays itself through its life; keep every draw
 * unconditional and in order, or saved creatures turn into others. Pure.
 */
type P=number[];
interface Cone{a:P;b:P;ra:number;rb:number;k:number;lit:number;tone:number;u:number;runs:boolean;show?:number}
interface Ball{c:P;r:P;lean:number;k:number;lit:number}
interface Dot{p:P;w:number}
interface Seat extends Dot{n:P}
/** What the sliders say. cross: -2 never, -1 sometimes, or a body. */
export interface Shape{swell:number;holes:number;tear:number;strange:number;cross:number}
/** When this drawing is. n: its number; k: how much each drawing jumps about; move: how far poses go. L: the loop in beats; m: the place in a loop that never dies; te: how far it has burst, on the same clock as t. */
export interface When{n:number;k:number;move?:number;L?:number;m?:number;te?:number}
interface Maker{
 R(a:number,b:number):number;I(a:number,b:number):number;K(a:number,b:number):number;t:number;g:number;w(k:number,beat?:number):number;turn(a:number):number;rock(a:number):number;
 cones:Cone[];ells:Ball[];bones:{a:P;b:P;w:number}[];eyes:Dot[];mouths:Dot[];spots:Seat[];
 limb(p:P[],w:number[],o?:{k?:number;lit?:number;tone?:number}):void;ball(p:P,s:P,o?:{lean?:number;k?:number;lit?:number}):void;bone(a:P,b:P,w:number):void;eye(p:P,w:number):void;mouth(p:P,w:number,teeth:number):void;seat(p:P,w:number):void;seats(p:P,s:P,n:number):void;
}
const TAU=Math.PI*2;
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t,cl=(x:number,a=0,b=1)=>Math.min(b,Math.max(a,x));
const sm=(a:number,b:number,x:number)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)};
const over=(a:number,b:number,x:number)=>{x=cl((x-a)/(b-a));const c=1.9;return x<=0?0:x>=1?1:1+(c+1)*(x-1)**3+c*(x-1)**2}; // arrives past its mark and settles
function rng(s:number){let a=(s*2654435761)>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const MAX={cone:112,ell:16,bone:44,eye:12,hole:32};
const spin=(p:P,ax:number,ay:number,az:number):P=>{let[x,y,z]=p,c=Math.cos(ay),s=Math.sin(ay);[x,z]=[x*c+z*s,z*c-x*s];c=Math.cos(ax);s=Math.sin(ax);[y,z]=[y*c-z*s,z*c+y*s];c=Math.cos(az);s=Math.sin(az);return[x*c-y*s,y*c+x*s,z]};
const MODELS:Record<string,(q:Maker)=>void>={
 Sprout(q){const{R,I,K,t}=q,n=I(2,5),cx=R(-.2,.2),fall=over(.30,.41,t),fuse=sm(.10,.26,t),born=over(.21,.40,t),h=[cx*.5+K(-.22,.22),mix(-.35,K(.02,.22),born),0],rx=K(.30,.64),ry=K(.28,.56);
  for(let i=0;i<n;i++){const at=i/(n-1)*2-1,d=R(0,.07),sp=at*R(.4,.9)+R(-.1,.1),fat=R(.05,.09),tip=R(.05,.16),top=mix(mix(-1.4,1.5,over(.03+d,.18+d,t)),h[1],fall),join=mix(-1.2,-.25,fuse),P:P[]=[],W:number[]=[];
   for(let j=0;j<=5;j++){const y=-1.4+(top+1.4)*j/5,up=Math.max(y-join,0),dn=Math.max(join-y,0);P.push([mix(cx+at*mix(.3,.05,fuse),cx+at*.36,cl(dn*dn*1.3))+sp*up*up*(1-fall)+(h[0]-cx)*fall*(j/5)**2,y,at*.04]);W.push(mix(fat*(1+.6*dn),tip,cl(up))*(j===5?mix(.2,1,fall):1));}
   q.limb(P,W,{k:.035});}
  q.ball(h,[rx*born,ry*born,.42*born],{lean:K(-.6,.6)});for(let i=0;i<5;i++){const v=[K(-1,1),K(-.5,1),K(-.4,.9)],l=Math.hypot(...v)||1,r=K(.09,.25)*born;q.ball([h[0]+v[0]/l*rx*.9*born,h[1]+v[1]/l*ry*.9*born,v[2]/l*.36*born],[r,r,r],{k:.09});}
  q.seats(h,[rx*born,ry*born,.42*born],5);},
 Drifter(q){const{R,I,K,t,g}=q,x=K(-.45,.45),y=mix(-1.9,K(.2,.45),g),pump=.5+.5*Math.sin(q.w(6,4)),rx=K(.36,.66)*(1+.14*pump),ry=K(.2,.4)*(1-.2*pump),lean=K(-.4,.4),n=I(5,8);
  q.ball([x,y,0],[rx,ry,.42],{lean});q.ball([x+K(-.2,.2),y+ry*.7,0],[rx*K(.2,.6),ry*K(.4,.9),.25],{lean,k:.1});
  for(let i=0;i<n;i++){const at=i/(n-1)*2-1,L=R(.5,1.25)*over(.16+i*.012,.42+i*.012,t),ph=R(0,TAU),fat=R(.03,.075),tip=R(0,1)<.45?R(.05,.11):.012,P:P[]=[],W:number[]=[];for(let j=0;j<=4;j++){const s=j/4;P.push([x+at*rx*.8+(at*.22+.16*Math.sin(s*4+ph-q.w(4)))*s,y-ry*.3-L*s,.18*Math.sin(ph)*(1-s)]);W.push(mix(fat,j===4?tip:fat*.5,s));}q.limb(P,W,{k:.05});}
  q.seats([x,y,0],[rx,ry,.42],5);},
 Hand(q){const{R,I,K,t,g}=q,n=I(3,6),bx=R(-.3,.3),x=bx+K(-.2,.2),y=mix(-1.7,K(-.38,-.12),g),w=R(.26,.40),h=R(.24,.38),fan=K(.45,1.05),lean=K(-.35,.35);
  q.limb([[bx,-1.6,0],[(bx+x)/2+K(-.1,.1),(-1.6+y)/2,0],[x,y,0]],[.2,R(.10,.17),.17],{k:.12});q.ball([x,y,0],[w,h,.2],{lean});
  for(let i=0;i<n;i++){const at=n>1?i/(n-1)*2-1:0,o=over(.17+i*.02,.36+i*.02,t),L=R(.17,.30)*(1-.25*Math.abs(at))*o,curl=K(-.55,.55),fat=R(.055,.09),tip=R(.06,.14);let a=lean+at*fan*1.1,p=[x-Math.sin(-a)*w*.8,y+Math.cos(a)*h*.8,0];const P=[p],W=[fat*1.1];for(let j=1;j<4;j++){a+=curl*.55;p=[p[0]+Math.sin(a)*L,p[1]+Math.cos(a)*L,p[2]+Math.abs(curl)*L*.5];P.push(p);W.push((j===3?tip:fat)*mix(.3,1,o));}q.limb(P,W,{k:.045,lit:1});}
  q.seats([x,y,0],[w,h,.2],4);},
 Serpent(q){const{R,I,K,t}=q,N=22,dir=R(0,1)<.5?-1:1,g=cl(over(.03,.42,t)),humps=R(1.6,3.6),fat=R(.11,.19),amp=R(.5,1.0),hx=dir*K(.1,.75),hy=K(-.05,.55),turns=I(1,3),bead=R(0,.35);
  const path=(s:number):P=>{const w=sm(.5,1,s),x=mix(-dir*1.8,dir*.6,s),y=-1.0+amp*Math.max(-.35,Math.sin(s*Math.PI*humps*2-q.w(turns)));return[mix(x,hx,w),mix(y,hy,w),.25*Math.sin(s*9+q.w(1))*(1-w)]};
  const P:P[]=[],W:number[]=[];for(let j=0;j<=N;j++){const s=g*j/N;P.push(path(s));W.push(fat*(.4+.7*s)*(1+bead*Math.sin(j*2.1-q.w(4))));}q.limb(P,W,{k:.03,lit:1});
  const h=path(g),open=K(.05,.6),up=R(.7,1.4);const jaw=(s:number,l:number,r:number):P=>{const a=s*open;return[h[0]+dir*Math.cos(a)*l,h[1]+Math.sin(a)*l+s*r,.03]};
  q.ball(jaw(1,.2,.05),[.29*up,.13*up,.2],{lean:dir*open,k:.06});q.ball(jaw(-1,.17,.05),[.25,.09,.17],{lean:-dir*open,k:.05});
  for(let i=0;i<5;i++){const l=.12+.075*i,a=jaw(1,l,-.03),b=jaw(-1,l*.95,-.02);q.bone(a,[a[0]+.01*dir,a[1]-.10,.10],.028);if(i<4)q.bone([b[0],b[1],.1],[b[0],b[1]+.08,.11],.024);}
  const e=jaw(1,.10,.17*up);q.eye([e[0],e[1],.12],R(.06,.11));q.seats(jaw(1,.2,.05),[.29*up,.13*up,.2],3);},
 Stack(q){const{R,I,K,t}=q,n=I(3,6);let y=-1.02,x=R(-.25,.25);const tall=R(.8,1.1);for(let i=0;i<n;i++){const ry=K(.13,.27)*tall*(5/(n+1.5)),rx=K(.22,.66)*(1-.05*i),sway=K(-.13,.13),d=over(.03+i*.05,.17+i*.05,t),lean=K(-.22,.22),mouth=R(0,1),m=K(.2,.75);x+=sway;y+=ry*.86;
   q.ball([x,mix(2.2+i*.4,y,d),K(-.05,.08)],[rx,ry,.36],{lean,k:.035});if(mouth>.42)q.mouth([x+sway,mix(2.2+i*.4,y,d),.36],ry*m,mouth>.72?7:0);if(i>=n-2)q.seats([x,mix(2.2+i*.4,y,d),0],[rx,ry,.36],3);y+=ry*.86;}},
 Walker(q){const{R,I,K,g}=q,n=I(3,6),x=K(-.4,.4),y=mix(-1.6,K(.12,.42),g),rx=K(.22,.5),ry=K(.18,.40),pace=I(2,5),lean=K(-.4,.4);q.ball([x,y,0],[rx,ry,.32],{lean});q.ball([x+K(-.3,.3),y+K(.05,.35),.05],[K(.1,.26),K(.1,.24),.2],{k:.1});
  for(let i=0;i<n;i++){const at=n>1?i/(n-1)*2-1:0,reach=R(.55,1.15),ph=R(0,TAU),lift=Math.max(0,Math.sin(q.w(pace)+ph)),z=i%2?.18:-.18,kn=R(.05,.5),fat=R(.03,.06),shoe=R(.05,.13),f=[x*.5+at*reach+.14*Math.cos(q.w(pace)+ph),mix(-1.5,-.90+lift*.22,g),z],h=[x+at*rx*.7,y-ry*.3,z*.6],k=[mix(h[0],f[0],.6),Math.max(h[1],f[1])+kn*g,z];
   q.limb([h,k,[mix(k[0],f[0],.7),mix(k[1],f[1],.72),z],f],[fat*1.3,fat*1.7,fat*.8,shoe],{k:.045});}
  q.seats([x,y,0],[rx,ry,.32],5);},
 Star(q){const{R,I,K,t,g}=q,n=I(8,13),r=K(.17,.38)*g,c=[K(-.15,.15),K(-.12,.12),0],ax=R(-1,1),L=K(.4,.95),bend=K(-.5,.5),club=R(.03,.15),fat=R(.03,.09);q.ball(c,[r,r*K(.8,1.25),r],{});
  for(let i=0;i<n;i++){const y=1-(i+.5)/n*2,s=Math.sqrt(1-y*y),a=i*2.39996,l=L*R(.55,1.15)*over(.10+i*.012,.34+i*.012,t)*(1+.18*Math.sin(q.w(4)+i*1.7)),d=spin([Math.cos(a)*s,y,Math.sin(a)*s],ax+q.rock(1.4),q.turn(3.2),0),e=[-d[1],d[0],0];
   q.limb([c,[c[0]+d[0]*l*.55,c[1]+d[1]*l*.55,d[2]*l*.45],[c[0]+d[0]*l+e[0]*bend*l*.5,c[1]+d[1]*l+e[1]*bend*l*.5,d[2]*l*.7]],[fat*1.6*g,fat*g,(fat*.5+club*R(.4,1.2))*g],{k:.07,lit:1});}
  q.seats(c,[r,r,r],3);},
 Knot(q){const{R,I,t}=q,[p,w]=[[2,3],[3,2],[2,5],[3,4],[1,3],[4,3]][I(0,5)],N=84,g=cl(sm(.02,.40,t)),fat=R(.07,.13)*(p>2?.75:1),wave=I(2,5),deep=R(.15,.55),ax=R(-.9,.9),dir=R(0,1)<.5?-1:1,sz=R(.52,.66),P:P[]=[],W:number[]=[],A=q.K(.12,.30);
  for(let j=0;j<=N;j++){const a=g*TAU*j/N,r=sz+A*Math.cos(w*a);P.push(spin([r*Math.cos(p*a),r*Math.sin(p*a),.32*Math.sin(w*a)],ax+.5*Math.sin(q.w(1)),dir*q.turn(2.6),dir*q.rock(1.5)));W.push(fat*(1+deep*Math.sin(a*wave-q.w(3)))*sm(0,.06,g-(g<.99?g*j/N*.98:0)+.02));}
  q.limb(P,W,{k:.014,lit:1});q.seat(P[16],W[16]);q.seat(P[38],W[38]);q.seat(P[62],W[62]);},
 Coral(q){const{R,K,t}=q,sway=K(-.18,.18),club=R(.05,.17),shrink=R(.66,.82);
  const grow=(p:P,a:number,l:number,w:number,dep:number,z:number):void=>{const o=over(.03+dep*.07,.2+dep*.07,t),bend=R(-.25,.25)+sway*(1+dep*.5)+.06*Math.sin(q.w(3)+dep*2+a),b=a+bend,e=[p[0]+Math.sin(b)*l*o,p[1]+Math.cos(b)*l*o,z],kids=dep===0?3:dep<3?2:0,last=!kids;q.limb([p,e],[w,last?club*R(.5,1.3)*o:w*shrink],{k:.05,lit:last?1:0});if(last&&R(0,1)<.4)q.seat(e,club);for(let i=0;i<kids;i++)grow(e,b+(kids>1?(i/(kids-1)*2-1)*R(.35,.8):0),l*R(.62,.86),w*shrink,dep+1,z+R(-.12,.12));};
  grow([R(-.25,.25),-1.25,0],R(-.15,.15),R(.62,.85),R(.09,.15),0,0);},
 Gulper(q){const{R,I,K,t,g}=q,x=K(-.22,.22),y=mix(-2.1,K(-.08,.14),g),rx=K(.55,.85),ry=K(.5,.72),m=K(.16,.44),lip=R(.045,.09),n=I(7,13),L=R(.08,.2),sharp=R(0,1);q.limb([[x*.3,-1.7,-.1],[x,y,-.1]],[.34,.24],{k:.2});q.ball([x,y,0],[rx,ry,.48],{});q.mouth([x,y,.52],m*1.06,0);
  const ring=(a:number,r:number):P=>[x+Math.cos(a)*r,y+Math.sin(a)*r,.40-.1*m],P:P[]=[],W:number[]=[];for(let j=0;j<=14;j++){P.push(ring(j/14*TAU,m*1.05));W.push(lip*(1+.25*Math.sin(j/14*TAU*3+q.w(2))));}q.limb(P,W,{k:.03});
  for(let i=0;i<n;i++){const a=(i+.5)/n*TAU,s=R(.6,1.3);if(sharp>.25)q.bone(ring(a,m*1.0),ring(a,Math.max(m-L*s,m*.45)),.05);}
  const out=K(.0,1)*sm(.2,.32,m)*sm(.30,.42,t),T:P[]=[],TW:number[]=[];for(let j=0;j<=4;j++){const s=j/4;T.push([x+Math.sin(s*2.4+q.w(2))*.16*s*(1+out),y-m*.35-s*s*out*.75,-.1+s*(.2+.55*out)]);TW.push(mix(.10,.075,s)*mix(.6,1,out));}q.limb(T,TW,{k:.02,tone:1});
  const eyes=I(0,4);for(let i=0;i<eyes;i++){const a=R(.5,2.6),l=R(.06,.34),b=[x+Math.cos(a)*rx*.92,y+Math.sin(a)*ry*.92,.05],e=[b[0]+Math.cos(a)*l,b[1]+Math.sin(a)*l,.12];q.limb([b,e],[.05,.04],{k:.05});q.eye(e,R(.06,.12)*g);}q.seats([x,y,0],[rx,ry,.48],3);},
 Twins(q){const{R,I,K,t,g}=q,far=sm(.28,.52,t)*K(.35,.85),y=[K(-.1,.4),K(-.1,.4)],n=I(3,5),H=[-1,1].map((s,i)=>[s*(.05+far),mix(-1.7,y[i],g),0]);H.forEach((h,i)=>{const r=[K(.22,.44),K(.2,.42),.32],lean=K(-.5,.5);q.limb([[h[0]*R(.3,1),-1.5,0],[h[0]*.8,(h[1]-1.4)/2,0],h],[R(.08,.15),R(.05,.1),.1],{k:.1});q.ball(h,r,{lean});q.ball([h[0]+K(-.25,.25),h[1]+K(-.1,.3),.1],[K(.1,.2),K(.1,.2),.16],{k:.08});q.seats(h,r,3);});
  for(let i=0;i<n;i++){const v=i/(n-1)*2-1,sag=R(-.1,.3)*far,w=R(.02,.05)*(1.5-far),P:P[]=[],W:number[]=[];for(let j=0;j<=4;j++){const s=j/4;P.push([mix(H[0][0],H[1][0],s),mix(H[0][1],H[1][1],s)+v*.22*(1-.5*Math.sin(s*Math.PI))-sag*Math.sin(s*Math.PI),.05*v]);W.push(w*(1+3*(2*s-1)**4));}q.limb(P,W,{k:.07});}},
 Snail(q){const{R,K,t,g}=q,dir=R(0,1)<.5?-1:1,decay=R(.10,.17),turn=R(.52,.75),sz=R(.40,.54),fat=R(.17,.25),x=-dir*.16+K(-.12,.12),y=mix(-1.9,-.74+sz+K(-.03,.04),g),roll=K(-.4,.4),P:P[]=[],W:number[]=[];for(let j=0;j<=15;j++){const a=j*turn+roll,e=Math.exp(-decay*j),o=over(.08+j*.012,.24+j*.012,t);P.push([x-dir*Math.sin(a)*sz*e,y-Math.cos(a)*sz*e,.02*j]);W.push(fat*e*o*(1+.18*Math.sin(j*2.2)));}q.limb(P,W,{k:.02,lit:1});
  const hx=x+dir*K(.6,.85),hy=mix(-1.6,K(-.35,.0),g),by=mix(-1.7,-.80,g);q.limb([[x-dir*.9,by-.05,0],[x-dir*.3,by+.06*Math.sin(q.w(3)),.05],[x+dir*.35,by,.05],[hx,hy,.05]],[.03,.17,.18,R(.12,.2)],{k:.09});
  for(let i=0;i<2;i++){const a=dir*K(-.2,.7)+(i-.5)*.5,l=R(.2,.5)*over(.3,.42,t),e=[hx+Math.sin(a)*l,hy+Math.cos(a)*l,.12];q.limb([[hx,hy,.08],e],[.045,.03],{k:.05});q.eye(e,R(.05,.11)*g);}q.seat([hx,hy,.1],.15);q.seat(P[2],W[2]);},
 Mask(q){const{R,I,K,g}=q,x=K(-.25,.25),y=mix(-1.8,K(-.08,.12),g),rx=K(.36,.64),ry=K(.42,.68),lean=K(-.25,.25),horns=I(0,2);q.limb([[x*.4,-1.6,-.1],[x,y,-.1]],[.24,R(.08,.2)],{k:.14});q.ball([x,y,0],[rx,ry,.30],{lean});
  const jaw=K(-.2,.2);q.ball([x+jaw,y-ry*.62,.04],[rx*K(.45,.9),ry*.35,.24],{k:.1});for(const s of[-1,1]){q.mouth([x+s*rx*K(.32,.5),y+ry*K(.12,.42),.33],K(.05,.21),0);const l=K(.2,.6),b=[x+s*rx*.75,y+ry*.62,0],c=K(-.5,.8);if(horns)q.limb([b,[b[0]+s*l*.55,b[1]+l*.35,0],[b[0]+s*l*(.7+.3*c),b[1]+l*(.6+c*.5),.05]],[.10,.075,horns>1?R(.08,.16):.015],{k:.07});}
  const w=K(.0,.36),mr=K(.05,.16),bite=R(0,1);for(let i=-1;i<2;i++)q.mouth([x+jaw*.6+i*w*.5,y-ry*.42+Math.abs(i)*K(-.09,.09),.33],mr,bite>.55&&i===0?6:0);q.limb([[x,y+ry*.2,.28],[x+K(-.08,.08),y-ry*.12,.34]],[.04,R(.05,.12)],{k:.05,lit:1});q.seats([x,y+ry*.2,0],[rx,ry*.8,.30],4);},
};
export const BODIES=Object.keys(MODELS);
const ZOOM:Record<string,number>={Sprout:1.08,Drifter:1.3,Hand:1.1,Serpent:1.1,Stack:1.28,Walker:1.06,Star:1.4,Knot:1.32,Coral:.94,Gulper:1.08,Twins:1.04,Snail:1.2,Mask:1.12},FLOATS=['Drifter','Star','Knot'];
// Time on the beat. j.L is the loop in beats; j.m (0 to 1) is the place in a loop that never dies, where everything runs in whole turns so its end meets its start.
export const GROWN=.62;
const POSES=[1,4,2,5,3,1,5,2,4,1,3,5,2,4,3,0],alive=(j:When):j is When&{m:number;L:number}=>j.m!==undefined;
const clock=(t:number,j:When)=>({w:(k:number,beat=k)=>TAU*(alive(j)?j.m*Math.max(1,Math.round(beat*j.L/8)):t*k),turn:(a:number)=>alive(j)?j.m*TAU*Math.max(1,Math.round(j.L/16)):t*a,rock:(a:number)=>alive(j)?.35*Math.sin(j.m*TAU):t*a});
// One body on its own, as lists of parts.
function anatomy(id:number,model:number,t:number,c:Shape,j:When):Maker{
 const r=rng(id*31+model*7+1),R=(a:number,b:number)=>mix(a,b,r()),I=(a:number,b:number)=>a+Math.floor(r()*(b-a+1)),u=cl((t-.12)/.72)*5,ki=Math.min(4,Math.floor(u));
 let from=ki,to=ki+1,f=j.L?over(0,.45,u-ki):over(.1,.75,u-ki);
 if(alive(j)){const n=j.L>4?j.L/2:4,i=Math.floor(j.m*n)%n;from=POSES[(i+n-1)%n];to=POSES[i];f=over(0,.35,j.m*n-i);}
 const move=j.move??1,K=(a:number,b:number)=>{const v=[R(a,b),R(a,b),R(a,b),R(a,b),R(a,b),R(a,b)];return mix(v[1],mix(v[from],v[to],f),move)}; // moves through six key poses, snapping from one to the next
 const cones:Cone[]=[],ells:Ball[]=[],bones:Maker['bones']=[],eyes:Dot[]=[],mouths:Dot[]=[],seats:Seat[]=[],fat=.72+.56*c.swell;
 const q:Maker={R,I,K,t,...clock(t,j),g:over(.04,.34,t),cones,ells,bones,eyes,mouths,spots:seats,
  limb(P,W,{k=.05,lit=0,tone=0}={}){
   // Bends are drawn as curves: every joint is rounded through its neighbours.
   const cut=P.length>2&&P.length<24?(P.length<6?3:2):1,at=(j:number,h:number)=>{const a=P[Math.max(j-1,0)],b=P[j],d=P[j+1],e=P[Math.min(j+2,P.length-1)];return b.map((_,n)=>b[n]+.5*h*(d[n]-a[n]+h*(2*a[n]-5*b[n]+4*d[n]-e[n]+h*(3*(b[n]-d[n])+e[n]-a[n]))))};
   let along=0,p=P[0],w=W[0];for(let i=0;i<P.length-1;i++)for(let n=1;n<=cut;n++){const e=at(i,n/cut),v=mix(W[i],W[i+1],n/cut);cones.push({a:p,b:e,ra:w*fat,rb:v*fat,k,lit,tone,u:along,runs:i<P.length-2||n<cut});along+=Math.hypot(e[0]-p[0],e[1]-p[1],e[2]-p[2]);p=e;w=v;}},
  ball(p,s,{lean=0,k=.14,lit=1}={}){ells.push({c:p,r:s.map(v=>v*fat),lean,k,lit});},
  bone(a,b,w){bones.push({a,b,w});},eye(p,w){eyes.push({p,w});},
  mouth(p,w,teeth){mouths.push({p,w:w*fat});const n=teeth|0;for(let i=0;i<n;i++){const a=(i+.5)/n*TAU;bones.push({a:[p[0]+Math.cos(a)*w*.95,p[1]+Math.sin(a)*w*.95,p[2]-.10],b:[p[0]+Math.cos(a)*w*.45,p[1]+Math.sin(a)*w*.45,p[2]-.06],w:w*.17});}},
  seat(p,w){seats.push({p:[p[0],p[1]+w*.6*fat,p[2]+w*.7*fat],n:[0,.75,.66],w:Math.min(w,.3)});},
  seats(p,s,n){for(let i=0;i<n;i++){const a=R(-.35,Math.PI+.35),z=R(.15,.85),k=Math.sqrt(1-z*z),d=[Math.cos(a)*k,Math.sin(a)*k,z];seats.push({p:p.map((v,j)=>v+d[j]*s[j]*fat),n:d,w:Math.min(...s)*.9});}}};
 MODELS[BODIES[model]](q);return q;
}
const shift=(q:Maker,at:(p:P)=>P,z:number)=>{for(const e of q.cones){e.a=at(e.a);e.b=at(e.b);e.ra*=z;e.rb*=z;e.k*=z;e.u*=z;}for(const e of q.ells){e.c=at(e.c);e.r=e.r.map(v=>v*z);e.k*=z;}for(const e of q.bones){e.a=at(e.a);e.b=at(e.b);e.w*=z;}for(const k of['eyes','mouths','spots'] as const)for(const e of q[k]){e.p=at(e.p);e.w*=z;}};
// Which second body grows out of the first: c.cross is -2 never, -1 sometimes, or a body.
export const crossed=(id:number,model:number,c:Pick<Shape,'cross'|'strange'>)=>{const x=rng(id*97+13),want=x()<.15+.6*c.strange,other=(model+1+Math.floor(x()*(BODIES.length-1)))%BODIES.length;return c.cross===-2?-1:c.cross>=0?c.cross:want?other:-1};
/** Left, low, right and top of everything there is to draw. */
const reach=(parts:[P,number][])=>parts.reduce((a,[p,w])=>[Math.min(a[0],p[0]-w),Math.min(a[1],p[1]-w),Math.max(a[2],p[0]+w),Math.max(a[3],p[1]+w)],[9,9,-9,-9]);
export function build(id:number,model:number,t:number,c:Shape,jit:When){
 const te=jit.te??t,q=anatomy(id,model,t,c,jit),{cones,ells,bones,eyes,mouths,spots:seats}=q,pop=1-sm(.80,.90,te),other=crossed(id,model,c);
 const Z=ZOOM[BODIES[model]],mid=FLOATS.includes(BODIES[model])?.05:-1;shift(q,p=>[p[0]*Z,(p[1]-mid)*Z+mid,p[2]*Z],Z);
 if(other>=0){const g=anatomy(id+5,other,cl((t-.20)*1.28),c,jit),v=rng(id*41+2),z=mix(.52,.78,v()),lean=mix(-.7,.7,v());const spots=anatomy(id,model,GROWN,{...c,swell:.5},{...jit,L:16,m:0}).spots,at_=spots.reduce((a,b,i)=>b.p[1]>(spots[a]?.p[1]??-9)?i:a,-1),top=seats[at_]?.p??cones.at(-1)!.b;
  // It stands on what is the highest place once grown, and stays there, rooted a little inside.
  const foot=FLOATS.includes(BODIES[other])?-.45:-.92,cs=Math.cos(lean),sn=Math.sin(lean);shift(g,p=>{const X=p[0]*z,Y=(p[1]-foot)*z;return[top[0]+X*cs+Y*sn,top[1]-.10+Y*cs-X*sn,top[2]*.6+p[2]*z]},z);for(const e of g.ells)e.lean-=lean;
  // Roots that would hang below it shrink away.
  const root=top[1]-.16;for(const e of g.cones){e.show=cl((Math.max(e.a[1],e.b[1])-root)/.06);e.ra*=e.show;e.rb*=e.show;}cones.push(...g.cones);ells.push(...g.ells);bones.push(...g.bones);eyes.push(...g.eyes);mouths.push(...g.mouths);seats.push(...g.spots.slice(0,3));
  // Stand back until both fit.
  let high=0;for(const e of cones)high=Math.max(high,e.a[1]+e.ra,e.b[1]+e.rb);for(const e of ells)high=Math.max(high,e.c[1]+e.r[1]);for(const e of eyes)high=Math.max(high,e.p[1]+e.w);
  const fit=Math.min(1,1.9/(high+1));shift(q,p=>[p[0]*fit,(p[1]+1)*fit-1,p[2]*fit],fit);
  while(cones.length>MAX.cone-24){const all:Cone[]=cones.splice(0);for(let i=0;i<all.length;i++){const e=all[i],n=all[i+1];if(n&&e.runs){cones.push({...e,b:n.b,rb:n.rb,runs:n.runs});i++;}else cones.push(e);}if(cones.length===all.length)break;}}
 // Strange: parts that do not belong, then the whole body pulled out of true.
 const x=rng(id*53+9),X=(a:number,b:number)=>mix(a,b,x()),s=c.strange;
 for(const m of seats){const roll=x(),kind=x(),size=X(.5,1.2)*m.w,o=over(.36+roll*.1,.48+roll*.1,t),l=X(.16,.5)*o,bend=X(-1,1),two=x();if(roll>s*1.15)continue;const at=(k:number,b=0)=>[m.p[0]+m.n[0]*k-m.n[1]*b,m.p[1]+m.n[1]*k+m.n[0]*b,m.p[2]+m.n[2]*k*.6];
  if(kind<.32)eyes.push({p:at(size*.1),w:cl(size*.42,.035,.17)*o});
  else if(kind<.52)bones.push({a:at(-.03),b:at(l*.9,bend*l*.3),w:.055*o});
  else if(kind<.78)q.limb([at(-.03),at(l*.6,bend*l*.35),at(l*.85,bend*l*.95)],[.055*o,.035*o,(two<.65?.09:.02)*o],{k:.05,lit:1});
  else q.ball(at(size*.15),[size*.34*o,size*.42*o,size*.34*o],{k:.02});}
 const twist=X(-1,1)*2.0*s*s,bow=X(-1,1)*.45*s,lean=X(-1,1)*.35*s,tall=1+X(-.22,.3)*s,pin=X(0,.45)*s,pf=X(3,9),ph=X(0,TAU),J=rng(9999+jit.n),jj=(k:number)=>(J()-.5)*k*jit.k,sx=1+jj(.05),sy=1+jj(.05),ox=jj(.03),oy=jj(.03);
 const warp=(p:P):P=>{const a=twist*p[1]*sm(.1,.5,t),cs=Math.cos(a),sn=Math.sin(a);let X0=p[0]*cs+p[2]*sn,z=p[2]*cs-p[0]*sn;const y=p[1]*tall;X0+=bow*(y*y-.4)+lean*y;return[X0*sx+ox,y*sy+oy,z]},slim=(y:number)=>1+pin*Math.sin(y*pf+ph+q.w(2));
 for(const e of cones){e.ra*=slim(e.a[1])*(1+jj(.1));e.rb*=slim(e.b[1])*(1+jj(.1));e.a=warp(e.a);e.b=warp(e.b);}
 for(const e of ells){const k=slim(e.c[1]);e.r=[e.r[0]*k,e.r[1]*tall,e.r[2]*k];e.lean-=lean;e.c=warp(e.c);}
 for(const e of bones){e.a=warp(e.a);e.b=warp(e.b);e.w*=pop;}for(const e of eyes){e.p=warp(e.p);e.w*=pop;}for(const e of mouths)e.p=warp(e.p);
 // Holes sit on the skin and ride with it.
 const h=rng(id*71+3),H=(a:number,b:number)=>mix(a,b,h()),web=Math.max(sm(.68,.82,te),c.tear*.9),open=alive(jit)?sm(.42,.62,t)*(.65-.35*Math.cos(q.w(1))):sm(.42,.70,t),holes:P[]=[],skin:[Ball|Cone,number][]=[...ells.map((e):[Ball,number]=>[e,e.lit*(.3+30*e.r[0]*e.r[1])]),...cones.map((e):[Cone,number]=>[e,(e.lit?1:sm(.08,.12,Math.max(e.ra,e.rb)))*(ells.length?.23:.98)*(e.show??1)+.02])],sum=skin.reduce((a,b)=>a+b[1],0);
 for(const m of mouths){const o=over(.30,.44,t);holes.push([...m.p,m.w*(o*(.55+.9*c.holes)+web*.5)-.03*(1-o)]);}
 const big_=skin.map(([e])=>'c' in e?Math.sqrt(e.r[0]*e.r[1]):0),turn=H(0,TAU);
 for(let i=0;holes.length<MAX.hole;i++){let pick=((i*.618+turn)%1)*sum,j=0;while(j<skin.length-1&&(pick-=skin[j][1])>0)j++;const e=skin[j][0],z=i%4===3?-H(.3,1):H(.05,1),a=i*2.39996+turn+H(-.3,.3),k=Math.sqrt(1-z*z),v=[Math.cos(a)*k,Math.sin(a)*k,z],wait=H(0,.6),big=H(.22,.70),m=h();let p:P,w:number;
  if('c' in e){const cs=Math.cos(e.lean),sn=Math.sin(e.lean),b=[v[0]*e.r[0],v[1]*e.r[1],v[2]*e.r[2]];p=[e.c[0]+b[0]*cs-b[1]*sn,e.c[1]+b[1]*cs+b[0]*sn,e.c[2]+b[2]];w=big_[j];}
  else{w=mix(e.ra,e.rb,m);p=[0,1,2].map(n=>mix(e.a[n],e.b[n],m)+v[n]*w*.85);w*=.9;}
  const o=over(wait*.7,wait*.7+.4,open*(.35+1.3*c.holes));holes.push([...p,Math.max(w,0)*(mix(-.3,big*(.25+1.1*c.holes),o)+web*.80*(.4+c.holes*.8+c.tear*.5))*(1+jj(.1))-.004]);}
 const tear=Math.max(cl((te-.81)/.11)+1.2*sm(.91,.985,te),Math.max(0,c.tear-.35)*1.35);
 const pad=(list:P[],n:number,size:number)=>{const a=new Float32Array(n*size);a.set(list.slice(0,n).flat());return a},ok=(v:number)=>v>.004?v:-.3;
 const C=cones.slice(0,MAX.cone),E=ells.filter(e=>Math.min(...e.r)>.012).slice(0,MAX.ell),B=bones.filter(b=>b.w>.004).slice(0,MAX.bone),Y=eyes.filter(e=>e.w>.006).slice(0,MAX.eye);
 return{over:[cones.length-MAX.cone,ells.length-MAX.ell,bones.length-MAX.bone,eyes.length-MAX.eye],nC:C.length,nE:E.length,nB:B.length,nY:Y.length,web:mix(.05,.032,web)*(1-.4*c.tear),tear:te>.985?9:tear,
  coneA:pad(C.map(e=>[...e.a,ok(e.ra)]),MAX.cone,4),coneB:pad(C.map(e=>[...e.b,ok(e.rb)]),MAX.cone,4),coneC:pad(C.map(e=>[e.k,e.u,e.lit,e.tone]),MAX.cone,4),
  ellA:pad(E.map(e=>[...e.c,e.k]),MAX.ell,4),ellB:pad(E.map(e=>[...e.r,e.lit]),MAX.ell,4),ellC:pad(E.map(e=>[Math.cos(e.lean),Math.sin(e.lean)]),MAX.ell,2),
  boneA:pad(B.map(e=>[...e.a,e.w]),MAX.bone,4),boneB:pad(B.map(e=>[...e.b,e.w*.18]),MAX.bone,4),eye:pad(Y.map(e=>[...e.p,e.w]),MAX.eye,4),hole:new Float32Array(holes.flat()),box:reach([...C.flatMap(e=>[[e.a,e.ra],[e.b,e.rb]]),...E.map(e=>[e.c,Math.max(...e.r)]),...B.flatMap(e=>[[e.a,e.w],[e.b,e.w]]),...Y.map(e=>[e.p,e.w])] as [P,number][]),
  look:[Math.sin(q.w(2)+id)*.55,Math.sin(q.w(3)+id*2)*.35],mark:h(),freq:H(9,24)};
}
