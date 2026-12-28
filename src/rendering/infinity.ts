import { INFINITY_AXES } from '../core/infinity';
import { lightOutGLSL } from './light-out';

/** Infinity: neon along the edges of a mirrored solid, followed from mirror to mirror exactly, so there is no marching and no noise. */
export const infinityGLSL = lightOutGLSL + /* glsl */`
const int INF_BOUNCES=16;const float INF_FLOOR=-1.22;
// The solid is what lies between pairs of facing mirrors: which way each pair faces, and how far out both stand.
uniform vec4 uInfPlanes[${INFINITY_AXES}];uniform int uInfAxes;float infTime,infPx;
mat3 infSpin(){
 float a=TAU*uInfTurn*infTime,t=uInfTip*PI*.5,ca=cos(a),sa=sin(a),ct=cos(t),st=sin(t);
 return mat3(1.,0.,0.,0.,ct,st,0.,-st,ct)*mat3(ca,0.,sa,0.,1.,0.,-sa,0.,ca);
}
// Light on a face: the tubes along its edges and the glow they leave on the glass. far is how many mirrors deep this is, px a pixel's width there.
vec3 infEdge(vec3 h,int face,float side,float far,float px){
 float best=1e3,haze=0.;int other=0;vec3 n=uInfPlanes[face].xyz*side;
 for(int j=0;j<uInfAxes;j++){
  if(j==face)continue;
  float v=dot(uInfPlanes[j].xyz,h),s=v<0.?-1.:1.,c=dot(uInfPlanes[j].xyz,n);if(1.-c*c<1e-4)continue;
  float e=(uInfPlanes[j].w-abs(v))/sqrt(1.-c*c);float g=max(1.-max(e,0.)*2.6,0.);g*=g;haze+=g*g;
  if(e<best){best=e;other=j;}
 }
 float wide=.002+.026*uInfTube*uInfTube,w=max(wide,px*.8);
 // The middle of a face, where neither a tube nor its glow reaches, is most of the picture.
 if(best>w*3.&&haze*uInfHaze*uInfHaze<.004)return vec3(0.);
 float s2=dot(uInfPlanes[other].xyz,h)<0.?-1.:1.;bool first=face<other;
 // Both faces that share an edge must name it alike.
 vec3 along=normalize(first?cross(n,uInfPlanes[other].xyz*s2):cross(uInfPlanes[other].xyz*s2,n));
 float id=float(min(face,other))*7.+float(max(face,other))*31.+((first?side:s2)>0.?3.:0.)+((first?s2:side)>0.?11.:0.);
 float own=fract(sin(id*12.9898)*43758.5453),lit=1.;
 if(uInfDash>=.5){
  float x=dot(h,along)*uInfDash*.8-uInfRun*infTime+own,w=.5+.5*cos(TAU*x),fine=clamp(px*uInfDash*1.2,0.,1.);
  lit=mix(.03+2.6*w*w*w,.84,fine);
 }
 if(uInfPulse>0.){float w=.5+.5*cos(TAU*(far*.17-uInfPulses*infTime));lit*=mix(1.,.1+2.6*w*w*w*w,uInfPulse);}
 float core=exp(-best*best/(w*w))*wide/w;
 vec3 tone=hue5(far*.085*uInfHues+own*.35*uInfHues-uInfCycle*infTime);
 return tone*lit*(core*5.+min(haze,2.)*.42*uInfHaze*uInfHaze)+vec3(1.)*core*core*lit*1.1;
}
vec3 infLamp(float i){
 float a=TAU*(i/max(uInfLamps,1.)+infTime*uInfOrbit),r=uInfLamps<1.5?0.:.4;
 return vec3(cos(a)*r,.24*sin(a*2.+i*2.1)*step(1.5,uInfLamps),sin(a)*r)*(uInfForm>1.5?.6:1.);
}
// near is how closely a missed ray passes the solid, so its outer tubes stay round.
vec3 infSee(vec3 o,vec3 d,out float hit,out float near){
 float tIn=-1e9,tOut=1e9,aIn=1.,aOut=1.;int face=0,back=0;
 for(int i=0;i<uInfAxes;i++){
  float v=dot(uInfPlanes[i].xyz,d),p=dot(uInfPlanes[i].xyz,o),s=v<0.?-1.:1.,a=max(abs(v),1e-6),t0=(-uInfPlanes[i].w-s*p)/a,t1=(uInfPlanes[i].w-s*p)/a;
  if(t0>tIn){tIn=t0;face=i;aIn=a;}if(t1<tOut){tOut=t1;back=i;aOut=a;}
 }
 // Where the two planes that shut the ray out are equally far off; their edge lies that far away, made longer by a sharp corner.
 float turn=abs(dot(uInfPlanes[face].xyz,uInfPlanes[back].xyz));near=(tIn-tOut)*aIn*aOut/(aIn+aOut)/sqrt(max((1.-turn)*.5,.08));hit=0.;vec3 light=vec3(0.);
 if(tIn>tOut){vec3 at=o+d*(tIn+tOut)*.5;for(int i=0;i<uInfAxes;i++)near=max(near,abs(dot(uInfPlanes[i].xyz,at))-uInfPlanes[i].w);}
 if(tOut<0.||tIn>tOut)return light;
 hit=1.;float gone=0.,through=1.;vec3 p=o;
 if(tIn>0.){
  p=o+d*tIn;gone=tIn;float v=dot(uInfPlanes[face].xyz,d),side=v<0.?1.:-1.,facing=abs(v);
  light+=infEdge(p,face,side,0.,infPx*tIn/max(facing,.25));
  // The outside of the glass catches a little of the room.
  light+=hue5(.3-uInfCycle*infTime)*pow(1.-facing,4.)*.05;
 }
 float keep=mix(.35,.93,uInfDepth);
 for(int k=0;k<INF_BOUNCES;k++){
  float t=1e9;int f=0;
  for(int i=0;i<uInfAxes;i++){float v=dot(uInfPlanes[i].xyz,d),s=v<0.?-1.:1.,t1=(uInfPlanes[i].w-s*dot(uInfPlanes[i].xyz,p))/max(abs(v),1e-6);if(t1<t){t=t1;f=i;}}
  t=max(t,0.);
  for(int l=0;l<6;l++){
   if(float(l)>=uInfLamps-.01)break;
   vec3 c=infLamp(float(l))-p;float b=dot(c,d),q=dot(c,c)-b*b,r=.03+.17*uInfLamp;if(b<0.||b>t+r||q>(r+.45)*(r+.45))continue;
   float px=infPx*(gone+b)*1.2,m=sqrt(max(q,0.)),cover=smoothstep(r+px,r-px,m);vec3 tone=hue5(float(l)*.2*max(uInfHues,.25)+float(k)*.05*uInfHues-uInfCycle*infTime);
   light+=through*tone*(cover*(.5+1.9*sqrt(max(1.-q/(r*r),0.)))+(1.-cover)*.5*uInfHaze*r*exp(-max(m-r,0.)*9.));through*=1.-cover;
  }
  if(through<.03)break;
  p+=d*t;gone+=t;float side=dot(uInfPlanes[f].xyz,d)<0.?-1.:1.,facing=abs(dot(uInfPlanes[f].xyz,d));
  light+=through*infEdge(p,f,side,float(k)+1.,infPx*gone/max(facing,.25));
  through*=keep;d=reflect(d,uInfPlanes[f].xyz);p-=uInfPlanes[f].xyz*side*1e-4;
 }
 return light;
}
void main(){
 vec2 p=domain();infTime=uMotion>0.?uPhase/TAU:0.;mat3 spin=infSpin();
 float far=mix(uInfNear,.02,uInfDive*uMotion*(.5-.5*cos(TAU*infTime))),up=uInfTilt*1.3;
 vec3 eye=far*vec3(0.,sin(up),-cos(up)),f=vec3(0.,-sin(up),cos(up)),v=vec3(0.,cos(up),sin(up));
 // Inside, the lens opens wide.
 float lens=mix(.95,1.9,smoothstep(1.2,3.2,far));vec3 d=normalize(f*lens+vec3(1.,0.,0.)*p.x+v*p.y);
 infPx=length(fwidth(p))*.72/lens;
 float hit,near;vec3 light=infSee(spin*eye,spin*d,hit,near);
 if(hit<.5){
  // The outer half of the tubes that stand against the dark.
  float wide=.002+.026*uInfTube*uInfTube,w=max(wide,infPx*far*.8);if(far>1.)light+=hue5(.17*uInfHues-uInfCycle*infTime)*(exp(-near*near/(w*w))*wide/w*5.+exp(-near*42.)*.5*uInfHaze*uInfHaze);
  if(uInfFloor>0.&&d.y<-1e-3&&eye.y>INF_FLOOR){
   float t=(INF_FLOOR-eye.y)/d.y;vec3 at=eye+d*t;float r=length(at.xz);
   // Black polished stone: a clear mirror close by, thinner as you look down into it.
   float shine=mix(.18,.9,pow(1.-abs(d.y),2.));vec3 back=vec3(d.x,-d.y,d.z);
   back.xz+=(vec2(wrapNoise(at.xz*7.+40.,vec2(4096.)),wrapNoise(at.xz*7.+90.,vec2(4096.)))-.5)*.035;
   float h2,n2;vec3 seen=infSee(spin*at,spin*normalize(back),h2,n2);
   light+=uInfFloor*(seen*shine*exp(-r*.25)+hue5(.2*uInfHues-uInfCycle*infTime)*.16*uInfHaze/(1.+r*r*2.2));
  }
 }
 outputLight(light*uInfLight);
}`;
