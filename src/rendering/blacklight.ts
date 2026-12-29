import { lightOutGLSL } from './light-out';
import { tileMapGLSL } from './tile-map';

/** Blacklight: a wall of line drawing on black, each patch its own motif, with colour travelling through it so that only parts of it are lit. */
export const blacklightGLSL = lightOutGLSL + tileMapGLSL + /* glsl */`
float doodleTime,doodleThick;
// Light of a line d away, with w a pixel's width in the same measure.
float doodleInk(float d,float thick,float w){return 1.-smoothstep(thick-w,thick+w,abs(d));}
float doodleSolid(float d,float w){return smoothstep(w,-w,d);}
// The lines of a motif come back; what it fills and what is drawn in its second colour are left here.
float doodleBody,doodleAccent;
void doodleDot(vec2 q,float r,float w){doodleAccent=max(doodleAccent,doodleSolid(length(q)-r,w));}
float doodleHeart(vec2 q){q.x=abs(q.x);q.y+=.25;return q.x+q.y>1.?length(q-vec2(.25,.75))-.3535534:sqrt(min(dot(q-vec2(0.,1.),q-vec2(0.,1.)),dot(q-.5*max(q.x+q.y,0.),q-.5*max(q.x+q.y,0.))))*sign(q.x-q.y);}
float doodleStar(vec2 q,float n,float deep){float A=PI/n,a=mod(atan(q.x,q.y)+A,2.*A)-A;vec2 e=length(q)*vec2(cos(a),abs(sin(a)));vec2 tip=vec2(1.,0.),dent=deep*vec2(cos(A),sin(A)),d=dent-tip;return dot(e-tip,normalize(vec2(-d.y,d.x)))*-1.;}
// Which motif a patch gets: the family is a short list, and the hash picks from it.
int doodlePick(float h,bool middle){
 int f=int(uDoodlePattern+.5);
 if(f==0)return middle?20:int(h*24.);
 ivec4 a;ivec2 b=ivec2(-1);
 if(f==1){a=ivec4(20,1,5,8);b=ivec2(22,1);}else if(f==2){a=ivec4(2,23,2,2);}else if(f==3){a=ivec4(0,7,15,9);b=ivec2(0,4);}
 else if(f==4){a=ivec4(13,3,21,7);b=ivec2(3,21);}else if(f==5){a=ivec4(6,12,11,18);b=ivec2(11,4);}else if(f==6){a=ivec4(20,9,23,9);b=ivec2(4,9);}
 else if(f==7){a=ivec4(14,15,19,24);b=ivec2(3,14);}else if(f==8){a=ivec4(10,17,10,1);b=ivec2(11,10);}else if(f==9){a=ivec4(16,1,10,6);b=ivec2(2,16);}
 else if(f==10){a=ivec4(25,2,12,11);b=ivec2(28,25);}else{a=ivec4(26,27,21,22);b=ivec2(26,27);}
 if(middle)return a.x;int n=b.x<0?4:6,k=int(h*float(n));return k<4?a[k]:b[k-4];
}
// One motif in a patch: q runs from -1 to 1, w is a pixel there.
float doodleMotif(vec2 q,int k,vec2 id,float w){
 float h2=hash21(id+8.),h3=hash21(id+15.),dir=h3<.5?-1.:1.,r=length(q);
 float turn=TAU*uDoodleSpin*doodleTime*dir+h2*TAU,a=atan(q.y,q.x),flow=uDoodleFlow*doodleTime*dir,t=doodleThick,body=doodleSolid(r-.95,w),v=0.;
 doodleBody=body;doodleAccent=0.;
 // Things with a top stay nearly upright and rock.
 vec2 up=spin((h2-.5)*.5+.12*sin(turn))*q;
 if(k==0){ // spiral, with beads on its back
  float x=r*3.2-(a+turn)/TAU;v=doodleInk((abs(fract(x)-.5))/3.2,t*.85,w)*smoothstep(.02,.1,r);v=max(v,doodleInk(r-.9,t,w));
  float s=mod(a+turn,TAU/22.)-TAU/44.;v*=step(r,.93);doodleAccent=doodleSolid(length(vec2((r-1.05),s*1.05))-.07,w);return v;
 }
 if(k==1){ // flower
  float n=5.+floor(h2*5.),b=cos(n*(a+turn))*.5+.5;float e=r-mix(.42,.9,sqrt(b));v=doodleInk(e*.6,t,w);doodleBody=doodleSolid(e*.6,w);
  v=max(v,doodleInk((r-mix(.2,.6,b))*.6,t*.6,w));doodleDot(q,.15,w);return v;
 }
 if(k==2){ // eye
  vec2 e=spin(floor(h2*4.)*PI*.25)*q;float lid=length(vec2(e.x*.72,abs(e.y)+.38))-.8,look=.22*sin(turn);
  v=doodleInk(lid,t,w);float iris=length(e-vec2(look,0.));v=max(v,step(lid,0.)*doodleInk(iris-.34,t,w));doodleAccent=step(lid,0.)*max(doodleSolid(iris-.16,w),doodleInk(iris-.25,t*.4,w));
  float s=mod(a,TAU/20.)-TAU/40.;v=max(v,step(.03,lid)*doodleInk(s*r,t*.6,w)*body);doodleBody=doodleSolid(lid,w);return v;
 }
 if(k==3){ // scales
  vec2 g=vec2(q.x*2.4,q.y*2.4+flow*.5);float row=floor(g.y*4.),c=0.;
  for(int i=0;i<3;i++){float n=row-1.+float(i);vec2 f=vec2(fract(g.x+mod(n,2.)*.5)-.5,g.y-n*.25);if(f.y>=0.&&dot(f,f)<.25){c=length(f)-.5;break;}}
  v=max(doodleInk((c+.04)/2.4,t*.7,w),doodleInk((c+.2)/2.4,t*.4,w));doodleAccent=doodleSolid((c+.34)/2.4,w)*body;return max(v*body,doodleInk(r-.95,t,w));
 }
 if(k==4){ // rings of dots
  float ring=floor(r*4.),rr=(ring+.5)/4.,n=max(1.,floor(rr*17.)),s=(fract((a+turn*(mod(ring,2.)*2.-1.))/TAU*n)-.5)*TAU/n*r;
  v=doodleSolid(length(vec2(r-rr,s))-.075-.03*sin(TAU*(flow+rr)),w)*step(r,1.);if(ring<.5)v=doodleSolid(r-.13,w);if(mod(ring,2.)>.5){doodleAccent=v;v=0.;}return v;
 }
 if(k==5){ // leaf
  vec2 e=spin(h2*TAU)*q;e.y+=.12*sin(e.x*3.+TAU*flow);float leaf=length(vec2(e.x*.62,abs(e.y)+.55))-.83;v=doodleInk(leaf,t,w)+step(leaf,0.)*doodleInk(e.y,t*.6,w);
  float vein=(fract((e.x-abs(e.y)*.9)*3.5)-.5)/3.5;doodleAccent=step(leaf,-.02)*doodleInk(vein*.75,t*.55,w);doodleBody=doodleSolid(leaf,w);return min(v,1.);
 }
 if(k==6){ // sun
  float n=9.+floor(h2*6.),s=abs(fract((a+turn)/TAU*n)-.5)*2.;float ray=r-mix(.5,.95,1.-s);v=max(doodleInk(ray*.55,t,w),doodleInk(r-.4,t,w));
  // It has a face.
  vec2 m=vec2(abs(up.x),up.y);v=max(v,step(r,.38)*step(up.y,-.02)*doodleInk(length(up-vec2(0.,.02))-.2,t*.5,w));doodleDot(m-vec2(.14,.1),.05,w);doodleBody=doodleSolid(ray*.55,w);return v;
 }
 if(k==7){ // wave rings
  float x=(r+.05*cos(8.*(a+turn)))*4.-flow;v=doodleInk((abs(fract(x)-.5))/4.,t*.8,w)*body;return v;
 }
 if(k==8){ // mushroom
  vec2 e=up*1.05-vec2(0.,.05);float cap=max(length(vec2(e.x*.92,(e.y-.02)*1.15))-.8,-(e.y-.02+.08*cos(e.x*3.4)));float wide=.2+.1*smoothstep(-.2,-.9,e.y);
  float stem=max(abs(e.x)-wide,max(e.y+.03,-e.y-.88));v=max(doodleInk(cap,t,w),doodleInk(stem,t*.9,w)*step(0.,cap));
  doodleAccent=step(cap,-.05)*max(max(doodleSolid(length(e-vec2(0.,.52))-.15,w),doodleSolid(length(vec2(abs(e.x)-.42,e.y-.27))-.11,w)),doodleSolid(length(vec2(abs(e.x)-.17,e.y-.2))-.06,w));
  float gill=(fract(e.x*9.)-.5)/9.;v=max(v,step(abs(e.x),.55)*step(e.y,-.02)*step(-.2,e.y)*step(wide,abs(e.x))*doodleInk(gill,t*.4,w));doodleBody=max(doodleSolid(cap,w),doodleSolid(stem,w)*.6);return v;
 }
 if(k==9){ // paisley
  vec2 e=spin(floor(h2*4.)*PI*.5+.3+.1*sin(turn))*q;e.x+=.42*smoothstep(-.1,1.,e.y)*smoothstep(-.1,1.,e.y)*1.3-.1;float d=length(e-vec2(0.,-.28))-.6,tail=abs(e.x)-.58*sqrt(clamp((.95-e.y)/1.15,0.,1.))*smoothstep(.98,.2,e.y);
  d=e.y>-.28?max(tail,e.y-.95)*.85:d;v=doodleInk(d,t,w);v=max(v,doodleInk(d+.17,t*.6,w));float s=(fract(atan(e.y+.28,e.x)/TAU*14.+flow)-.5)*TAU/14.*length(e+vec2(0.,.28));
  doodleAccent=max(e.y<.1?doodleSolid(length(vec2(length(e+vec2(0.,.28))-.52,s))-.045,w):0.,doodleSolid(length(e-vec2(0.,-.28))-.12,w));v=max(v,doodleInk(length(e+vec2(0.,.28))-.24,t*.6,w));doodleBody=doodleSolid(d,w);return v;
 }
 if(k==10){ // heart in a heart
  vec2 e=up*1.02;e.y+=.12;float beat=1.+.07*pow(.5+.5*sin(TAU*(flow+h2)),6.),d=doodleHeart(e*.68/beat+vec2(0.,.33))/.68;v=doodleInk(d,t,w);doodleBody=doodleSolid(d,w);
  v=max(v,step(d,-.04)*doodleInk((abs(fract(d*4.2)-.5))/4.2,t*.6,w));doodleAccent=doodleInk(d+.12,t*.55,w);return v;
 }
 if(k==11){ // star
  vec2 e=spin((h2-.5)*.8+.15*sin(turn))*q;float d=doodleStar(e/.98,5.,.42)*.98;v=max(doodleInk(d,t,w),doodleInk(d+.16,t*.6,w));doodleAccent=doodleSolid(doodleStar(e/.38,5.,.42)*.38,w);doodleBody=doodleSolid(d,w);return v;
 }
 if(k==12){ // moon and small stars
  float d=max(r-.86,.62-length(up-vec2(.36,.08)));v=doodleInk(d,t,w);v=max(v,step(d,0.)*doodleInk((abs(fract((length(up-vec2(.36,.08))-.62)*5.)-.5))/5.,t*.5,w));doodleBody=doodleSolid(d,w);
  vec2 e=up-vec2(.36,.12);doodleAccent=max(doodleSolid(doodleStar(spin(turn)*e/.3,5.,.45)*.3,w),max(doodleSolid(length(up-vec2(.62,.52))-.05,w),doodleSolid(length(up-vec2(.66,-.32))-.06,w)));return v;
 }
 if(k==13){ // shell
  vec2 e=spin(floor(h2*4.)*PI*.5)*q*1.42+vec2(0.,.78);float R=length(e),A=atan(e.x,e.y),fan=PI*.36,rib=A/fan*4.5,edge=R-1.5+.09*abs(sin(rib*PI)),d=max(edge,(abs(A)-fan)*R)*.7;
  v=doodleInk(d,t,w);v=max(v,step(d,0.)*doodleInk((fract(rib+.5)-.5)*fan/4.5*R,t*.5,w));float x=R*3.-flow;doodleAccent=step(d,-.03)*doodleInk((abs(fract(x)-.5))/3.,t*.5,w);doodleBody=doodleSolid(d,w);return v;
 }
 if(k==14){ // diamonds with saw teeth
  float d=abs(q.x)+abs(q.y),tooth=.5-abs(fract((abs(q.x)-abs(q.y))*4.)-.5);float x=(d+tooth*.16)*3.2-flow;v=doodleInk((abs(fract(x)-.5))/4.6,t*.8,w)*doodleSolid(d-1.02,w);v=max(v,doodleInk((d-1.02)*.707,t,w));doodleBody=doodleSolid(d-1.,w);doodleAccent=doodleSolid(d-.17,w);return v;
 }
 if(k==15){ // square spiral
  float m=max(abs(q.x),abs(q.y)),A=(abs(q.x)>abs(q.y)?(q.x>0.?q.y/m:4.-q.y/m):(q.y>0.?2.-q.x/m:6.+q.x/m))/8.;float x=m*4.-dir*A-flow*0.;v=doodleInk((abs(fract(x)-.5))/4.,t*.9,w)*step(m,.94)*smoothstep(.03,.12,m);v=max(v,doodleInk(m-.94,t,w));doodleBody=doodleSolid(m-.94,w);
  float run=smoothstep(.16,.0,abs(fract((x-fract(x))*.25+A*.5-flow*.25+.5)-.5));doodleAccent=v*run*0.;return v;
 }
 if(k==16){ // sugar skull
  vec2 e=vec2(abs(up.x),up.y);float head=length(e-vec2(0.,.2))-.68,jaw=max(abs(e.x)-.4,abs(e.y+.55)-.3)-.06;float d=min(head,jaw);v=doodleInk(d,t,w);doodleBody=doodleSolid(d,w);
  vec2 o=e-vec2(.29,.12);float ao=atan(o.y,o.x),eye=length(o)-.17-.035*cos(ao*8.+turn);v=max(v,doodleInk(eye,t*.6,w));doodleDot(o,.085,w);
  vec2 n=e-vec2(0.,-.2);float nose=max(n.x*.9+n.y*.45-.07,-n.y-.09);v=max(v,doodleSolid(nose,w));float teeth=(fract(up.x*7.)-.5)/7.;v=max(v,step(e.x,.36)*max(doodleInk(up.y+.52,t*.5,w),step(abs(up.y+.52),.13)*doodleInk(teeth,t*.45,w)));
  vec2 c=e-vec2(0.,.6);doodleAccent=max(doodleAccent,max(doodleSolid(doodleHeart(vec2(c.x,c.y)/.2*.7+vec2(0.,.45))*.2,w),doodleSolid(length(e-vec2(.27,.58))-.05,w)));doodleDot(e-vec2(.5,.36),.05,w);return v;
 }
 if(k==17){ // lips
  vec2 e=up;float x=abs(e.x),open=.1+.09*(.5+.5*sin(TAU*(flow+h2))),end=smoothstep(.92,.3,x);float top=e.y-(.02+.46*end-.13*exp(-x*x*40.)),low=-e.y-.02-.46*end;float d=max(max(top,low),x-.94)*.8;
  float gap=abs(e.y)-open*end;v=max(doodleInk(d,t,w),doodleInk(gap*.9,t*.8,w)*step(x,.86));doodleBody=doodleSolid(d,w)*(1.-doodleSolid(gap,w));doodleAccent=doodleSolid(gap+.03,w)*step(x,.62)*(1.-doodleInk((fract(e.x*6.)-.5)/6.,t*.3,w));
  float s=(fract(e.x*8.+.5)-.5)/8.;v=max(v,step(d,-.05)*step(.05,gap)*doodleInk(s,t*.3,w));return v;
 }
 if(k==18){ // planet with a ring
  vec2 e=spin(.45+(h2-.5)*.6)*q;float ball=r-.52,ring=length(vec2(e.x,e.y*3.3)),over=step(e.y,0.);v=doodleInk(ball,t,w)*(1.-over*step(abs(ring-.83),.16));
  v=max(v,max(doodleInk((ring-.95)*.45,t*.6,w),doodleInk((ring-.7)*.45,t*.6,w))*max(over,step(0.,ball)));doodleBody=doodleSolid(ball,w);
  float x=e.y*6.+.3*sin(e.x*5.+TAU*flow);v=max(v,step(ball,-.02)*(1.-over*step(abs(ring-.83),.16))*doodleInk((abs(fract(x)-.5))/6.5,t*.45,w));doodleAccent=max(doodleSolid(length(q-vec2(.68,.66))-.07,w),doodleSolid(length(q+vec2(.7,.6))-.05,w));return v;
 }
 if(k==19){ // cubes
  vec2 g=q*2.1;const vec2 S=vec2(1.7320508,1.);vec2 b=(fract(g/S+.5)-.5)*S,c=(fract(g/S)-.5)*S,d=dot(b,b)<dot(c,c)?b:c;d*=2.;
  float m=max(abs(d.y),dot(abs(d),vec2(.8660254,.5)))-1.,A=mod(atan(d.y,d.x)+PI/6.,TAU/3.)-TAU/6.,arm=abs(sin(atan(d.y,d.x)-PI*.5))*1.;
  float l1=abs(d.x)+step(0.,d.y)*9.,l2=abs(dot(d,vec2(-.5,.8660254)))+step(0.,-d.x*.8660254-d.y*.5+0.)*0.;
  float down=d.y<0.?abs(d.x):9.,left=(d.x<0.&&d.y>-abs(d.x))?abs(d.x*.5+d.y*.8660254-0.):9.,right=(d.x>0.&&d.y>-abs(d.x))?abs(-d.x*.5+d.y*.8660254):9.;
  v=max(doodleInk(m/4.2,t*.6,w),doodleInk(min(down,min(left,right))/4.2,t*.6,w));float face=d.y>abs(d.x)*.577?0.:d.x<0.?1.:2.;
  float hatch=face<.5?0.:face<1.5?doodleInk((fract(d.y*3.+d.x*1.73)-.5)/12.6,t*.35,w):0.;doodleAccent=face<.5?doodleSolid((length(vec2(d.x,(d.y-.55)*1.73))-.24)/4.2,w)*body:0.;v=max(v,hatch*step(m,-.05))*body;return max(v,doodleInk(r-.95,t,w));
 }
 if(k==20){ // lotus: rows of petals, each behind the next
  float best=0.,d=1.;for(int i=0;i<3;i++){float R=.95-.27*float(i),n=12.-2.*float(i),A=TAU/n,off=a+turn*(i==1?-1.:1.)+float(i)*A*.5,b=(mod(off,A)-A*.5)/A*2.;float rim=R*(1.-.3*b*b*b*b-.16*abs(b));float e=r-rim;
   if(e<0.||i==0){v*=1.-doodleSolid(e,w);v=max(v,doodleInk(e,t*.8,w));float seam=(1.-abs(b))*A*.5*r;v=max(v,step(e,0.)*step(R-.3,r)*doodleInk(seam,t*.55,w));doodleAccent*=step(0.,e);doodleAccent=max(doodleAccent,step(e,-.05)*step(R-.24,r)*doodleSolid(abs(b)*A*.5*r-.03*smoothstep(R-.24,R-.08,r),w));}
   if(i==0)doodleBody=doodleSolid(e,w);}
  v*=1.-doodleSolid(r-.2,w);v=max(v,doodleInk(r-.2,t*.8,w));doodleDot(q,.1,w);return v;
 }
 if(k==21){ // fish
  vec2 e=q;if(h3<.5)e.x=-e.x;e.y+=.06*sin(e.x*3.+TAU*flow);e.x+=.12;float d=length(vec2(e.x*.72,abs(e.y)+.32))-.76;vec2 f=e-vec2(.86,0.);float tail=max(abs(f.y)-.08-max(f.x+.1,0.)*1.5,max(f.x-.26,-f.x-.12));
  v=max(doodleInk(d,t,w),doodleInk(tail,t*.8,w)*step(0.,d));doodleBody=max(doodleSolid(d,w),doodleSolid(tail,w));vec2 g=vec2(e.x*5.,e.y*5.);float row=floor(g.x);g.y+=mod(row,2.)*.5;float c=length(vec2(fract(g.x),fract(g.y)-.5))-.55;
  v=max(v,step(d,-.03)*step(-.4,e.x)*doodleInk(c/5.,t*.45,w));doodleDot(e+vec2(.66,-.06),.075,w);v=max(v,step(d,0.)*doodleInk(length(e-vec2(-1.02,0.))-.6,t*.6,w));return v;
 }
 if(k==22){ // butterfly
  float flap=.8+.2*cos(TAU*(flow+h2));vec2 e=vec2(abs(up.x)/flap,up.y);vec2 a1=e-vec2(.5,.36),a2=e-vec2(.38,-.4);
  float hi=length(spin(.7)*a1*vec2(1.25,.92))-.46,lo=length(a2*vec2(.95,1.05))-.31,d=max(min(hi,lo)*.9,.06-e.x);v=doodleInk(d,t,w);doodleBody=doodleSolid(d,w);v=max(v,doodleInk(d+.15,t*.5,w)*step(.1,e.x));
  doodleAccent=max(doodleSolid(length(e-vec2(.48,.36))-.12,w),doodleSolid(length(e-vec2(.32,-.36))-.09,w));v=max(v,doodleInk(length(e-vec2(.48,.36))-.19,t*.5,w));
  v=max(v,doodleSolid(length(vec2(up.x,up.y*.22))-.055,w)*step(abs(up.y),.5));float feel=abs(up.x)-.3*pow(clamp((up.y-.4)/.5,0.,1.),2.)-.02;v=max(v,step(.4,up.y)*step(up.y,.88)*doodleInk(feel*.7,t*.4,w));return v;
 }
 if(k==23){ // peacock feather
  vec2 e=spin(h2*TAU+.15*sin(turn))*q;float d=length(vec2(e.x*1.25,(e.y-.12)*(e.y>.12?1.25:.95)))-.0;v=0.;float x=d*3.6-flow*0.;
  v=max(v,doodleInk(d-.88,t,w));v=max(v,doodleInk(d-.64,t*.7,w));doodleAccent=doodleInk(d-.44,.055,w);doodleDot(vec2(e.x*1.1,e.y-.08),.2,w);
  float s=(fract((atan(e.y-.12,e.x))/TAU*36.)-.5)*TAU/36.*d;v=max(v,step(.66,d)*step(d,.88)*doodleInk(s,t*.35,w));v=max(v,step(e.y,-.1)*step(.88,d)*step(r,.98)*doodleInk(e.x,t*.9,w));doodleBody=doodleSolid(d-.88,w);return v;
 }
 if(k==25){ // open hand with an eye in the palm
  vec2 e=vec2(abs(up.x),up.y);float d=length(vec2(e.x*.95,e.y+.28))-.5;
  for(int i=0;i<3;i++){float n=float(i),x=n*.235,top=n<.5?.78:n<1.5?.66:.3;vec2 o=n<1.5?e-vec2(x,clamp(e.y,-.2,top)):spin(-.65)*(e-vec2(.5,-.12));if(n>1.5)o.y-=clamp(o.y,-.2,.22);d=min(d,length(o)-(n>1.5?.12:.11));}
  v=doodleInk(d,t,w);doodleBody=doodleSolid(d,w);vec2 o=up+vec2(0.,.25);float lid=length(vec2(o.x*.75,abs(o.y)+.2))-.36;v=max(v,doodleInk(lid,t*.7,w));
  float look=length(o-vec2(.07*sin(turn),0.));v=max(v,step(lid,0.)*doodleInk(look-.11,t*.5,w));doodleAccent=doodleSolid(look-.06,w);
  for(int i=0;i<2;i++)doodleDot(e-vec2(float(i)*.235,.62-float(i)*.12),.045,w);v=max(v,step(d,-.05)*step(.1,e.y)*step(e.y,.5)*doodleInk((fract(e.y*7.)-.5)/7.,t*.35,w));return v;
 }
 if(k==26){ // owl
  vec2 e=vec2(abs(up.x),up.y);float d=length(vec2(e.x*1.1,e.y*.92+.06))-.78;d=min(d,max(e.y-.95+(.5-e.x)*.0,max(dot(e-vec2(.52,.9),vec2(.8,.6)),dot(e-vec2(.52,.9),vec2(-.75,.35)))));d=max(d,-e.y-.9);
  v=doodleInk(d,t,w);doodleBody=doodleSolid(d,w);vec2 o=e-vec2(.31,.3);float eye=length(o),blink=step(.06,abs(fract(flow*.25+h2)-.5));v=max(v,doodleInk(eye-.26,t*.8,w));v=max(v,step(eye,.24)*doodleInk((fract(atan(o.y,o.x)/TAU*14.)-.5)*TAU/14.*eye,t*.35,w)*step(.16,eye));
  doodleAccent=blink*doodleSolid(length(o-vec2(.03*sin(turn),0.))-.13,w);v=max(v,(1.-blink)*step(eye,.2)*doodleInk(o.y,t*.6,w));v=max(v,doodleSolid(max(e.x*1.6+up.y*-.6-.1,-(up.y-.02)-.1),w)*step(up.y,.16));
  vec2 g=vec2(up.x*3.6,(up.y+.2)*3.6);float row=floor(g.y);g.x+=mod(row,2.)*.5;float c=length(vec2(fract(g.x)-.5,fract(g.y)-1.))-.52;v=max(v,step(up.y,-.12)*step(d,-.03)*step(e.x,.5)*doodleInk(c/3.6,t*.45,w));
  float wing=length(vec2((e.x-.82)*1.5,e.y+.2))-.42;return max(v,step(d,0.)*doodleInk(wing*.8,t*.6,w));
 }
 if(k==27){ // cat
  vec2 e=vec2(abs(up.x),up.y+.12);float d=length(vec2(e.x*.92,e.y*1.12))-.68;d=min(d,max(max(dot(e-vec2(.56,.92),vec2(.93,.36)),dot(e-vec2(.56,.92),vec2(-.62,.78))),-e.y+.2));v=doodleInk(d,t,w);doodleBody=doodleSolid(d,w);
  vec2 o=spin(-.25)*(e-vec2(.3,.1));float lid=length(vec2(o.x*.7,abs(o.y)+.16))-.26;v=max(v,doodleInk(lid,t*.7,w));doodleAccent=step(lid,0.)*doodleSolid(length(vec2((o.x-.04*sin(turn))*2.2,o.y))-.11,w);
  doodleAccent=max(doodleAccent,doodleSolid(max(e.x+(.0-e.y)*.0-.075,abs(e.y+.17)-.045),w));float smile=length(e-vec2(.12,-.24))-.12;v=max(v,step(e.y,-.24)*doodleInk(smile,t*.6,w));
  float hair=min(abs(e.y+.16-(e.x-.3)*.12),abs(e.y+.27+(e.x-.3)*.12));v=max(v,step(.34,e.x)*step(e.x,.93)*doodleInk(hair,t*.4,w));float mark=(abs(fract(e.x*5.)-.5))/5.;return max(v,step(d,-.03)*step(.36,e.y)*step(e.x,.25)*doodleInk(mark,t*.5,w));
 }
 if(k==28){ // horseshoe, points up
  vec2 e=vec2(abs(up.x),up.y+.1);float ring=e.y<.05?length(e-vec2(0.,.05))-.58:abs(e.x-.58+.12*smoothstep(.05,.9,e.y))*1.-0.,d=(e.y<.05?abs(ring):ring)-.23;d=max(d,e.y-.82);v=doodleInk(d,t,w);doodleBody=doodleSolid(d,w);
  float s=e.y<.05?atan(e.x,.05-e.y)*.58:.91+(e.y-.05);float hole=(fract(s/.34+.5)-.5)*.34;doodleAccent=step(s,1.55)*doodleSolid(length(vec2(hole,d+.23))-.06,w);vec2 o=up-vec2(0.,.16);return max(v,doodleInk(doodleStar(o/.3,5.,.45)*.3,t*.6,w));
 }
 // Totem face
 vec2 e=vec2(abs(q.x),q.y);float m=max(e.x,abs(e.y))-.9;v=doodleInk(m,t,w);doodleBody=doodleSolid(m,w);vec2 o=e-vec2(.42,.3);float eye=max(abs(o.x),abs(o.y));v=max(v,max(doodleInk(eye-.3,t*.8,w),doodleInk(eye-.2,t*.5,w)));
 doodleAccent=doodleSolid(max(abs(o.x-.06*sin(turn)),abs(o.y))-.09,w);v=max(v,step(abs(e.y-.02),.34)*step(e.x,.12)*doodleInk(e.x-.09,t*.6,w));
 float jaw=max(e.x-.66,abs(e.y+.52)-.24);v=max(v,doodleInk(jaw,t*.8,w));float bite=e.y+.52-.13*(abs(fract(q.x*3.+.5)-.5)*4.-1.);v=max(v,step(jaw,0.)*doodleInk(bite*.6,t*.6,w));
 float brow=(abs(fract(q.x*4.)-.5)-.25)*.2+e.y-.76;v=max(v,step(e.x,.84)*doodleInk(brow*.75,t*.5,w));return v;
}
// The other layouts. f is the place in a patch, id its name, size its height, px a pixel; rope is the way to the nearest edge between rows.
void doodlePlace(int view,vec2 p,float px0,inout vec2 f,inout vec2 id,inout float size,inout float px,inout float rope,inout float along){
 float fly=uDoodleTravel*doodleTime;
 if(view>2){ // a tunnel, two of them, or a whirl: whole patches go round, and four rows pass for each Fly
  float N=max(4.,floor(uDoodleSize*3.+.5));vec3 m=tileMap(p,px0,N,view-2,2.);
  // The bend goes round a whole number of times, and never moves the lines between the rows.
  m.x+=uDoodleWobble*.22*sin(TAU*m.y*.5)*(view==5?0.:1.);vec2 g=m.xy+vec2(0.,4.*fly),turn=floor(tileTurn(N,view-2,2.)+.5);px=m.z*.75;id=floor(g);f=g-id;
  float y=g.y*.5;rope=(fract(y+.5)-.5)*2.;along=g.x*3.;
  id-=turn*floor(id.x/N);if(abs(uDoodleTravel)>.5)id.y=mod(id.y,4.*floor(abs(uDoodleTravel)+.5));id+=211.;size=1.;return;
 }
 p+=uDoodleWobble*.035*vec2(sin(p.y*7.+1.),sin(p.x*5.));px=px0*uDoodleSize*.75;float r=0.,at,tall=1.,row;
 if(view==1){ // friezes: rows of one height or another, each a chain of the same two drawings
  at=p.y*uDoodleSize+.5;
  float block=floor(at/3.),y=at-block*3.,mix_=hash21(vec2(block,4.));
  // Every three patches of height are cut in a tall row and three low ones, in one of three orders.
  float a=mix_<.34?1.4:.5,b=mix_<.34?.5:mix_<.67?1.4:.6,c=mix_<.34?.7:.6,d=3.-a-b-c;float s=0.;row=0.;tall=a;
  if(y>a){s=a;row=1.;tall=b;}if(y>a+b){s=a+b;row=2.;tall=c;}if(y>a+b+c){s=a+b+c;row=3.;tall=d;}
  f.y=(y-s)/tall;rope=min(y-s,s+tall-y);row+=block*4.;float way=mod(row,2.)<.5?1.:-1.,x=p.x*uDoodleSize/tall+(uDoodleMirror>.5?.5:0.)+2.*fly*way,i=floor(x);f.x=x-i;id=vec2(mod(i,2.)+301.,row+40.);along=floor(3./tall+.5)*x;size=tall;return;
 }
 // Mandala: rings of drawings round one in the middle.
 at=length(p)*uDoodleSize;float edge=.62,before=0.;row=0.;
 for(int i=0;i<16;i++){if(at<edge)break;before=edge;row=float(i)+1.;float h=hash21(vec2(row,9.));edge+=(h<.4?.38:h<.75?.62:.9)*(1.+.12*row);}
 if(row<.5){f=p*uDoodleSize/edge*.5+.5;id=vec2(7.);size=edge*2.;rope=edge-at;along=atan(p.y,p.x)/TAU*24.;return;}
 tall=edge-before;float mid=.5*(edge+before),n=max(4.,2.*floor(TAU*mid/tall*.5+.5)),a=atan(p.x,p.y)/TAU*n+.5+2.*fly*(mod(row,2.)<.5?1.:-1.),i=floor(a);
 // Drawings keep their shape: across is measured at this very distance from the middle.
 f=vec2(.5+(a-i-.5)*TAU/n*at/tall,(at-before)/tall);id=vec2(mod(i,2.)+401.,row+60.);size=tall;rope=min(at-before,edge-at);along=a*3.;
}
vec2 doodleBend(vec2 g){return vec2(sin(g.y*1.9+1.3*sin(g.x*1.1))+.4*sin(g.y*4.3+2.),sin(g.x*1.7+1.9*sin(g.y*.9)+2.)+.4*sin(g.x*3.9));}
void main(){
 vec2 p=domain();doodleTime=uMotion>0.?uPhase/TAU:0.;
 float px0=max(length(dFdx(p)),length(dFdy(p)));
 if(uDoodleMirror>.5)p.x=abs(p.x);if(uDoodleMirror>1.5)p.y=abs(p.y);
 int view=int(uDoodleView+.5);
 vec2 g=p*uDoodleSize+7.5;
 // Bends the hidden grid so that no row reads as a row. The middle stays put, so one whole motif sits where the mirrors meet.
 g+=uDoodleWobble*.34*(doodleBend(g)-doodleBend(vec2(7.5)))*smoothstep(.2,1.1,length(g-7.5));
 float px=max(length(dFdx(g)),length(dFdy(g)))*.75;doodleThick=.035+.075*uDoodleLine;
 // A vine: a long wandering tube of rungs or beads that runs in front of the patches.
 vec2 s=g*.55;float n=smoothNoise(s)+.35*smoothNoise(s*2.1+5.)-.67;vec2 e=vec2(.01,0.);
 vec2 grad=vec2(smoothNoise(s+e.xy)+.35*smoothNoise((s+e.xy)*2.1+5.)-.67-n,smoothNoise(s+e.yx)+.35*smoothNoise((s+e.yx)*2.1+5.)-.67-n)/.01*.55;
 float vd=view>0?9.:n/max(length(grad),.12),half_=.2*uDoodleVines*smoothstep(.75,1.15,length(g-7.5));vec2 id;float v,own=0.,shown=1.,echo=0.;doodleBody=0.;doodleAccent=0.;
 if(half_>.01&&abs(vd)<half_){
  float w=px/half_,x=vd/half_;v=doodleInk(abs(x)-.86,.1,w);
  // Twisted like rope; the twist follows the wall, so it never tears where the tube turns.
  float rope=(abs(fract((g.x+g.y)*2.6+x*.55-uDoodleFlow*doodleTime)-.5)-.25)/2.6;
  v=max(v,step(abs(x),.7)*doodleSolid(-rope,px));v=max(v,0.);id=vec2(91.);doodleBody=1.;own=hash21(id+61.);
 }else{
  // Patches: each square is one motif, or splits in four, and again.
  float size=1.;vec2 c=floor(g),f=fract(g);id=c;float rope=9.,along=0.;if(view>0)doodlePlace(view,p,px0,f,id,size,px,rope,along);
  for(int i=0;i<3;i++){if(id==vec2(7.)||hash21(id+float(i)*53.)>uDoodleDetail*(i==0?1.15:.75))break;f*=2.;vec2 sub=floor(f);f-=sub;size*=.5;id=id*2.+sub+101.;}
  // Shuffle reaches each patch at its own point of the turn, so they change one by one under the hand.
  // A patch is redrawn on its own beat: it shrinks to nothing, and something else springs up. Whole turns bring the first one back.
  float N=floor(uDoodleRedraws+.5),deal=floor(uDoodleDeal+hash21(id+77.)*.999)*7.,beat=N*doodleTime+hash21(id+31.),at=fract(beat),was=N>0.?mod(floor(beat),N):0.;
  if(N>0.)shown=smoothstep(0.,.035,at)*(1.+.16*sin(PI*smoothstep(.02,.09,at)))*smoothstep(1.,.975,at);
  vec2 q=(f*2.-1.)*1.03/max(shown,.02),kid=id+deal+was*17.;float w=px*2./size/max(shown,.02);int kind=doodlePick(hash21(kid+3.),id==vec2(7.));
  v=doodleMotif(q,kind,kid,w);own=hash21(id+61.);
  // Rings that echo out from the drawing, so the wall behind it is never bare.
  if(uDoodleEcho>0.){float far=length(f*2.-1.)*1.03,x=far*5.,line=doodleInk((abs(fract(x)-.5))/5.,doodleThick*.55,w)*smoothstep(.25,.6,far);line*=(1.-doodleBody)*(1.-v)*(1.-doodleAccent);echo=line*uDoodleEcho;}
  // Dots fill the corners between round motifs.
  vec2 k=1.-abs(f*2.-1.);doodleAccent=max(doodleAccent,doodleSolid(length(k-.15)-.085,px*2./size));
  // Motifs too small to read become an even glow.
  // A twisted cord runs between the rows.
  if(view>0&&uDoodleVines>0.){float half2=.13*uDoodleVines,w2=px;if(abs(rope)<half2+w2){float cut=doodleSolid(abs(rope)-half2,w2),x=rope/half2,twist=(abs(fract(along-uDoodleFlow*doodleTime+x*.35)-.5)-.25)*half2*2.;
   v=mix(v,max(doodleSolid(twist,w2),doodleInk(abs(rope)-half2,doodleThick*.35,w2)),cut);doodleAccent*=1.-cut;doodleBody=mix(doodleBody,1.,cut);echo*=1.-cut;}}
  float tiny=smoothstep(.12,.34,px*2./size);v=mix(v,.32,tiny);doodleAccent*=1.-tiny;doodleBody*=1.-tiny;echo*=1.-tiny;
 }
 float far=length(p);
 // Broad zones of colour drift through the drawing, and a patch lights when a wave reaches it.
 float zone=wrapNoise(p*mix(5.,1.2,uDoodleZone)+30.+vec2(uDoodleWaves*8.*doodleTime,0.),vec2(8.,256.));
 float wave=.5+.5*cos(TAU*(zone*1.6+far*.7-uDoodleWaves*doodleTime+own*.35));wave=mix(1.,.13+1.45*wave*wave*wave,uDoodleWave);
 vec3 tone=hue5(uDoodleHues*(zone*.45+own*.75)-uDoodleCycle*doodleTime);
 vec3 second=hue5(uDoodleHues*(zone*.45+own*.75)-uDoodleCycle*doodleTime+.36);
 vec3 l=(tone*v*2.6+second*doodleAccent*(1.-v)*2.4+hue5(uDoodleHues*(zone*.45+own*.75)-uDoodleCycle*doodleTime+.62)*echo*.9+tone*doodleBody*(1.-max(v,doodleAccent))*uDoodleFill*.55)*wave+hue5(uDoodleHues*zone*.9-uDoodleCycle*doodleTime)*wave*wave*.03*uDoodleGlow+vec3(1.)*max(v,doodleAccent)*max(wave-.9,0.)*.5*uDoodleGlow;
 outputLight(l*uDoodleLight);
}`;
