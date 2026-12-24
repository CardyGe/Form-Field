import { lightOutGLSL } from './light-out';

/** Event Horizon: light bent round a black hole (radius 1) and the disc of fire that circles it. */
export const eventHorizonGLSL = lightOutGLSL + /* glsl */`
const int HOLE_STEPS=96;
float holeTime;
// The disc turns faster towards the middle. Two copies wind up in turn and cross-fade, so it shears for ever and still loops.
float holeCloud(float r,float turn){
 float n=0.,winds=max(1.,abs(uHoleSpin)),dir=uHoleSpin<0.?-1.:1.,y=log(r)*9.;
 for(int i=0;i<2;i++){
  float t=holeTime*winds+float(i)*.5,k=mod(floor(t),winds)+float(i)*31.,f=fract(t),shear=dir*uMotion*(f-.5)*3.2*pow(uHoleInner/r,1.2);
  float x=turn-shear-dir*holeTime*uMotion*winds;
  float a=wrapNoise(vec2(x*7.,y*.55+k*7.),vec2(7.,4096.)),b=wrapNoise(vec2(x*16.+a*2.,y*1.3+k*3.),vec2(16.,4096.)),c=wrapNoise(vec2(x*38.+b*3.,y*3.1+k*5.),vec2(38.,4096.));
  n+=(.5*a+.32*b+.18*c)*(1.-abs(2.*f-1.));
 }return n;
}
vec4 holeDisc(vec3 at,vec3 go){
 float r=length(at.xz),x=(r-uHoleInner)/max(uHoleOuter-uHoleInner,.2);if(x<=0.||x>=1.)return vec4(0.);
 float turn=atan(at.z,at.x)/TAU+.5,edge=smoothstep(0.,.05,x)*pow(1.-x,.9);
 float cloud=mix(.5,holeCloud(r,turn),step(.001,uHoleStorm));cloud=mix(.62,smoothstep(.22,.78,cloud)*1.35,uHoleStorm);
 float fine=wrapNoise(vec2(r*5.5,3.),vec2(4096.))*.6+wrapNoise(vec2(r*17.,9.),vec2(4096.))*.4;fine=mix(1.,.18+1.5*fine*fine*1.5,uHoleRings);
 float heat=pow(uHoleInner/r,1.15)*1.7;
 if(uHolePulse>0.){float w=.5+.5*cos(TAU*(x*2.5-uHolePulses*holeTime*uMotion));heat*=mix(1.,.25+2.4*w*w*w*w,uHolePulse);}
 // The side that comes at you is brighter and hotter.
 vec3 way=normalize(vec3(-at.z,0.,at.x))*(uHoleSpin<0.?-1.:1.);float speed=.62*sqrt(1./max(r,1.2)),toward=1./(1.+speed*1.3*dot(way,go));
 float beam=mix(1.,pow(toward,3.6),uHoleBeam);
 float tone=x*.78*uHoleHues-(beam-1.)*.05*uHoleBeam+(cloud-.6)*.1-uHoleCycle*holeTime;
 float full=(.25+cloud)*fine*1.3,cover=clamp(edge*full,0.,1.);
 // Thin places are cooler, not greyer.
 tone+=.16*(1.-clamp(full,0.,1.))*min(1.,uHoleHues*2.);
 // The gas hides what lies behind it even where its rings are dark, so nothing shows through the near side.
 return vec4(hue5(clamp(tone,-.02,1e3)+(uHoleCycle==0.?max(0.,-tone):0.))*heat*beam*cover*uHolePower*1.6,1.-pow(1.-clamp(edge*1.15,0.,1.)*.97,9.));
}
vec3 holeSky(vec3 d,float px){
 vec3 c=vec3(0.);if(uHoleStars<=0.)return c;
 for(int i=0;i<2;i++){
  float k=i==0?16.:34.;vec2 q=vec2(atan(d.z,d.x)/TAU*k*2.,d.y*k*.7),cell=floor(q);cell.x=mod(cell.x,k*2.);
  float h=hash21(cell+float(i)*57.);if(h<.45)continue;
  vec2 o=fract(q)-.2-.6*hash22(cell+float(i)*91.);o.x*=TAU/2.*sqrt(max(1.-d.y*d.y,.02))/.7/2.2;
  float wide=max(px*k*.55,.018),s=exp(-dot(o,o)/(wide*wide))*min(1.,.0011/(wide*wide));
  float blink=.7+.3*cos(TAU*(holeTime*uMotion*floor(1.+3.*h)+h*9.));
  c+=mix(vec3(1.),hue5(h*7.),.45)*s*blink*(h-.4)*9.;
 }
 // Two drifts of gas, thickest along a band across the sky, so the bending has something to bend.
 float turn=atan(d.z,d.x)/TAU,band=exp(-pow(d.y*1.6+.35*sin(turn*TAU+1.),2.)*3.),veil=wrapNoise(vec2(turn*9.+9.,d.y*6.+20.),vec2(9.,4096.))*.6+wrapNoise(vec2(turn*23.+23.,d.y*15.+3.),vec2(23.,4096.))*.4;
 c+=mix(uPalette[4],uPalette[3],smoothstep(.4,1.,veil)*.5)*band*pow(veil,3.)*.8;
 float mist=wrapNoise(vec2(atan(d.z,d.x)/TAU*6.+6.,d.y*3.+4.),vec2(6.,4096.))*wrapNoise(vec2(atan(d.z,d.x)/TAU*13.+13.,d.y*7.+4.),vec2(13.,4096.));
 return (c+uPalette[4]*mist*mist*.35)*uHoleStars;
}
void main(){
 vec2 p=domain();holeTime=uMotion>0.?uPhase/TAU:0.;float ph=TAU*holeTime,lean=uHoleRoll*PI*.5;
 p=mat2(cos(lean),-sin(lean),sin(lean),cos(lean))*p;
 float far=mix(uHoleNear,min(uHoleNear,3.4),uHolePlunge*uMotion*(.5-.5*cos(ph))),up=uHoleTilt*1.5+uHoleRock*uMotion*.22*sin(ph),round_=uHoleOrbit*ph*uMotion;
 up=clamp(up,-1.55,1.55);
 vec3 eye=far*vec3(cos(up)*sin(round_),sin(up),-cos(up)*cos(round_)),f=-eye/far,s=vec3(cos(round_),0.,sin(round_)),v=cross(f,s);
 v*=sign(v.y+1e-6)*1.;vec3 go=normalize(f+(p.x*s+p.y*v)*1.45),at=eye;
 // Far from the hole light runs straight: start where the bending and the disc begin.
 float reach=max(uHoleOuter,8.)+1.5,b=dot(at,go),c=dot(at,at)-reach*reach,D=b*b-c;
 vec3 light=vec3(0.);float through=1.,jet=0.,edge=.98*min(1.,uHoleBend);bool lost=false,near=D>0.;
 if(near&&c>0.){float t=-b-sqrt(D);if(t<0.)near=false;else at+=go*t;}
 // How far the aim misses the narrowest path round the hole, 2.6 radii out.
 float aim=length(cross(eye,go)),miss=aim/sqrt(max(1.-uHoleBend*aim*aim/(far*far*far),.05))-2.598*uHoleBend,wide=max(.02,fwidth(miss)*.9),weight=clamp(uHoleBend,.2,1.);int met=0;
 if(near){
  vec3 turn=cross(at,go);float h2=dot(turn,turn);
  for(int i=0;i<HOLE_STEPS;i++){
   float r=length(at);if(r<edge){lost=true;break;}if(r>reach+.1&&dot(at,go)>0.)break;
   float d=clamp(.13*(r-.55*weight),.045*weight,.9);
   if(abs(at.y)<.6&&r<uHoleOuter+1.)d=min(d,.55);
   go-=1.5*uHoleBend*h2*at/(r*r*r*r*r)*d;vec3 next=at+go*d;
   if(at.y*next.y<0.&&through>.02){vec3 hit=mix(at,next,at.y/(at.y-next.y));vec4 disc=holeDisc(hit,normalize(go));
    // Close to that path light meets the disc again and again, finer than any pixel: let it fade there.
    light+=through*disc.rgb*(met>0&&uHoleBend>.05?smoothstep(wide*.5,wide*4.,miss):1.);through*=1.-disc.a;met++;}
   if(uHoleJets>0.){float y=abs(next.y),w=.1+.1*y,q=dot(next.xz,next.xz)/(w*w);
    jet+=through*exp(-q)*smoothstep(.7,2.,y)*exp(-y*.16)*smoothstep(reach,reach*.45,y)*d*(.35+1.3*wrapNoise(vec2(y*1.6-16.*holeTime*uMotion*2.,sign(next.y)*3.+4.),vec2(16.,4096.)));}
   at=next;
  }
 }
 if(!lost){
  vec3 d=normalize(go);
  light+=through*through*through*holeSky(d,length(fwidth(d))*.7);
 }
 // Light that only just escapes circles the hole and leaves as a hair-thin ring.
 if(uHoleBend>.05){float off=miss/wide;vec3 warm=hue5(.2-uHoleCycle*holeTime);
  light+=through*uHoleHalo*(mix(vec3(1.),warm,.45)*3.*exp(-off*off)*.02/wide+(lost?vec3(0.):warm*.16*exp(-max(miss,0.)*3.)));}
 light+=uPalette[4]*jet*uHoleJets*1.6+vec3(1.)*jet*jet*uHoleJets*.25;
 outputLight(light);
}`;
