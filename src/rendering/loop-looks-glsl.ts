/**
 * Lino Masks, Clay, Paper Stage, Brush and Dancers: five pictures made by hand, drawn from the place in the loop alone (core/loop-looks.ts).
 * Colours are mixed as the eye sees them (sRGB). `c` is always the picture over its ground and `A` how much of it is not ground, so that
 * with the background off the ground is taken away again and edges stay clean.
 */
const HEAD = /* glsl */`precision highp float;precision highp int;
in vec2 vUv;out vec4 o;
uniform mat3 uFrom;uniform float uAspect,uPx,uB,uL,uD,uE,uS,uHit,uGround;uniform float uG[24],uO[8];uniform vec3 uC[6];
const float PI=3.14159265,TAU=6.2831853;
float h1(float n){return fract(sin(n*127.1+3.7)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(.1031,.1030)+.5);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*91.7);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float cyc(float i,float n){return mod(mod(i,n)+n,n);}
float gv(int k,float i){return fract(uG[k]+i*(.382+.117*float(k%5)));}
vec3 pale(){return dot(uC[0],vec3(.3,.6,.1))>.45?uC[0]:dot(uC[4],vec3(.3,.6,.1))>.6?uC[4]:vec3(.96,.94,.9);}
vec3 pick(float i){return uC[2+int(cyc(i,3.))];}
vec2 boil(vec2 p,float k){return k*vec2(vn(p*3.1+uD*7.)-.5,vn(p*3.1+uD*7.+50.)-.5);}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/max(dot(d,d),1e-6),0.,1.));}
int opt(int i){return int(uO[i]+.5);}
/** A menu whose first entry is Any: then the drawing's own number decides. */
float menu(int i,float any,float n){return uO[i]<.5?min(floor(any*n),n-1.):uO[i]-1.;}
float A=0.;
void over(inout vec3 c,vec3 x,float w){c=mix(c,x,w);A=mix(A,1.,w);}
void dim(inout vec3 c,float k){c*=k;A=1.-(1.-A)*k;}
void finish(vec3 c,vec3 ground,float grain){
 float a=mix(A,1.,uGround);vec3 lit=max(c-ground*(1.-A)*(1.-uGround),0.)/max(a,1e-4)*grain;
 o=vec4(mix(lit/12.92,pow((lit+.055)/1.055,vec3(2.4)),step(.04045,lit))*a,a);
}
`;

export const LOOP_SHADERS = {
masks: HEAD + /* glsl */`
uniform float uWide;
// Lino cut. Every mask opens its mouth and the next one is waiting in the throat.
void put(inout vec4 c,float d,vec3 col,float px){c=mix(c,vec4(col,1),smoothstep(px,-px,d));}
void inked(inout vec4 c,float d,vec3 col,float w,float px){put(c,d-w,uC[5],px);put(c,d,col,px);}
float eye(vec2 v,float kind,float s,float id,out float dark){
 float r=length(v),d=r-s;dark=1.;
 if(kind<1.){dark=step(.5,fract(r/s*2.5-.2));}
 else if(kind<2.){vec2 a=vec2(v.x,abs(v.y)+s*.62);d=length(a)-s*1.18;dark=1.-step(.13*s,abs(v.x)-.12*s*(1.-abs(v.y)/s))*1.;}
 else if(kind<3.){dark=step(.5,fract(r/s*2.2+atan(v.y,v.x)/TAU-uB/4.*1.));}
 else if(kind<4.){dark=max(step(v.y,s*.0+.0)*0.+step(0.,v.y-s*.02),step(r,s*.42));}
 else{float a=atan(v.y,v.x);d=r-s*(1.+.28*cos(a*7.));dark=step(r,s*.5)*step(s*.2,r)+step(s*.8,r);dark=min(dark,1.);}
 return d;
}
vec4 mask(vec2 q,float id,float open,float px){
 vec4 c=vec4(0);float w=max(.017,px*1.2);
 q+=boil(q*1.3+id*9.,.028);
 float s=q.x<0.?-1.:1.,odd=uS*step(.45,gv(9,id));vec2 a=vec2(abs(q.x),q.y),d=a-vec2(0,.44);
 float wide=mix(.58,.98,gv(1,id)),tall=mix(.92,1.16,gv(2,id)),pw=mix(1.5,4.2,gv(3,id));wide*=1.+mix(-.34,.22,gv(5,id))*d.y;
 vec2 e=vec2(d.x/wide,abs(d.y)/tall);float n=pow(pow(e.x,pw)+pow(e.y,pw),1./pw),hd=(n-1.)*min(wide,tall),ang=atan(d.x,d.y),rr=length(e);
 vec3 A=pick(id),B=pick(id+1.),C=pick(id+2.);
 // Behind the head: a mane, horns, a crown of feathers, ears.
 float kind=menu(1,gv(4,id),5.),m=floor(mix(5.,13.,gv(6,id))),f=ang*m/PI,t=abs(fract(f)-.5)*2.;
 float sway=.05*sin(TAU*uB/2.+ang*2.);
 if(kind<1.){float R=1.12+(.42+sway)*(1.-t);inked(c,(rr-R)*.55,B,w,px);inked(c,(rr-1.12-(R-1.12)*.5+t*.12)*.5,C,w*.6,px);}
 else if(kind<2.){vec2 v=d-vec2(wide*.72,tall*.62);float y=clamp(v.y/.75,0.,1.),x=v.x-.34*sin(y*2.6)*1.2-sway*y;float h=max(abs(x)-.17*(1.-y),max(-v.y-.2,v.y-.75))*.8;inked(c,h,B,w,px);if(h<0.)put(c,.5-abs(fract(v.y*7.+x)-.5)*2.,uC[5],px*8.);}
 else if(kind<3.){float on=smoothstep(1.9,1.5,ang),R=1.05+(.62+sway)*on*sqrt(max(1.-t*t,0.))*(.75+.25*cos(ang*2.));inked(c,(rr-R)*.6,mod(floor(f),2.)<1.?B:C,w,px);float k=(R-1.05);if(rr<R-.02&&rr>1.05)put(c,(t-.09)*.05,uC[5],px);if(rr<R-.1*on&&k>.2)put(c,(abs(rr-1.05-k*.66)-.05)*.5+t*.05,uC[1],px);}
 else if(kind<4.){vec2 v=d-vec2(wide*.92,tall*.5);v=rot(.5+sway)*v;float h=(length(v/vec2(.30,.44))-1.)*.3;inked(c,h,A,w,px);inked(c,h+.1,B,w*.6,px);}
 else{for(int i=2;i>=0;i--){float R=1.1+.17*float(i)+.11*sqrt(max(1.-t*t,0.))+sway*.4*float(i);float ff=abs(fract(f+.5*float(i))-.5)*2.;R=1.08+.17*float(i)+.13*sqrt(max(1.-ff*ff,0.));inked(c,(rr-R)*.6,pick(id+1.+float(i)),w,px);}}
 inked(c,hd,A,w*1.4,px);
 if(hd<0.){
  // The gouge: wedge cuts run in from the edge.
  float cut=abs(fract(ang*mix(9.,17.,gv(7,id))+.5*vn(q*4.))-.5)*2.,deep=mix(.10,.26,gv(8,id));put(c,(cut-.75*(1.+hd/deep))*.03,uC[5],px);
  // Face paint.
  float pat=floor(gv(10,id)*5.);vec2 ck=a-vec2(wide*.62,.10);
  if(pat<1.){vec2 g=fract(ck*9.)-.5;if(length(ck)<.27)put(c,length(g)/9.-.030,C,px);}
  else if(pat<2.){float z=d.y-abs(d.x)*.7;if(d.y>.34&&hd<-.08)put(c,(abs(fract(z*5.)-.5)-.25)*.2,B,px);}
  else if(pat<3.){if(a.x>.1&&hd<-.06)put(c,max((abs(fract(a.y*8.+a.x*3.)-.5)-.22)*.12,length(ck)-.3),B,px);}
  else if(pat<4.){put(c,max(d.x*.6-.12-.1*d.y,-hd*0.+.0-d.y+.05),B,px);}
  else{put(c,max(-(q.x)*1.,hd+.03),B,px);}
  // Eyes shut for a moment and jump on the hit.
  vec2 ep=vec2(wide*mix(.36,.46,gv(11,id)),mix(.62,.78,gv(12,id)));float size=mix(.15,.25,gv(13,id))*(1.+.22*uHit*uE)*(1.+odd*s*.35),dk;
  vec2 v=a-ep;v.x*=s*1.;float ek=uO[2]<.5?floor(cyc(gv(14,id)*5.+odd*step(s,0.)*2.,5.)):uO[2]-1.;
  float ed=eye(v,ek,size,id,dk);inked(c,ed-.045,uC[5],w*.5,px);put(c,ed,dk>.5?uC[5]:pale(),px);
  // Brow.
  vec2 bv=v-vec2(0.,size*1.45+.05*uHit);bv.x*=s;bv.y-=mix(-.35,.45,gv(15,id))*bv.x;if(gv(16,id)>.3)inked(c,max(abs(bv.y+bv.x*bv.x*1.6)-.05,abs(bv.x)-size*1.15),C,w*.8,px);
  if(gv(16,id)<.35){vec2 z=q-vec2(0.,1.05);float k;float td=eye(z,1.,.12,id,k);inked(c,td-.02,C,w,px);put(c,td,k>.5?uC[5]:pale(),px);}
  // Nose.
  float ny=clamp((.66-a.y)/.34,0.,1.),nw=mix(.03,mix(.08,.17,gv(17,id)),ny*ny);inked(c,max(a.x-nw,abs(a.y-.49)-.17)*.9,B,w*.8,px);
 }
 // Lips, teeth, and the way in.
 vec2 ms=vec2(mix(.30,.44,gv(18,id))*(.72+.28*open),.035+.40*open);float me=mix(2.,3.4,gv(19,id));vec2 mq=abs(q)/ms;float mn=pow(pow(mq.x,me)+pow(mq.y,me),1./me),md=(mn-1.)*min(ms.x,ms.y);
 // Distances get squeezed when the mouth is nearly shut, so measure them in real length.
 md=(mn-1.)*length(q)/max(mn,.001);
 inked(c,md-.075,C,w,px);put(c,md-.012,uC[5],px);
 float ta=atan(q.y/ms.y,q.x/ms.x),tk=floor(mix(5.,11.,gv(20,id)))*2.,tt=abs(fract(ta*tk/TAU)-.5)*2.,tooth=(gv(21,id)>.5?1.-tt:sqrt(max(1.-pow(tt,6.),0.))*.7)*.30*smoothstep(.0,.35,open);
 if(md<0.){float hole=1.-tooth;c=mix(vec4(pale(),1),vec4(uC[5],1),smoothstep(.02,.05,abs(mn-hole)-.0)*step(mn,hole));if(mn<hole)c=vec4(0,0,0,open>.02?0.:1.);if(mn<hole&&mn>hole-.05)c=vec4(uC[5],1);if(mn>hole&&gv(21,id)<=.5&&tt>.9)c=vec4(uC[5],1);}
 return c;
}
vec3 behind(vec2 q,float id){
 float a=atan(q.y,q.x),r=log(length(q)+1e-4),k=menu(3,gv(22,id),4.),n=floor(mix(8.,18.,gv(23,id)));float f;
 if(k<1.)f=step(.5,fract(a*n/TAU));else if(k<2.)f=step(.5,fract(r*2.2-uB/2.));else if(k<3.)f=step(.5,fract(a*n*.5/TAU*1.+r*1.2*0.+floor(r*2.-0.)*.5));else f=step(.5,fract(a*floor(n*.4)/TAU+r*.8-uB/4.));
 return mix(uC[0],uC[1],f);
}
vec3 ground;
vec3 choir(vec2 p){
 // Rows of masks that sing in turn; one of them turns into another on every beat.
 float rows=uO[0],cols=rows<2.?3.:rows<3.?4.:6.,h=2./rows,w=2.*uAspect/cols;vec2 g=vec2(p.x/w+cols*.5,(p.y+1.)/h),id=floor(g);vec2 v=(g-id-.5)*vec2(w,h);
 float cell=cyc(id.x,cols)+cyc(id.y,rows)*cols,P=mod(uL,8.)<.5?8.:4.,turns=uL/P,t=uB-cyc(cell*3.+floor(uG[2]*9.),8.)*P/8.,turn=floor(t/P),age=turns<2.?9.:t-turn*P;
 float who=cell*2.3+cyc(turn,turns)*5.1,b=floor(uB*2.),sing=step(.45,h1(cyc(b,P*2.)*3.1+(uG[1]>.5?id.x+id.y:cell)*7.7)),f=fract(uB*2.),open=sing*smoothstep(0.,.25,f)*smoothstep(1.,.5,f)*uO[5];
 float pop=1.+.35*uE*exp(-age*6.)*cos(age*18.),sc=min(w,h)*(rows<2.?.375:.33)*pop*(1.+.06*open),px=uPx/sc;v.y+=.17*h*.9;v=rot(.10*uE*sin(TAU*uB/4.+cell))*v;
 vec2 q=v/sc;q.y-=.04;vec4 m=mask(q,who,open,px);vec3 k=cyc(id.x+id.y,2.)<1.?uC[0]:uC[1];
 // Down the throat it is dark, with a tongue.
 vec2 mq=q/vec2(.5,.46);if(dot(mq,mq)<1.3&&m.a<.5)k=mix(uC[5],pick(who+1.),smoothstep(px,-px,length((q+vec2(0,.30))/vec2(1.2,1.))-.2));
 float ray=step(.5,fract(atan(v.y,v.x)*8./TAU+cell*.3));if(dot(mq,mq)>1.3)k=mix(k,cyc(id.x+id.y,2.)<1.?uC[1]:uC[0],ray*.45*sing);
 ground=k;if(dot(mq,mq)<1.3&&m.a<.5){ground=uC[0];A=1.;}
 A=mix(A,1.,m.a);return mix(k,m.rgb,m.a);
}
void main(){
 vec2 p=(uFrom*vec3(vUv,1.)).xy,sp=p;
 float N=max(1.,uL/4.),z=uB/4.,i=floor(z),f=fract(z);
 float fly=.10*f+.90*pow(smoothstep(.30,1.,f),1.35),talk=.10+.23*uO[5]*(.5+.5*cos(TAU*f*8.))*step(f,.4),open=clamp(mix(talk,1.,smoothstep(.22,.62,f)),0.,1.);
 float ratio=11.,view=.27*(1.-smoothstep(.2,.6,f))+.27*smoothstep(.75,1.,f);
 p.x+=.03*sin(TAU*f);p=rot((.10*uS+.03)*sin(TAU*f)*1.)*p;p.y+=view;
 vec3 c=vec3(0);float got=0.;int far=uWide>1.?-1:0;if(uO[0]>.5){c=choir(sp);got=1.;}else ground=behind(p/(.56*(1.+.07*uE*uHit)*pow(ratio,fly)),cyc(i,N));
 // Seen from further off, the mask flown through a moment ago is still round the edge.
 for(int j=far;j<3&&got<1.;j++){
  float id=cyc(i+float(j),N),sc=.56*(1.+.07*uE*uHit)*pow(ratio,fly-float(j));vec2 q=p/sc;float px=uPx/sc;
  vec4 m=mask(q,id,j<0?1.:j==0?open:.12,px);vec3 under=behind(q,id);
  c+=(1.-got)*m.a*m.rgb;A+=(1.-got)*m.a;got+=(1.-got)*m.a;
  // Outside the head but not in the mouth: ground.
  vec2 mq=q/vec2(.5,.46);if(j>=0&&!(dot(mq,mq)<1.3&&m.a<.5)){float solid=j==0?0.:j==1?1.-smoothstep(.6,1.,f):1.;ground=under;A+=(1.-got)*solid;c+=(1.-got)*under;got=1.;}
 }
 // Ink that missed the paper.
 float g=vn(sp*216.+uD*3.),big=vn(sp*3.+uD*11.);c=mix(c,uC[0],smoothstep(1.-.4*uO[4],1.13-.4*uO[4],g+.18*big)*.55*step(.001,uO[4]));
 finish(c,ground,.96+.06*vn(sp*90.));
}`,
clay: HEAD + /* glsl */`
uniform vec4 uPA[24],uPB[24];
// Modelling clay. A lump lands on every beat, the pile sinks to make room.
float cols_,space_;int who;vec3 local;
vec2 sway(float y){return .10*uE*(y+3.)*(.35+.1*y)*vec2(sin(TAU*uB/uL*max(1.,floor(uL/8.+.5))+y*.5),.5*cos(TAU*uB/uL*max(1.,floor(uL/8.+.5))));}
float rbox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float lump(vec3 p,float k,float R,float H){
 float r=length(p.xz);
 if(k<1.){vec3 e=vec3(R,H,R);float a=length(p/e),b=length(p/(e*e));return a*(a-1.)/max(b,1e-3);}
 if(k<2.)return length(vec2(r-R+H,p.y))-H;
 if(k<3.)return rbox(p,vec3(R*.86,H,R*.86),.13);
 if(k<4.){float w=mix(R,.10,clamp(p.y/H*.5+.5,0.,1.));return max(r-w,abs(p.y)-H+.05)*.75-.05;}
 if(k<5.){float a=atan(p.z,p.x);vec2 d=vec2(r-R*(.80+.17*cos(a*6.)),abs(p.y)-H)+.09;return (min(max(d.x,d.y),0.)+length(max(d,0.)))*.8-.09;}
 if(k<6.){vec2 d=vec2(r-R*(.78+.10*cos(p.y*13.)),abs(p.y)-H)+.10;return (min(max(d.x,d.y),0.)+length(max(d,0.)))*.8-.10;}
 if(k<7.){float d=9.;for(int i=0;i<4;i++){float a=float(i)*TAU/4.;d=min(d,length((p-vec3(cos(a)*(R-H),0,sin(a)*(R-H))))-H);}return min(d,max(length(p.xz)-R*.5,abs(p.y)-H*.85)-.02);}
 if(k<8.){float a=length(p.xz);vec2 q=vec2(a,p.y);float cap=max(length(vec2(a,(p.y+H*.1)*R/(H*1.1)))-R,-(p.y+H*.1))*.6,stem=max(a-R*.36,abs(p.y)-H);return min(cap,stem)-.03;}
 vec3 q=p;q.y*=R/H;float a=atan(q.z,q.x)*5.;return (length(q)-R*(.84+.16*cos(a)*(1.-abs(q.y)/R)))*.6*H/R;
}
float map(vec3 p){
 p.xz-=sway(p.y);float cell=0.;
 if(cols_>1.){float c=clamp(floor(p.x/space_+.5),cols_>3.?-3.:-1.,cols_>3.?3.:1.);p.x-=c*space_;cell=cyc(c,3.);if(cols_>3.){float z=clamp(floor(p.z/space_+.5),-3.,0.);p.z-=z*space_;cell=cyc(cell+z,3.);}}
 float best=99.,out_=length(p.xz);
 for(int i=0;i<8;i++){
  int j=int(cell)*8+i;vec4 a=uPA[j],b=uPB[j];
  // Far lumps only need their box.
  float far=max(abs(p.y-a.x)-a.y-.12,out_-b.x*(1.+(1.-a.z)*.55)-.12);if(far>best)continue;if(far>.25){best=far;who=j;local=vec3(9);continue;}
  vec3 q=p;q.y-=a.x;float bulge=1.+(1.-a.z)*.55;q.xz=rot(b.y)*q.xz/bulge;q.y/=a.z;
  float d=lump(q,a.w,b.x,a.y/a.z)*min(a.z,1.);
  if(d<best){best=d;who=j;local=q;}
 }
 return best;
}
float dent(vec3 q){return .012*(vn(q.xy*5.+q.z*3.+uD*5.)+vn(q.zy*6.-q.x*2.+uD*9.)-1.)+.030*smoothstep(.60,.95,vn(q.xz*1.7+q.y*1.9+float(who)*4.));}
float full(vec3 p){float d=map(p);return d<.1?d+dent(local):d;}
void main(){
 vec2 p=(uFrom*vec3(vUv,1.)).xy;
 cols_=opt(0)<1?1.:opt(0)<2?3.:7.;space_=cols_<4.?1.95:2.15;
 float turn=uO[1]+.12*sin(TAU*uB/uL),high=mix(-.15,.75,uO[2])+(cols_>3.?.35:0.),dist=cols_>3.?6.8:cols_>1.?5.4:mix(3.7,4.7,uG[3]);
 vec3 look=vec3(0,cols_>3.?-1.2:-1.35,cols_>3.?-1.:0.),ro=look+dist*vec3(sin(turn)*cos(high),sin(high),cos(turn)*cos(high));ro.y+=.05*uE*uHit;
 vec3 w=normalize(look-ro),u=normalize(cross(w,vec3(0,1,0))),v=cross(u,w),rd=normalize(p.x*u+p.y*v+2.1*w);
 float L=length(p-vec2(-.5,.6));vec3 back=mix(uC[1],uC[0],smoothstep(.2,2.2,L));
 // A painted disc on the backdrop beats with the hit.
 float disc=length(p-vec2(mix(-.7,.7,uG[4]),.1))-(uO[3]+.05*uE*uHit)+.012*(vn(p*5.+uD)-.5);if(uO[3]>.02)back=mix(back,pick(floor(uG[6]*3.)),smoothstep(.006,-.006,disc)*.9);
 vec3 c=back,K=normalize(vec3(-.55,.85,.6));float t=1.5,near=9.,nearT=0.;bool hit=false;
 for(int i=0;i<110;i++){float d=full(ro+rd*t);if(d<.0008*t){hit=true;near=0.;break;}if(d/t<near){near=d/t;nearT=t;}t+=d*.85;if(t>17.)break;}
 // A ray that only just misses is half on the edge.
 float cover=hit?1.:1.-smoothstep(0.,uPx*.8,near);
 if(cover>0.){if(!hit)t=nearT;
  vec3 q=ro+rd*t;map(q);int id=who;vec3 l=local;vec4 a=uPA[id],b=uPB[id];vec2 e=vec2(.004,-.004);
  vec3 n=normalize(e.xyy*full(q+e.xyy)+e.yyx*full(q+e.yyx)+e.yxy*full(q+e.yxy)+e.xxx*full(q+e.xxx));
  // Thumbprints: whorls pressed in here and there.
  vec2 fp=vec2(atan(l.z,l.x)*b.x,l.y)*3.2,ci=floor(fp),cf=fract(fp)-.5;float pr=h2(ci+b.z*7.+floor(uD/2.)*13.);
  if(pr>1.-uO[6]){float r=length(cf*vec2(1.25,.9)+.07*vec2(vn(fp*3.),vn(fp*3.+9.)));float ridge=cos(r*85.)*smoothstep(.42,.2,r);n=normalize(n+.13*ridge*vec3(n.z,.4,-n.x));}
  vec3 one=pick(b.z),two=pick(b.z+1.);float mar=vn(vec2(l.y*3.+vn(l.xz*2.)*3.,atan(l.z,l.x)*1.2+4.));vec3 m=one;
  float style=fract(b.w*7.)+uO[5]-.6;if(uO[5]<.01)style=0.;if(style>.72)m=mix(one,two,smoothstep(.45,.55,fract(mar*2.5)));else if(style>.52)m=mix(one,two,smoothstep(-.04,.04,sin(l.y*16.)));else if(style>.40){vec2 g=fract(fp*.9)-.5;m=mix(one,uC[0],smoothstep(.30,.27,length(g)));}
  float sh=1.,s=.05;for(int i=0;i<18;i++){float d=map(q+n*.02+K*s);sh=min(sh,9.*d/s);s+=clamp(d,.04,.35);if(sh<.01||s>5.)break;}sh=clamp(sh,0.,1.);
  float ao=clamp(map(q+n*.22)/.22,0.,1.)*.6+.4,dif=max(dot(n,K),0.),wrap=max(dot(n,K)*.5+.5,0.);
  // Googly eyes on some lumps.
  float gloss=.16;
  if(b.w>1.-uO[4]&&a.w!=1.&&a.w!=3.){vec3 fq=q;float face=uPB[id].x;float cx=cols_>1.?floor((q.x)/space_+.5)*space_:0.;vec2 sw=sway(q.y);vec2 g=vec2(dot(q-vec3(cx+sw.x,0,0),u),q.y-a.x);
   if(dot(n,-w)>.05){float ex=abs(g.x)-face*.33;float r=length(vec2(ex,g.y)),R=.155+.05*h1(b.w*9.);if(r<R){m=vec3(.97);vec2 look2=.05*vec2(sin(TAU*uB/2.+b.w*9.),cos(TAU*uB/2.)-.3);if(length(vec2(ex*1.,g.y)-vec2(look2.x*sign(g.x),look2.y))<R*.55)m=vec3(.03);gloss=.6;if(r>R-.012)m*=.55;}}}
  vec3 H=normalize(K-rd);float sp=pow(max(dot(n,H),0.),38.);
  c=m*(dif*sh*vec3(1.08,1.0,.90)*.98+wrap*ao*.42*mix(vec3(1),uC[1],.35)+.16*ao*mix(uC[0],vec3(.7),.5));c+=sp*sh*gloss+m*pow(1.-max(dot(n,-rd),0.),3.)*.22*ao;
  c=c/(1.+max(c-.8,0.)*.5);cover*=1.-smoothstep(7.,15.,t)*.75;c=mix(back,c,cover);A=cover;
 }
 finish(c,back,1.);
}`,
paperstage: HEAD + /* glsl */`
// Cut paper on a stage. Eight sheets spring up one after another; each folds away just before its next turn.
float shape(float k,vec2 q,float id,out float inlay){
 // q.x -.5...5 across one cut-out, q.y up from the fold. Below nought is paper.
 float r1=h1(id*3.1+1.),r2=h1(id*5.7+2.),d;inlay=9.;q.x-=(r2-.5)*.10*step(.5,k);
 if(k<1.){d=length(q-vec2(0,-.05))-(.62+.16*r1);d=min(d,q.y-.30);inlay=abs(fract((length(q-vec2(0,-.05)))*7.)-.5)*.14-.022;}
 else if(k<2.){float h=.55+.75*r1,w=.40;d=max(abs(q.x)-w,q.y-h-max(0.,(w-abs(q.x))*(r2>.4?1.1:.0)));vec2 g=vec2(fract(q.x/.27+.5)-.5,fract(q.y/.27)-.5)*.27;inlay=max(max(abs(g.x)-.062,abs(g.y-.0)-.085),max(abs(q.x)-.38,max(q.y-h+.02,.10-q.y)));}
 else if(k<3.){float h=.85+.55*r1;d=min(max(abs(q.x)-.045,q.y-h),length((q-vec2(0,h))/vec2(1,1.+.5*r2))-.36);vec2 v=q-vec2(0,h);inlay=min(max(abs(v.x)-.016,v.y-.22),min(seg(vec2(abs(v.x),v.y),vec2(0,-.15),vec2(.19,.04)),seg(vec2(abs(v.x),v.y),vec2(0,.02),vec2(.15,.18)))-.014);}
 else if(k<4.){float h=.95+.6*r1;vec2 v=q-vec2(.05*sin(q.y*4.),h);float a=atan(v.y,v.x),n=5.+floor(r2*4.),R=.30+.13*abs(cos(a*n*.5));d=min(max(abs(q.x-.05*sin(q.y*4.))-.04,q.y-h),(length(v)-R)*.85);vec2 lf=vec2(abs(q.x)-.17,q.y-h*.42-abs(q.x)*.5);d=min(d,length(lf/vec2(1.7,.55))*.55-.075);inlay=min(length(v)-.13,(abs(length(v)-.25)-.015));}
 else if(k<5.){float x=q.x*3.;float i=floor(x+.5),h=.7+.8*h1(id*7.+i);float bend=.12*sin(q.y*2.+id+i);d=(abs(x-i-bend*3.)-.5*(1.-q.y/h))*.30;d=max(d,q.y-h);inlay=max(abs(x-i-bend*3.)*.33-.012,q.y-h*.7);}
 else if(k<6.){vec2 v=q-vec2(-.05,.42+.2*r1);d=min(length(q-vec2(0,.12))-.50,max(length(v)-.46,-(length(v-vec2(.16,-.08))-.30)));inlay=min(abs(length(v)-.395)-.014,abs(length(q-vec2(0,.12))-.34)-.02);}
 else if(k<7.){float h=.62+.25*r1;vec2 a=vec2(0,.0);d=seg(q,a,vec2(0,h*.6))-.16;d=min(d,seg(q,vec2(0,h*.75),vec2(0,h*.95))-.21);for(int i=0;i<4;i++){float x=(float(i)-1.5);vec2 b=vec2(x*.125,h+.1),e=b+vec2(x*.09,.38-.07*x*x);d=min(d,seg(q,b,e)-.058);}d=min(d,seg(q,vec2(.14,h*.72),vec2(.40,h+.16))-.062);vec2 v=q-vec2(0,h*.85);float R=length(v/vec2(1.5,1.));inlay=min(abs(R-.095)-.012,R-.042);}
 else if(k<8.){float h=.8+.7*r1;vec2 v=q-vec2(0,h);d=min(max(abs(q.x)-.05,q.y-h),length(vec2(v.x,abs(v.y)+.22))-.47);float R=length(v);inlay=min(R-.075,abs(R-.17)-.028);}
 else{float h=.9+.5*r1;d=max(max(abs(q.x)-.5,q.y-h),-max(abs(q.x)-.27,q.y-(h-.52)-sqrt(max(.073-q.x*q.x,0.))));inlay=max(abs(q.y-h+.09)-.035,abs(fract(q.x*6.)-.5)*.16-.045);}
 return min(d,q.y-.07);
}
float wide(float j){return mix(.26,.50,h1(j*2.3+uG[1]*30.))*uO[2]*2.;}
float sheet(vec2 p,float j,float id,float k,out float inlay,out float up){
 float lay=uO[0],w=wide(id),turn=(mod(j,2.)<1.?1.:-1.)*.10*uE*sin(TAU*uB/uL*max(1.,floor(uL/8.))+j);vec2 q;float n=0.,lean=(h1(id*2.9+3.)-.5)*uS;
 if(lay<1.){q=vec2(p.x+turn+h1(id)*3.,p.y+1.08-j*.155);q.x+=lean*q.y*1.6;q.x+=20.*w;}
 else if(lay<2.){float s=p.y>0.?1.:-1.;q=vec2(p.x*s+turn+h1(id)*3.,1.04-abs(p.y)-j*.075);q.x+=lean*q.y*2.4;w*=.52;}
 else{n=floor(mix(5.,12.,h1(id*3.+uG[3]*9.)))+floor(j*.6);float r=length(p);p=rot(TAU*(turn*.25+h1(id))+lean*r*1.6)*p;float a=atan(p.y,p.x)/TAU+1.;w=TAU*(.20+.15*j)/n*.92;q=vec2(fract(a)*n,r-.09-.135*j);q.x*=1.;q.y/=w;float c=floor(q.x);q.x=fract(q.x)-.5;q.x*=max(r,.05)*TAU/n/w;up=q.y/max(k,.02);inlay=9.;float d=shape(menu(1,h1(id*1.7+uG[4]*50.),9.),vec2(q.x,up),id*17.,inlay);inlay*=w;return d*w;}
 float c=floor(q.x/w);q.x=fract(q.x/w)-.5;q.y/=w;up=q.y/max(k,.02);
 float d=shape(menu(1,h1(id*1.7+uG[4]*50.),9.),vec2(q.x,up),c+id*17.,inlay);inlay*=w;return d*w;
}
void main(){
 vec2 p=(uFrom*vec3(vUv,1.)).xy,s=p;p+=boil(p*.8,.010);
 float e=uPx*1.6,lay=uO[0],P=mod(uL,8.)<.5?8.:4.,n=uL/P;vec3 sky=mix(uC[0],uC[1],smoothstep(-1.,1.2,p.y+.3*sin(p.x))),c=sky;
 // The sun hangs behind and kicks.
 vec2 sp=p-vec2(mix(-.8,.8,uG[5])*step(lay,1.),lay<1.?.42:0.);float a=atan(sp.y,sp.x),ray=floor(mix(9.,20.,uG[6])),R=uO[3]*(1.+.13*uE*uHit);
 float rays=length(sp)-R*1.55-R*.5*(abs(fract(a*ray/TAU+uB/uL)-.5)*2.-.5);
 if(uO[3]>.01){
  dim(c,1.-.56*uO[4]*smoothstep(.07,-.05,length(sp-vec2(.04,-.05))-R*1.55));over(c,uC[4],smoothstep(e,-e,rays));dim(c,1.-.56*uO[4]*smoothstep(.05,-.05,length(sp-vec2(.03,-.04))-R));
  over(c,uC[2],smoothstep(e,-e,length(sp)-R));over(c,uC[0],smoothstep(e,-e,abs(length(sp)-R*.72)-.014));
 }
 for(int i=7;i>=0;i--){
  float j=float(i),at=uB-cyc(7.-j+floor(uG[8]*3.)*2.*mod(j,2.),8.)*P/8.,turn=floor(at/P),age=at-turn*P,id=j+8.*cyc(turn,n)+floor(uG[9]*40.);
  float k=(1.-exp(-age*5.)*cos(age*11.)*1.)*(1.-smoothstep(P-.5,P-.02,age));k=mix(k,min(k,1.),1.-uE)*(1.+.05*uE*uHit);if(k<.03)continue;
  float in_,up,x1,x2;
  vec2 off=vec2(.045,-.055)*(.5+.5*k)*(lay<1.?vec2(1.,1.):vec2(1));
  float d=sheet(p,j,id,k,in_,up),ds=sheet(p-off*.75,j,id,k,x1,x2);
  dim(c,1.-uO[4]*smoothstep(.055,-.045,ds));
  vec3 A=pick(id+j),B=pick(id+j+1.);if(h1(id*9.)>.84){A=uC[5];B=pick(id+j);}else if(h1(id*4.4)>.45)B=h1(id*6.6)>.5?uC[0]:uC[5];
  float light=mix(.55,1.,clamp(k,0.,1.))*(.80+.20*smoothstep(0.,.9,up))+.10*max(k-1.,0.);
  float grain=.93+.10*vn(p*95.+id*3.)+.05*vn(p*vec2(23.,140.)+id);
  float in2=step(d,-.012);vec3 m=mix(A,B,smoothstep(uPx,-uPx,in_)*in2);m*=1.-.22*smoothstep(.012,.0,in_)*step(.002,in_)*in2;
  m=m*light*grain;m=mix(m,m*1.12+.10,smoothstep(-.008,-.004,d));
  over(c,m,smoothstep(e,-e,d));
 }
 finish(c,sky,1.);
}`,
brush: HEAD + /* glsl */`
uniform vec4 uP[368];uniform vec4 uK[8],uBox[8];
// Thick paint. Every hit is one more stroke; the oldest dries up from its start.
void main(){
 vec2 p=(uFrom*vec3(vUv,1.)).xy,s=p;float fold=uO[0],n=fold<4.?fold+1.:6.;
 if(n>1.){if(n<3.){if(p.x<0.){p.x=-p.x;}}else{float a=atan(p.y,p.x),q=TAU/n;a=mod(a+q*.5,q)-q*.5;if(a<0.){a=-a;}p=length(p)*vec2(cos(a),sin(a));}}
 float weave=.5+.5*sin(s.x*330.)*sin(s.y*330.);
 vec3 cloth=mix(uC[0],uC[1],.6*smoothstep(.35,.65,vn(vec2(s.x*1.1+s.y*.5,s.y*7.)+uG[2]*20.)))*(.93+.05*weave+.05*vn(s*60.)),c=cloth;
 vec2 K=normalize(vec2(-.5,.8));
 for(int k=0;k<8;k++){
  vec4 b=uBox[k];vec2 lo=b.xy-p,hi=p-b.zw;if(max(max(lo.x,lo.y),max(hi.x,hi.y))>.05)continue;
  vec4 g=uK[k];float best=9.,L=0.,W=1.,side=0.;vec2 dir=vec2(1,0),was=vec2(0);
  for(int i=0;i<45;i++){vec4 A=uP[k*46+i],B=uP[k*46+i+1];vec2 q=p-A.xy,d=B.xy-A.xy;float dd=max(dot(d,d),1e-7),h=clamp(dot(q,d)/dd,0.,1.),w=mix(A.w,B.w,h),m=length(q-d*h)/w;vec2 now=d/sqrt(dd),bend=h<=0.&&i>0?normalize(now+was+1e-5):now;was=now;
   // Later parts of a stroke lie over earlier ones.
   if(m<best*(h<=0.?1.0002:1.)&&(m<1.04||best>1.04)||(m<.98&&i>0&&mix(A.z,B.z,h)>L+3.5*w)){best=m;dir=now;W=w;float cr=bend.x*q.y-bend.y*q.x;bool end=(i==0&&h<=0.)||(i==44&&h>=1.);L=mix(A.z,B.z,h)+(end?dot(q-d*h,dir):0.);side=end?cr/w:m*sign(cr);}}
  float v=side,id=g.x,total=g.y,wet=g.z;
  // Bristles: long streaks that split up as the paint runs out.
  float hair=vn(vec2(v*13.+id*7.,L*1.1+id)),fine=vn(vec2(v*42.+id*3.,L*2.4)),dry=smoothstep(.35,1.05,L/total)*wet+.35*smoothstep(.75,1.,best);
  float cover=smoothstep(.0,.12,hair*.62+fine*.38-dry*.62+.16)*smoothstep(1.02,.94,best+.10*(hair-.5));
  vec2 nor=vec2(-dir.y,dir.x);
  // Paint casts a small shadow on what is under it.
  vec2 sh=p-vec2(.012,-.016);dim(c,1.-.35*smoothstep(1.10,.96,best)*(1.-cover)*step(.92,best)*step(dot(nor*v,K),0.));
  if(cover<=0.)continue;
  float e=.05,hv=vn(vec2((v+e)*13.+id*7.,L*1.1+id)),fv=vn(vec2((v+e)*42.+id*3.,L*2.4));float slope=((hv-hair)*.55+(fv-fine)*.55)*2.1;
  slope-=smoothstep(.72,.95,best)*clamp(v*1.5,-1.,1.);
  float lit=dot(nor,K)*slope;
  vec3 A=pick(id),B=pick(id+1.);float two=smoothstep(.40,.60,hair*.55+(v*.5+.5)*.45+(g.w-.5)*.5);vec3 m=mix(A,B,two);if(h1(id*3.3)>.78)m=mix(uC[5],A,two*.55);if(h1(id*5.1)>.85)m=mix(uC[0],m,.35+.5*two);
  m*=.92+.16*fine;m+=max(lit,0.)*.34;m*=1.+min(lit,0.)*.42;
  over(c,m,cover);
 }
 // Splashes thrown off when a stroke lands.
 if(uO[1]>.001)for(int k=0;k<8;k++){vec4 g=uK[k];vec4 z=uP[k*46+45];if(uBox[k].x>5.)continue;for(int i=0;i<5;i++){float r=h1(g.x*7.+float(i)*3.),a=r*TAU*3.,l=z.w*(1.2+1.6*h1(g.x+float(i)*9.));vec2 q=p-z.xy-l*vec2(cos(a),sin(a));float d=length(q)-uO[1]*(.012+.04*h1(r*77.));d+=.004*(vn(p*40.)-.5);over(c,pick(g.x)*(1.+.35*clamp(dot(q,K)*50.,-.5,.8)),smoothstep(uPx,-uPx,d));}}
 finish(c,cloth,1.);
}`,
dancers: HEAD + /* glsl */`
uniform vec4 uJ[190];uniform vec2 uW[19];
// Scissor-cut dancers. A new pose on every beat, with the last ones still hanging behind.
float cone(vec2 p,vec4 l,vec2 r){vec2 q=p-l.xy,d=l.zw-l.xy;float h=clamp(dot(q,d)/max(dot(d,d),1e-6),0.,1.);return length(q-d*h)-mix(r.x,r.y,h);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float body(vec2 p,int set,int echo){int o=(set*5+echo)*19;float d=9.;for(int i=0;i<19;i++){if(uW[i].x<=0.)continue;d=smin(d,cone(p,uJ[o+i],uW[i]),.034);}return d;}
/** Rings must show on a dark floor as well. */
vec3 pale2(){return dot(uC[1],vec3(.3,.6,.1))<.25?pale():uC[5];}
float leaf(vec2 p,float n){float r=length(p),a=atan(p.y,p.x);return (r-.55-.40*cos(a*n)*smoothstep(0.,.5,r))*.5;}
void main(){
 vec2 p=(uFrom*vec3(vUv,1.)).xy,s=p;p+=boil(p*.9,.013);float px=uPx;
 float bar=floor(uB/4.),lay=uO[0];
 // The ground is a few big sheets that trade colours on the bar.
 float g0=menu(4,uG[1],4.);vec2 z=p+vec2((uG[2]-.5)*.6,0);float cell;
 if(g0<1.)cell=floor(z.x*1.1+.12*z.y+10.);else if(g0<2.)cell=step(0.,z.x+.1*z.y)+2.*step(0.,z.y-.12*z.x);else if(g0<3.)cell=floor(length(z)*1.7+.04*vn(z*4.));else cell=floor((atan(z.y,z.x)/TAU+.5)*8.);
 float t=cyc(cell+bar,2.);
 // Cut leaves drift behind and rock with the beat.
 if(uO[5]>.5)for(int i=0;i<4;i++){float f=float(i);vec2 q=p-vec2(-1.35+.9*f,mix(-.5,.6,h1(f+uG[3]*20.)));q=rot(h1(f*3.+uG[4]*9.)*TAU+.12*uE*sin(TAU*uB/4.+f))*q/.62;float d=leaf(q,floor(3.+4.*h1(f+uG[5]*7.)));float in_=smoothstep(px*2.,-px*2.,d);t=mix(t,1.-t,in_);}
 vec3 floor_=mix(uC[0],uC[1],t),c=floor_;float size=mix(.86,1.05,uG[7]);
 for(int e=opt(1);e>=0;e--){
  float f=float(e);vec3 col=e==0?uC[5]:pick(f+bar);float best=9.;vec2 loc=p;
  if(lay<.5){float grow=1.+f*mix(.0,.16,uG[8]);vec2 q=(p-vec2(f*(uG[9]-.5)*.75,0.))/(size*.86*grow);best=body(q,0,e)*size*.86*grow;loc=q;}
  else if(lay>1.5&&lay<2.5){for(int k=-1;k<=1;k++){float i=float(k);vec2 q=(p-vec2(i*1.12+f*.05*(i==0.?0.:i),f*.045))/(size*.92);if(k!=0)q.x*=i;float d=body(q,k==0?0:1,e)*size*.92;if(d<best){best=d;loc=q;}}}
  else if(lay>2.5&&lay<3.5){float n=6.+2.*floor(uG[10]*2.),R=.14+.02*f,a=atan(p.x,p.y)/TAU*n+2.*uB/uL,id=floor(a+.5);for(int k=0;k<2;k++){float ii=k==0?id:id+sign(a-id);float aa=(ii-2.*uB/uL)*TAU/n;vec2 q=rot(-aa)*p;q=(q-vec2(0,R+.42))/.54;float d=body(q*vec2(cyc(ii,2.)<1.?1.:-1.,1.),0,e)*.54;if(d<best){best=d;loc=q;}}}
  else if(lay>3.5){vec2 g=vec2(.62,1.0);vec2 q=p;float row=floor(q.y/g.y+.5);q.x+=mod(row,2.)*.31+f*.035;float id=floor(q.x/g.x+.5);for(int k=0;k<2;k++){float ii=k==0?id:id+sign(q.x/g.x-id);vec2 r=vec2(q.x-ii*g.x,q.y-row*g.y+.06-f*.015)/.47;float odd=cyc(ii+row,2.);r.x*=odd<1.?1.:-1.;float d=body(r,int(odd),e)*.47;if(d<best){best=d;loc=r;}}}
  else{vec2 q=vec2(abs(p.x)-.62-f*.05,p.y+.0)/(size);best=body(q,0,e)*size;loc=q;}
  if(e==0){
   // Rings step out from the figures on the hit.
   float ring=best/.085-1.2;if(uO[2]>.01&&best>.05&&ring<3.4*uO[2]){float r=fract(ring);if(r<.42)over(c,pale2(),step(ring,3.4*uO[2]*uHit));}
   col=mix(uC[5],uC[2],step(.5,uG[12]));vec3 k2=step(.5,uG[12])>.5?uC[5]:uC[4];float style=menu(3,uG[13],5.);
   over(c,pale(),smoothstep(px,-px,best-.016));
   float m=0.;if(style<1.)m=step(.5,fract(loc.y*6.+.6*vn(loc*4.)));else if(style<2.){vec2 g=fract(loc*7.)-.5;m=step(length(g),.24);}else if(style<3.)m=step(.5,fract((loc.x+loc.y)*6.));else if(style<4.)m=step(-.0,loc.x);
   col=mix(col,k2,m*step(best,-.02));
  }
  over(c,col,smoothstep(px,-px,best));
 }
 finish(c,floor_,.95+.08*vn(s*80.)+.03*vn(s*vec2(16.,190.)));
}`,
};
