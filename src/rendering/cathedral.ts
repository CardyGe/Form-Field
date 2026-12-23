import { lightOutGLSL } from './light-out';

/** Cathedral: a hall of arches walked plane by plane. Each arch hides a light that washes the wall behind it. */
export const cathedralGLSL = lightOutGLSL + /* glsl */`
const int NAVE_BAYS=22;
float naveTime;
// Every opening is convex, so a straight ray that is inside at both ends of a stretch never left it in between.
float naveArch(vec2 q){
 float w=uNaveWide*.5,x=abs(q.x);
 if(uNaveForm<.5){float r=min(w,.72),y=q.y-(.5-r);return y>0.?length(vec2(max(x-w+r,0.),y))-r:x-w;}
 if(uNaveForm<1.5){float r=w*1.32,top=sqrt(max(2.*r*w-w*w,1e-4)),k=min(1.,1.1/top),y=max(q.y-(.62-top*k),0.)/k;return (length(vec2(x+r-w,y))-r)*mix(1.,k,step(1e-4,y));}
 if(uNaveForm<2.5){vec2 d=vec2(x-w+.05,q.y-.45);return length(max(d,0.))+min(max(d.x,d.y),0.)-.05;}
 if(uNaveForm<3.5)return (length(vec2(q.x/w,q.y/.56))-1.)*min(w,.56);
 return dot(vec2(x,q.y)-vec2(w,-.5),normalize(vec2(1.12,w)));
}
float naveLow(){return uNaveForm>2.5&&uNaveForm<3.5?-.4:-.5;}
vec3 naveHue(float z){return hue5(z*.11*uNaveHues-uNaveCycle*naveTime+.02);}
float naveLit(float z){
 float w=.5+.5*cos(TAU*(z*uNaveWaves+uNaveRuns*naveTime));return uNaveLight*mix(1.,.05+1.9*w*w*w,uNavePulse);
}
// Grain fades with distance, before it could shimmer.
float naveGrain(vec2 q,float z){
 float much=uNaveStone*exp(-z*.28);if(much<=.004)return 1.;
 float n=.5*wrapNoise(q*vec2(9.,11.),vec2(4096.))+.3*wrapNoise(q*vec2(23.,19.)+7.,vec2(4096.))+.2*wrapNoise(q*61.,vec2(4096.));
 vec2 cut=vec2(q.x*2.,q.y*4.);cut.x+=.5*mod(floor(cut.y),2.);vec2 e=abs(fract(cut)-.5);
 float joint=smoothstep(.5,.485,e.x)*smoothstep(.5,.47,e.y);
 return mix(1.,(.35+1.15*n)*mix(.35,1.,joint),much);
}
// Lamps stand on the floor: the light climbs the walls and dies away towards the roof.
float naveUp(float y){return mix(1.,.10+1.75*exp(-max(y-naveLow(),0.)*2.6),uNaveUp);}
// Lit air swallows the far end, so the hall closes in a glow and not in a knot of lines.
// Bays leave the far end one at a time, so nothing may still be lit there.
float naveSeen(float z){return 1.-smoothstep(.45,.97,z/(uNaveGap*float(NAVE_BAYS-1)));}
vec3 naveAir(vec3 c,float z){float clear=exp(-z*(.012+.09*uNaveMist*uNaveMist))*naveSeen(z);return c*clear+naveHue(min(z,uNaveGap*float(NAVE_BAYS-1)))*(1.-clear)*uNaveMist*uNaveLight*(.6+.9*min(z/12.,1.));}
vec2 naveCentre(float z){return vec2(uNaveBend,uNaveRise)*z*z*.045;}
vec3 nave(vec2 p){
 float run=uNaveTravel*naveTime*uMotion,gap=uNaveGap,rib=gap*uNaveRib,open=naveLow(),ph=TAU*naveTime;
 float first=gap*(1.-fract(run)),z=0.;if(uNaveTravel==0.)first=gap*.55;
 vec2 m=p*1.55/uNaveZoom,at=vec2((uNaveSide*.75+uNaveSway*uMotion*.32*sin(ph))*uNaveWide*.42,uNaveHigh*.4);
 m.x-=uNaveSway*uMotion*.09*cos(ph);
 // Keep the eye inside the smallest arch.
 for(int i=0;i<3;i++){float d=naveArch(at)+.05;if(d>0.)at*=.8;}
 at.y=max(at.y,open+.06);
 vec3 light=vec3(0.);float through=1.;bool wet=false;
 // A ring with no floor is a whole tunnel, walls all the way round.
 if(uNaveFloor<=0.&&uNaveForm>2.5&&uNaveForm<3.5)wet=true;
 for(int k=-1;k<NAVE_BAYS;k++){
  float front=first+float(k)*gap,back=front+rib,next=front+gap,from_=z;if(next<=z)continue;
  vec2 c=naveCentre(max(back,0.));float a=uNaveTwist*max(back,0.)*.22;mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));
  vec2 q=r*(at-c),s=r*m;
  // Stone belongs to its bay, and the bays repeat with the journey, so the loop closes.
  float own=mod(float(k)+floor(run),max(abs(uNaveTravel),1.))*7.3-front;
  float lit=naveLit(back),before=naveLit(back-gap);vec3 hue=naveHue(back),hueBefore=naveHue(back-gap);
  if(k>=0){// Reached the face of this arch.
   vec2 there=q;float d=naveArch(there);
   if(d>0.){
    // Lit from the bay in front of it: dark at its own edge, brightest where the arch before it cuts across.
    float past=naveArch(q-s*min(gap-rib,front)),v=clamp(d/max(d-min(past,0.),1e-4),0.,1.)*smoothstep(0.,.012,d);
    vec3 face=hueBefore*before*(.01+.62*pow(v,mix(4.5,1.2,uNaveWash))+3.4*pow(v,14.))*naveUp(there.y)*naveGrain(there+vec2(3.,1.),front);
    face+=hue*uNaveNeon*(3.2*exp(-d*d*9000.)+.35*exp(-d*22.))*(.35+.65*min(lit,1.6));
    return light+through*naveAir(face,z);
   }
  }
  for(int part=0;part<2;part++){
   float end=part==0?back:next,wide=part==0?0.:uNaveStep;if(end<=z)continue;
   for(int leg=0;leg<2;leg++){
    float span=end-z,floor_=2.;vec2 far=q+s*span;
    if(!wet&&far.y<open&&s.y<0.)floor_=clamp((open-q.y)/s.y/span,0.,1.);
    float stop_=min(floor_,1.);vec2 last=q+s*span*stop_;
    if(naveArch(last)-wide>0.){
     // Home in on the wall between here and there.
     float lo=0.,hi=stop_;for(int i=0;i<9;i++){float mid=.5*(lo+hi);if(naveArch(q+s*span*mid)-wide>0.)hi=mid;else lo=mid;}
     float hitZ=z+span*hi;vec2 hit=q+s*span*hi;vec3 wall;
     if(part==0){
      // The underside of the arch: dark, with a sheen that runs to its back edge.
      float edge=(back-hitZ)/rib;wall=hue*lit*.28*exp(-edge*4.)*naveUp(hit.y)+hueBefore*before*.05*exp(-(1.-edge)*3.);wall+=hue*uNaveNeon*(.9*exp(-(1.-edge)*rib*26.))*(.35+.65*min(lit,1.6));
      wall*=naveGrain(vec2(hitZ+own,hit.y),hitZ);
     }else{
      float from=hitZ-back,w=uNaveWash*gap,near=w/(w+from),other=w/(w+gap-rib-(hitZ-back));
      wall=hue*lit*(near*near*near*1.25+4.5*pow(near,14.))+naveHue(next+rib)*naveLit(next+rib)*other*other*.12;
      // Corners gather shade.
      wall*=naveUp(hit.y);
      wall*=naveGrain(vec2(hitZ+own,abs(hit.x)>uNaveWide*.45?hit.y:hit.x),hitZ);
     }
     return light+through*naveAir(wall,hitZ);
    }
    if(floor_<=1.){
     // The wet floor turns the ray back up, a little bent by the ripples.
     if(uNaveFloor<=0.)return light;
     z+=span*floor_;q=last;float world=(z/gap+run)*TAU,side=q.x*9.;
     vec2 wave=vec2(sin(side*1.7+world*2.+2.*ph)+.6*sin(side*3.1-world*3.+3.*ph),sin(world*3.+side*.8-2.*ph)+.6*sin(world*5.-side*1.3+3.*ph));
     float steep=clamp(-s.y/sqrt(1.+dot(s,s)),0.,1.),fres=mix(.12,1.,pow(1.-steep,4.));
     s.y=-s.y;s+=wave*uNaveRipple*vec2(.045,.03)*min(1.,abs(s.y)*4.+.15);s.y=max(s.y,.0005);
     through*=uNaveFloor*(.25+.75*fres);wet=true;continue;
    }
    q=last;z=end;break;
   }
  }
  float close=smoothstep(-.6,.05,naveArch(q)-uNaveStep*.4);
  light+=through*hue*lit*uNaveMist*.10*(.05+.95*close*close*close)*naveUp(q.y)*min(gap,1.6)*(next-from_)/gap*naveSeen(z);
  mat2 b=mat2(cos(a),sin(a),-sin(a),cos(a));at=b*q+c;m=b*s;
 }
 return light+through*naveAir(vec3(0.),gap*float(NAVE_BAYS-1));
}
void main(){
 vec2 p=domain(),dx=dFdx(p),dy=dFdy(p);naveTime=uMotion>0.?uPhase/TAU:0.;
 // Four rays a pixel, since the arches are nothing but edges; two are enough where opposite corners agree.
 vec3 sum=vec3(0.),first=vec3(0.);float rays=0.;
 for(int i=0;i<4;i++){vec2 o=i==0?vec2(-.125,-.375):i==1?vec2(.125,.375):i==2?vec2(.375,-.125):vec2(-.375,.125);
  vec3 c=nave(p+dx*o.x+dy*o.y);c/=1.+.35*light3(c);sum+=c;rays++;
  if(i==0)first=c;else if(i==1&&light3(abs(c-first))<.012+.03*light3(c))break;}
 sum/=rays;outputLight(sum/max(1.-.35*light3(sum),.05));
}`;
