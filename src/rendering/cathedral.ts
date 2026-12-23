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
// How far up the wall a place is, measured along the stone from the floor, and how far it is to the crown.
vec2 naveClimb(vec2 q){
 float w=uNaveWide*.5,x=abs(q.x),low=naveLow();
 if(uNaveForm<.5){float r=min(w,.72),c=.5-r,out_=r+uNaveStep;return vec2(q.y>c?c-low+out_*atan(q.y-c,max(x-w+r,1e-4)):q.y-low,c-low+out_*PI*.5);}
 if(uNaveForm<1.5){float r=w*1.32,top=sqrt(max(2.*r*w-w*w,1e-4)),k=min(1.,1.1/top),c=.62-top*k,out_=r+uNaveStep;return vec2(q.y>c?c-low+out_*atan((q.y-c)/k,x+r-w):q.y-low,c-low+out_*acos(clamp((r-w)/out_,0.,1.)));}
 if(uNaveForm<2.5)return x>w?vec2(q.y-low,1.+uNaveStep*.5):vec2(9.,1.);
 if(uNaveForm<3.5)return vec2(PI-atan(x,q.y),PI)*(max(w,.56)+uNaveStep);
 float lean=length(vec2(1.12,w))/1.12;return vec2(q.y-low,1.12)*lean;
}
// Stained glass. u runs along the bay from the middle of the window, v up the wall, both in frame heights; lead is how clearly the leading shows.
// Gives the colour in rgb and, in a, how far inside the opening the place is.
vec4 naveGlass(float u,float v,float tall,float bay,float side,float lead){
 float hw=.5*(uNaveGap*(1.-uNaveRib))*.66,foot=tall*.13,head=tall*.80,spring=max(head-hw*1.7,foot),up=max(v-spring,0.)/max(head-spring,1e-3);
 hw=min(hw,tall*.24);float wide=hw*sqrt(max(1.-up*up,0.)),in_=up<1.?min(wide-abs(u),v-foot):-length(vec2(u,v-head));if(in_<-.12)return vec4(0.,0.,0.,in_);
 float step_=hw*1.9,m=floor((v-foot)/step_),y=(fract((v-foot)/step_)-.5)*step_,r=length(vec2(u,y))/hw,turn=atan(y,u)/TAU,seed=bay*17.+side*5.;vec3 id;float edge;
 if(r<.88){
  // A rose: a middle, a ring of petals and a ring of twice as many round it.
  float ring=r<.24?0.:r<.58?1.:2.,n=ring<.5?1.:ring<1.5?8.:16.,x=turn*n+.5*ring;id=vec3(n>1.?mod(floor(x),2.)+ring*3.:0.,m,ring+7.);
  edge=min(min(abs(r-.24),abs(r-.58)),.88-r)*hw;if(n>1.)edge=min(edge,abs(fract(x+.5)-.5)/n*TAU*r*hw);
 }else{
  vec2 d=vec2(u+v,u-v)/(hw*.52),c=floor(d),e=abs(fract(d+.5)-.5);id=vec3(mod(c.x+c.y,3.),mod(c.x,2.),1.);edge=min(min(e.x,e.y)*hw*.37,(r-.88)*hw);
 }
 edge=min(edge,in_);float h=hash21(id.xy*3.7+id.z+seed),pick=hash21(id.yx*5.1+id.z*2.+seed+3.);
 vec3 c=hue5(floor(h*5.)*.2+.02)*(.35+1.1*pick*pick);float mean=.55;
 float blown=wrapNoise(vec2(u,v)*31.+seed,vec2(4096.))*.55+wrapNoise(vec2(u,v)*97.+seed,vec2(4096.))*.3;
 return vec4(c*mix(mean,smoothstep(.0055,.011,edge)*(.35+.75*blown+.45*smoothstep(.005,.06,edge))*(1.-.45*smoothstep(.0035,.001,abs(edge-.021))),lead),in_);
}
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
  float bay=mod(float(k)+floor(run),max(abs(uNaveTravel),1.)),own=bay*7.3-front;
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
     // Then straight to where it crosses, or the leading of the windows shows the steps.
     float dl=naveArch(q+s*span*lo)-wide,dh=naveArch(q+s*span*hi)-wide;hi=mix(lo,hi,clamp(-dl/max(dh-dl,1e-7),0.,1.));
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
      if(uNaveGlass>0.){
       vec2 climb=naveClimb(hit);float side=hit.x<0.?0.:1.,shine=uNaveGlass*(.55+.45*min(lit,2.2));
       vec4 pane=naveGlass(from-.5*(gap-rib),climb.x,climb.y,bay,side,exp(-hitZ*.22));
       // The stone round the window catches its light.
       wall+=naveHue(hitZ+1.)*shine*.22*exp(min(pane.a,0.)*16.)*step(pane.a,0.);
       wall=mix(wall,pane.rgb*shine*2.5,smoothstep(-.002,.004+hitZ*.0015,pane.a)*min(uNaveGlass*4.,1.));
      }
     }
     return light+through*naveAir(wall,hitZ);
    }
    if(floor_<=1.){
     // The wet floor turns the ray back up, a little bent by the ripples.
     if(uNaveFloor<=0.)return light;
     z+=span*floor_;q=last;
     if(uNaveGlass>0.&&part==1){
      // Daylight through the glass on one side, thrown long across the floor.
      float off_=q.x+uNaveWide*.5+uNaveStep,tall=naveClimb(vec2(-uNaveWide*.5-uNaveStep,open)).y;
      vec4 pool=naveGlass(z-back-.5*(gap-rib)+(off_-.7)*.12,tall*.1+off_*.62,tall,bay,0.,exp(-z*.22)*.3);
      light+=through*pool.rgb*mix(vec3(1.),hue5(.02),.65)*smoothstep(-.03,.05,pool.a)*uNaveGlass*(.5+.5*min(lit,2.))*.8*exp(-off_*.35)*exp(-z*.06)*naveSeen(z);
     }
     float world=(z/gap+run)*TAU,side=q.x*9.;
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
 // The way out burns brightest in its middle.
 return light+through*naveAir(vec3(0.),gap*float(NAVE_BAYS-1))*(.9+1.3*exp(-dot(at-naveCentre(z),at-naveCentre(z))*4.));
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
