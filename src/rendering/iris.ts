import { lightOutGLSL } from './light-out';

/** Iris: an eyeball with a carved iris, drawn in the eye's own polar coordinates. */
export const irisGLSL = lightOutGLSL + /* glsl */`
float eyeTime;
float eyeRidge(float n){n=1.-abs(2.*n-1.);return n*n;}
// The edge of the pupil in direction a, as a share of the iris.
float eyeEdge(float a,float open){
 vec2 s=vec2(mix(open,open*.13,uEyeSlit),mix(open,min(.9,open*2.3),uEyeSlit)),d=vec2(cos(a),sin(a))/s;return 1./length(d);
}
// The strands' height. u runs 0 at the pupil to 1 at the rim, a is the angle in turns, fine is a pixel's width across the strands.
vec4 eyeStrands(float u,float a,float level,float fine,out float ring){
 float m=4.*floor(uEyeFibres*.25+.5),flow=uEyeStream*uMotion*eyeTime*8.,q=m*.25;vec2 own=vec2(0.,level*13.);
 float slow=wrapNoise(vec2((a+uEyeCurl*.16*u*u)*q,u*2.6)+own,vec2(q,4096.)),broad=wrapNoise(vec2(a*7.+.5,u*1.3+level*3.),vec2(7.,4096.)),x=(a+uEyeCurl*.16*u*u)*m+(slow-.5)*mix(2.6,1.1,u);
 // Strands too thin for the picture melt together before they can shimmer.
 float w1=smoothstep(.55,.2,fine*m),w2=smoothstep(.55,.2,fine*m*2.);
 float f1=mix(.33,eyeRidge(wrapNoise(vec2(x,u*2.2-flow*.25),vec2(m,2.))),w1),f2=mix(.33,eyeRidge(wrapNoise(vec2(x*2.+3.,u*3.5+slow*2.+own.y),vec2(m*2.,4096.))),w2),f3=eyeRidge(wrapNoise(vec2(x*.5+1.,u*1.7+own.y+4.),vec2(m*.5,4096.)));
 float rag=floor(m*.4);ring=.27+.13*(wrapNoise(vec2(a*rag,level*5.),vec2(rag,4096.))-.5)+.05*(broad-.5);
 float crown=exp(-pow((u-ring)/.045,2.))*uEyeCrown,inner=1.-smoothstep(ring-.03,ring+.03,u);
 // Hollows open between the strands, mostly outside the crown.
 float hollow=smoothstep(.62,.8,wrapNoise(vec2(x*.25+7.,u*3.4+own.y),vec2(q,4096.)))*smoothstep(ring,ring+.12,u)*smoothstep(.95,.7,u);
 float high=.36*f1+.42*f2+.22*f3;high=mix(high,high*.55+.35*f2,inner*uEyeCrown)+crown*.55-hollow*.42;
 return vec4(high,slow,broad,x);
}
// p is a place on the eye in iris radii, off turns the strands so no two eyes match.
vec3 eyeIris(vec2 p,float open,float off,float level,float px){
 float r=max(length(p),1e-4),a=atan(p.y,p.x),edge=eyeEdge(a,open),u=clamp((r-edge)/(1.-edge),-.05,1.05),fine=px/(TAU*r),ring,other;
 vec4 s=eyeStrands(u,a/TAU+.5+off,level,fine,ring);float inner=1.-smoothstep(ring-.03,ring+.03,u);
 // The light comes from the upper left: compare the height with a place a little nearer to it.
 float reach=max(px,.005);vec2 to=p+vec2(-.6,.8)*reach;float b=atan(to.y,to.x),e2=eyeEdge(b,open);
 float rise=(eyeStrands(clamp((length(to)-e2)/(1.-e2),-.05,1.05),b/TAU+.5+off,level,fine,other).x-s.x)/reach;
 float warm=uEyeHues*(s.z-.5)*.9+level*.2*step(.01,uEyeHues),t=(u*.72+(s.y-.5)*.12)*.62+warm*.4;
 // The crown leans back towards the first colour, and turns round there rather than wrap to the last.
 vec3 c=hue5(abs(t-.14*inner*uEyeCrown)-uEyeCycle*eyeTime);
 float light=.08+1.5*pow(max(s.x,0.),1.5),pour=eyeRidge(wrapNoise(vec2(s.w*.5,u*3.-uEyeStream*uMotion*eyeTime*8.),vec2(2.*floor(uEyeFibres*.25+.5),8.)));
 light+=uEyeGlow*(.55*exp(-u*2.6)+1.3*pour*pour*s.x);
 return c*light*smoothstep(1.02,.8,u)*mix(1.,.35,smoothstep(.72,.98,u))*smoothstep(-.02,.1,u)*clamp(1.-uEyeRelief*.12*rise,.08,2.8);
}
// A small galaxy in the dark of the pupil. p is a place in pupil widths, so it widens with the pupil.
vec3 eyeGalaxy(vec2 p,float own,float px){
 float r=length(p)+1e-4,a=atan(p.y,p.x),wind=a+log(r+.12)*2.6-TAU*eyeTime*uMotion,arm=.5+.5*cos(2.*wind);
 float cloud=wrapNoise(vec2(wind/TAU*10.+10.,r*5.+own*9.),vec2(10.,4096.))*.6+wrapNoise(vec2(wind/TAU*26.+26.,r*13.+own*5.),vec2(26.,4096.))*.4;
 float lit=(.12+1.5*arm*arm*arm)*(.15+1.9*cloud*cloud)*exp(-r*2.4);vec3 c=hue5(.05+r*.75+own*.21-uEyeCycle*eyeTime)*lit*2.2+mix(hue5(own*.2-uEyeCycle*eyeTime),vec3(1.),.6)*(1.6*exp(-r*r*70.)+.35*exp(-r*7.));
 for(int i=0;i<2;i++){
  // Stars turn with the arms.
  float k=i==0?7.:13.,t=TAU*eyeTime*uMotion;vec2 g=mat2(cos(t),-sin(t),sin(t),cos(t))*p*k+40.,cell=floor(g),o=g-cell-.2-.6*hash22(cell+own*7.);float h=hash21(cell+own*3.+float(i)*31.),w=max(px*k,.05);
  c+=mix(vec3(1.),hue5(h*3.),.4)*step(.55,h)*exp(-dot(o,o)/(w*w))*min(1.,.0055/(w*w))*(.5+.5*sin(TAU*(eyeTime*uMotion*floor(2.+3.*h)+h*9.)))*2.;
 }
 return c*smoothstep(1.,.55,r);
}
vec2 eyeGaze(vec2 id){
 if(uEyeGlances<.5)return vec2(sin(TAU*eyeTime+TAU*hash21(id+5.)*(1.-uEyeTogether)),.6*sin(2.*TAU*eyeTime+1.+TAU*hash21(id+9.)*(1.-uEyeTogether)));
 float when=eyeTime*uEyeGlances+hash21(id+3.)*(1.-uEyeTogether)*.9,k=floor(when),f=smoothstep(.0,.16,fract(when));
 vec2 from=vec2(mod(k-1.,uEyeGlances),17.),to=vec2(mod(k,uEyeGlances),17.);
 vec2 all=mix(hash22(from),hash22(to),f)*2.-1.,lone=mix(hash22(from+id*3.1+40.),hash22(to+id*3.1+40.),f)*2.-1.;
 return mix(lone,all,uEyeTogether)*vec2(1.,.62);
}
void main(){
 vec2 p=domain();eyeTime=uMotion>0.?uPhase/TAU:0.;float px=length(fwidth(p))*.7;
 float rows=floor(uEyeRows+.5);vec2 id=vec2(0.),e=p;float size=uEyeSize*.5;
 if(rows>1.5){
  // Packed like honeycomb: every other row sits half a step along.
  vec2 cell=vec2(1.,.866)/rows,g=p/cell;float row=floor(g.y+mod(rows,2.)*.5),shift=.5*mod(row,2.);
  id=vec2(floor(g.x+shift+.5),row);e=p-vec2(id.x-shift,row+.5-mod(rows,2.)*.5)*cell;size=min(uEyeSize,1.6)*.31/rows*1.5;
  size=min(size,.497/rows);
 }
 e/=size;px/=size;float r2=dot(e,e);
 float pulse=uEyePulse*uMotion*(.5+.5*cos(TAU*(uEyePulses*eyeTime)-1.5*hash21(id+21.)*(1.-uEyeTogether))),open=clamp(uEyePupil*(1.+.7*(pulse-.5*uEyePulse)),.05,.92);
 vec3 light=vec3(0.);
 float shut=0.;if(uEyeBlinks>.5&&uMotion>0.){float b=fract(eyeTime*uEyeBlinks+.5+hash21(id+31.)*(1.-uEyeTogether));shut=smoothstep(0.,.05,b)*smoothstep(.16,.07,b)*uMotion;}
 bool lids=uEyeLid>0.||shut>0.;float wide=(1.-uEyeLid)*1.25*(1.-shut);
 if(uEyeDive!=0.&&rows<1.5){
  // Every pupil holds the next eye, for ever, in both directions. The view sways so the fall never looks like a zoom.
  vec2 q=e/.62;q+=uEyeLook*.25*uMotion*vec2(sin(TAU*eyeTime),cos(TAU*eyeTime))*exp(-dot(q,q)*.25);
  float a=atan(q.y,q.x+(q.x==0.&&q.y==0.?1e-6:0.)),edge=eyeEdge(a,open),deep=log(max(length(q),1e-5))/log(edge)+uEyeDive*uMotion*eyeTime+64.;
  float level=floor(deep),r=pow(edge,deep-level),far=max(length(q),1e-4),own=mod(level,abs(uEyeDive));
  light=eyeIris(q/far*r,open,.137*own,own,px/.62*r/far);
 }else if(r2<1.||lids){
  float z=sqrt(max(1.-r2,0.)),ball=smoothstep(1.,1.-2.*px,sqrt(r2));
  vec2 g=eyeGaze(id)*uEyeLook*uMotion*.5;vec3 G=normalize(vec3(g,sqrt(max(1.-dot(g,g),.05)))),R=normalize(cross(vec3(0.,1.,0.),G)),U=cross(G,R),N=vec3(e,z);
  // The iris sits a little behind the clear front of the eye, so it slides as the eye turns.
  vec2 q=vec2(dot(N,R),dot(N,U));float front=dot(N,G);q+=(q*.12-g*.08)*(1.-smoothstep(.3,.7,length(q)));
  float r=length(q)/.62,a=atan(q.y,q.x+(q.x==0.&&q.y==0.?1e-6:0.)),edge=eyeEdge(a,open);
  vec3 iris=eyeIris(q/.62,open,hash21(id+2.)*step(1.5,rows),id==vec2(0.)?0.:floor(hash21(id+13.)*8.),px/.62);
  float soft=px/.62*1.5,within=smoothstep(1.+soft,1.-soft-.02,r)*step(0.,front),hole=smoothstep(edge-soft-.015,edge+soft,r);
  iris*=hole;
  // It hangs deep behind the front of the eye, so it slides the other way as the eye turns.
  if(uEyeInside>0.&&hole<1.)iris+=eyeGalaxy((q/.62+g*.16)/mix(open,open*.8,uEyeSlit),mod(id.x*3.+id.y*7.,5.),px/.62/open)*uEyeInside*(1.-hole);
  // The eyeball: dim, rounded, with veins that thin out towards the iris.
  float vein=0.;if(uEyeVeins>0.&&uEyeWhite>0.){float w=wrapNoise(vec2(a/TAU*9.+9.,r*3.),vec2(9.,4096.));
   vein=pow(eyeRidge(wrapNoise(vec2(a/TAU*22.+22.+(w-.5)*3.,r*2.2),vec2(22.,4096.))),9.)+.6*pow(eyeRidge(wrapNoise(vec2(a/TAU*48.+48.+(w-.5)*7.,r*5.),vec2(48.,4096.))),10.);vein*=smoothstep(1.,1.7,r)*uEyeVeins;}
  vec3 white=mix(vec3(.8),hue5(.62-uEyeCycle*eyeTime+hash21(id+13.)*uEyeHues*.4),.8)*(.02+.98*pow(z,1.8))*(.55+.45*dot(N,normalize(vec3(-.4,.6,.7))))*smoothstep(.95,1.35,r);
  white=mix(white,hue5(.22-uEyeCycle*eyeTime)*(.3+.7*z),clamp(vein,0.,1.))*uEyeWhite;
  white+=hue5(.5-uEyeCycle*eyeTime)*pow(1.-z,3.)*.25*uEyeWhite;
  light=mix(white,iris,within)*ball;
  // The wet front mirrors a tall window and its glow, almost still while the eye moves under it.
  if(uEyeShine>0.){vec2 h=e-g*.55;vec2 b=h-vec2(-.25,.27);b=mat2(.866,.5,-.5,.866)*b;b.y+=b.x*b.x*1.1;vec2 k=abs(b)-vec2(.105,.012);float pane=length(max(k,0.))+min(max(k.x,k.y),0.)-.03;
   // Four bright panes with dark bars between them.
   float bars=smoothstep(.0035,.0035+px+.003,min(abs(b.x),abs(b.y-.004)));
   float glint=smoothstep(.004+px,-.004,pane)*bars*(.18+.82*smoothstep(-.12,.13,b.x+b.y*2.));vec2 d=h-vec2(.23,-.27);glint+=.22*exp(-dot(d,d)*260.);
   float bow=length(h)/.62;glint+=.07*smoothstep(.5,.9,bow)*smoothstep(1.,.88,bow)*smoothstep(.1,.9,dot(normalize(h+1e-5),normalize(vec2(.5,-.85))))*within;
   light+=mix(vec3(1.),hue5(.5),.15)*glint*uEyeShine*1.7*ball;}
  if(lids){
   float across=clamp(1.-e.x*e.x,0.,1.),upper=across*(.95-.15*e.x)*wide-.12*(1.-wide)*across,lower=-across*.72*wide-.12*(1.-wide)*across;
   float inside=min(upper-e.y,e.y-lower),in_=smoothstep(-px,px,inside)*step(0.,.9999-abs(e.x));
   light*=in_*(.25+.75*smoothstep(0.,.22,upper-e.y));
   float line=exp(-pow(max(abs(inside)-px*.5,0.)/(.012+px*.5),2.))*smoothstep(1.04,.92,abs(e.x));
   light+=hue5(.08-uEyeCycle*eyeTime+hash21(id+13.)*uEyeHues*.4)*(line*1.4+.18*exp(-max(-inside,0.)*9.)*(1.-in_)*step(abs(e.x),1.)*across);
  }
 }
 outputLight(light*1.5);
}`;
