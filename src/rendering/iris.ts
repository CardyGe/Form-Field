import { lightOutGLSL } from './light-out';

/** Iris: an eyeball with a carved iris, drawn in the eye's own polar coordinates. */
export const irisGLSL = lightOutGLSL + /* glsl */`
float eyeTime;
float eyeRidge(float n){n=1.-abs(2.*n-1.);return n*n;}
// The edge of the pupil in direction a, as a share of the iris.
float eyeEdge(float a,float open){
 vec2 s=vec2(mix(open,open*.13,uEyeSlit),mix(open,min(.9,open*2.3),uEyeSlit)),d=vec2(cos(a),sin(a))/s;return 1./length(d);
}
// u runs 0 at the pupil to 1 at the rim, a is the angle in turns.
vec3 eyeIris(float u,float a,float level,out float high){
 float n=floor(uEyeFibres+.5),flow=uEyeStream*uMotion*eyeTime*8.,x=(a+uEyeCurl*.16*u*u)*n;vec2 own=vec2(0.,level*13.);
 float slow=wrapNoise(vec2(x*.25,u*2.6)+own,vec2(floor(n*.25),4096.)),broad=wrapNoise(vec2(a*7.+.5,u*1.3+level*3.),vec2(7.,4096.));
 x=floor(n*.25)*4.*(x/n)+(slow-.5)*2.6;float m=floor(n*.25)*4.;
 float f1=eyeRidge(wrapNoise(vec2(x,u*2.2-flow*.25)+own.yx*0.,vec2(m,2.))),f2=eyeRidge(wrapNoise(vec2(x*2.+3.,u*3.5+slow*2.+own.y),vec2(m*2.,4096.))),f3=eyeRidge(wrapNoise(vec2(x*.5+1.,u*1.7+own.y+4.),vec2(m*.5,4096.)));
 float ring=.27+.13*(wrapNoise(vec2(a*floor(n*.4),level*5.),vec2(floor(n*.4),4096.))-.5)+.05*(broad-.5);
 float crown=exp(-pow((u-ring)/.045,2.))*uEyeCrown,inner=1.-smoothstep(ring-.03,ring+.03,u);
 // Hollows open between the strands, mostly outside the crown.
 float hollow=smoothstep(.62,.8,wrapNoise(vec2(x*.25+7.,u*3.4+own.y),vec2(m*.25,4096.)))*smoothstep(ring,ring+.12,u)*smoothstep(.95,.7,u);
 high=.42*f1+.33*f2+.25*f3;high=mix(high,high*.55+.35*f2,inner*uEyeCrown)+crown*.55-hollow*.42;
 float warm=uEyeHues*(broad-.5)*.9+level*.2*step(.01,uEyeHues)-uEyeCycle*eyeTime;
 float t=(u*.72+(slow-.5)*.12)*.62+warm*.4;
 vec3 c=hue5(t);c=mix(c,hue5(t-.17),inner*.6*uEyeCrown);
 float light=.10+1.5*pow(max(high,0.),1.5);
 // Brightness that runs along the strands.
 float pour=eyeRidge(wrapNoise(vec2(x*.5,u*3.-flow)+own.yx*0.,vec2(m*.5,8.)));
 light+=uEyeGlow*(.55*exp(-u*2.6)+1.3*pour*pour*f1);
 light*=smoothstep(1.02,.8,u)*smoothstep(-.02,.1,u);
 return c*light;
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
  float level=floor(deep),r=pow(edge,deep-level),u=(r-edge)/(1.-edge),high,w=fwidth(length(q))/max(length(q),1e-4);
  light=eyeIris(u,a/TAU+.5+.137*mod(level,abs(uEyeDive)),mod(level,abs(uEyeDive)),high);
  vec2 slope=vec2(dFdx(high),dFdy(high))/max(length(fwidth(q))*.7,1e-5);
  light*=clamp(1.+uEyeRelief*.06*dot(slope,vec2(-.6,.8))*length(q),.1,2.6);
  light*=mix(1.,.5,smoothstep(.25,.9,w*40.));
 }else if(r2<1.||lids){
  float z=sqrt(max(1.-r2,0.)),ball=smoothstep(1.,1.-2.*px,sqrt(r2));
  vec2 g=eyeGaze(id)*uEyeLook*uMotion*.5;vec3 G=normalize(vec3(g,sqrt(max(1.-dot(g,g),.05)))),R=normalize(cross(vec3(0.,1.,0.),G)),U=cross(G,R),N=vec3(e,z);
  // The iris sits a little behind the clear front of the eye, so it slides as the eye turns.
  vec2 q=vec2(dot(N,R),dot(N,U));float front=dot(N,G);q+=(q*.12-g*.08)*(1.-smoothstep(.3,.7,length(q)));
  float r=length(q)/.62,a=atan(q.y,q.x+(q.x==0.&&q.y==0.?1e-6:0.)),edge=eyeEdge(a,open),high=0.,u=(r-edge)/(1.-edge);
  vec3 iris=eyeIris(clamp(u,-.05,1.05),a/TAU+.5+hash21(id+2.)*step(1.5,rows),id==vec2(0.)?0.:floor(hash21(id+13.)*8.),high);
  vec2 slope=vec2(dFdx(high),dFdy(high))/max(px,1e-5);
  iris*=clamp(1.+uEyeRelief*.075*dot(slope,vec2(-.6,.8)),.1,2.8);
  float soft=px/.62*1.5,within=smoothstep(1.+soft,1.-soft-.02,r)*step(0.,front),hole=smoothstep(edge-soft-.015,edge+soft,r);
  iris*=hole;
  // The eyeball: dim, rounded, with veins that thin out towards the iris.
  float vein=0.;if(uEyeVeins>0.&&uEyeWhite>0.){float w=wrapNoise(vec2(a/TAU*9.+9.,r*3.),vec2(9.,4096.));
   vein=pow(eyeRidge(wrapNoise(vec2(a/TAU*22.+22.+(w-.5)*3.,r*2.2),vec2(22.,4096.))),9.)+.6*pow(eyeRidge(wrapNoise(vec2(a/TAU*48.+48.+(w-.5)*7.,r*5.),vec2(48.,4096.))),10.);vein*=smoothstep(1.,1.7,r)*uEyeVeins;}
  vec3 white=mix(vec3(1.),hue5(.05-uEyeCycle*eyeTime+hash21(id+13.)*uEyeHues*.4),.35)*(.05+.95*pow(z,1.3))*(.55+.45*dot(N,normalize(vec3(-.4,.6,.7))))*smoothstep(.95,1.35,r);
  white=mix(white,hue5(.22-uEyeCycle*eyeTime)*(.3+.7*z),clamp(vein,0.,1.))*uEyeWhite;
  white+=hue5(.5-uEyeCycle*eyeTime)*pow(1.-z,3.)*.25*uEyeWhite;
  light=mix(white,iris,within)*ball;
  // The wet front mirrors a tall window and its glow, almost still while the eye moves under it.
  if(uEyeShine>0.){vec2 h=e-g*.55;vec2 b=h-vec2(-.2,.24);b.x+=b.y*b.y*.5;vec2 k=abs(b)-vec2(.055,.1);float pane=length(max(k,0.))+min(max(k.x,k.y),0.);
   float glint=smoothstep(.03+px,-.005,pane)*(.55+.45*smoothstep(-.12,.12,b.y));vec2 d=h-vec2(.23,-.27);glint+=.22*exp(-dot(d,d)*260.);
   float bow=length(h)/.62;glint+=.10*smoothstep(.55,.95,bow)*smoothstep(1.05,.93,bow)*smoothstep(.1,.9,dot(normalize(h+1e-5),normalize(vec2(.5,-.85))));
   light+=mix(vec3(1.),hue5(.5),.15)*glint*uEyeShine*3.*ball;}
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
