import { lightOutGLSL } from './light-out';

/** Solid Light: every sheet, cone and beam is met exactly by the view ray, so there is no marching and no noise. */
export const solidLightGLSL = lightOutGLSL + /* glsl */`
const int RAY_MOST=40;
vec3 rayEye,rayDir;float rayPx,rayTime,rayGone;
// Smoke in the plane of the light itself: two octaves, the second pulled along by the first so it curls.
float raySmoke(vec2 q,float own){
 if(uRaySmoke<=0.)return 1.;
 q=q*2.6/uRaySmokeSize+own*vec2(3.7,5.3);float run=uRayDrift*uMotion*rayTime*8.;
 float a=wrapNoise(q+vec2(run,0.),vec2(8.,64.)),b=wrapNoise(q*2.+vec2(run*2.,own)+2.4*(a-.5),vec2(16.,64.)),c=wrapNoise(q*4.+vec2(run*4.,own*3.)+3.*(b-.5),vec2(32.,128.));
 float s=.5*a+.32*b+.18*c;return mix(1.,.04+2.6*smoothstep(.3,.78,s)*s*1.3,uRaySmoke);
}
// Light thins as it spreads and as the haze swallows it.
float rayFade(float r){return exp(-r*mix(3.2,.12,uRayReach))/(r+.22);}
// at runs -1 to 1 across the lit part.
// A scanned laser is never even: fine rays fan out from the lamp, and the mirror lingers at the two ends of its swing.
float rayScan(float at,float own){
 float n=wrapNoise(vec2(at*34.+70.,own*7.+1.),vec2(4096.))*.6+wrapNoise(vec2(at*110.+230.,own*3.+9.),vec2(4096.))*.4,k=mix(1.,.25,uRayThick);
 return mix(1.,.35+1.9*n*n,.5*k)+2.6*k*exp(-abs(abs(at)-uRayOpen*.985)*70.);
}
// fine is a pixel's width across the lit part, so an edge seen from the side stays smooth.
float rayMask(float at,float shift,float fine){
 float soft=max(.02+.25*uRayThick,fine),lit=1.-smoothstep(uRayOpen-soft,uRayOpen+soft*.2,abs(at));
 if(uRaySlits>=.5){float x=at*uRaySlits*.5+shift,duty=.16+.5*uRayThick,w=max(.04+.2*uRayThick,fine*uRaySlits);lit*=smoothstep(duty+w,duty-w,abs(fract(x)-.5)*2.);}
 return lit;
}
float rayOn(float i,float n,float lamp){
 float last=clamp(n-i,0.,1.);if(uRayChase<=0.)return last;
 float c=.5+.5*cos(TAU*(uRayChases*rayTime*uMotion-(i+lamp*.5)/max(n,1.)));return last*mix(1.,pow(c,5.)*1.9,uRayChase);
}
void rayLamp(int k,out vec3 at,out vec3 aim,out vec3 up){
 float s=mod(float(k),2.)<.5?-1.:1.,v=k<2?1.:-1.;
 if(uRayPlace<.5){at=vec3(0.,0.,.9);aim=vec3(0.,0.,-1.);up=vec3(0.,1.,0.);}
 else if(uRayPlace<1.5){at=vec3(0.,.92,.3);aim=normalize(vec3(0.,-1.,-.35));up=normalize(vec3(.9,0.,.45));}
 else if(uRayPlace<2.5){at=vec3(0.,-.92,.3);aim=normalize(vec3(0.,1.,-.35));up=normalize(vec3(.9,0.,.45));}
 else if(uRayPlace<3.5){at=vec3(s*uAspect*.92,.05,.4);aim=normalize(vec3(-s,0.,-.55));up=vec3(0.,1.,0.);}
 else{at=vec3(s*uAspect*.88,v*.86,.5);aim=normalize(vec3(-s*uAspect,-v,-.9));up=normalize(cross(aim,vec3(v,-s,.4)));}
}
void main(){
 vec2 p=domain();rayTime=uMotion>0.?uPhase/TAU:0.;
 float turn=uRayTurn*1.45,tilt=uRayTilt*1.2,ct=cos(turn),st=sin(turn),cx=cos(tilt),sx=sin(tilt);
 mat3 look=mat3(ct,0.,-st,0.,1.,0.,st,0.,ct)*mat3(1.,0.,0.,0.,cx,-sx,0.,sx,cx);
 rayEye=look*vec3(0.,0.,-uRayNear);rayDir=normalize(look*vec3(p*1.5,1.));
 rayPx=max(length(fwidth(p))*1.1,1e-5);
 float lamps=uRayPlace<2.5?1.:uRayPlace<3.5?2.:4.,n=min(uRayCount,float(RAY_MOST)/lamps),thick=.0015+.05*uRayThick*uRayThick;
 float under=rayDir.y<-1e-4?(-.98-rayEye.y)/rayDir.y:-1.;vec3 ground=rayEye+rayDir*under;
 // The floor stops the light and mirrors it: the first pass runs down to it, the second back up from it.
 vec3 light=vec3(0.);float solid=under>0.?min(1.,uRayFloor*3.):0.,share_=1.,stop_=under;rayGone=0.;
 for(int pass=0;pass<2;pass++){
 if(pass==1){
  if(solid<=0.)break;
  rayGone=under;rayEye=ground;rayDir.y=-rayDir.y;share_=uRayFloor*mix(.2,.85,pow(1.-abs(rayDir.y),3.))*exp(-under*.10);solid=0.;
 }
 for(int l=0;l<4;l++){
  if(float(l)>=lamps)break;
  vec3 at,aim,up;rayLamp(l,at,aim,up);vec3 side=normalize(cross(up,aim));
  float spin=uRaySpin*uMotion*rayTime*TAU;up=normalize(up*cos(spin)+side*sin(spin));side=normalize(cross(up,aim));
  vec3 w=rayEye-at;float own=float(l)*7.;
  for(int e=0;e<RAY_MOST;e++){
   float i=float(e);if(i>=n)break;
   float on=rayOn(i,n,float(l));if(on<=0.)continue;
   float share=n>1.?i/(max(n,2.)-1.)*2.-1.:0.,sway=uRaySwing*uMotion*sin(TAU*rayTime+i*.9+float(l)*2.1);
   vec3 tint=hue5((i/max(n,1.)+float(l)*.21)*uRayHues-uRayCycle*rayTime);float got=0.,lean=0.;
   if(uRayForm<.5){
    // A flat fan: the ray crosses its plane once.
    float a=share*uRaySpread*1.35+sway*.3;vec3 mid=aim*cos(a)+up*sin(a),flat_=up*cos(a)-aim*sin(a);
    float facing=dot(rayDir,flat_),t=-dot(w,flat_)/(abs(facing)<1e-5?1e-5:facing);
    if(t>0.){vec3 v=w+rayDir*t;float r=length(v),x=dot(v,side),y=dot(v,mid),turned=atan(x,y);
     lean=turned*.18;got=rayMask(turned/1.5,rayTime*uRayDrift*uMotion,min((t+rayGone)*rayPx/(max(abs(facing),.01)*max(r,.05)),.4))*rayFade(r)*exp(-(t+rayGone)*.12)*smoothstep(0.,.35,t+rayGone)*(t>stop_?1.-solid:1.)*.05/sqrt(facing*facing+thick);
     // Smoke is the costly part: none where there is no light to show it.
     if(got*on*uRayPower>2e-4)got*=rayScan(turned/1.5,i+own)*raySmoke(vec2(x,y),i+own);}
    if(uRayFloor>0.&&under>0.&&pass==0){vec3 v=ground-at;float d=dot(v,flat_),y=dot(v,mid),band=.006+under*rayPx+.03*uRayThick;
     got+=uRayFloor*(exp(-d*d/(band*band))*.9+.05*exp(-abs(d)*7.))*rayMask(atan(dot(v,side),y)/1.5,rayTime*uRayDrift*uMotion,0.)*rayFade(length(v));}
   }else if(uRayForm<1.5){
    // A hollow cone: the ray goes in through one wall and out through the other.
    float open=clamp(uRaySpread*1.25*(i+1.)/max(n,1.)+sway*.12,.012,1.4),c=cos(open),c2=c*c;
    vec3 axis=normalize(aim+sway*.12*(side*cos(i*2.4)+up*sin(i*2.4)));
    float da=dot(rayDir,axis),wa=dot(w,axis),A=da*da-c2,B=da*wa-c2*dot(rayDir,w),C=wa*wa-c2*dot(w,w),D=B*B-A*C;
    if(D>0.&&abs(A)>1e-6)for(int h=0;h<2;h++){
     float t=(-B+(h==0?-1.:1.)*sqrt(D))/A;if(t<=0.)continue;
     vec3 v=w+rayDir*t;float along=dot(v,axis);if(along<=0.)continue;
     float r=length(v),facing=abs(dot(rayDir,normalize(axis*along-c2*v))),round_=atan(dot(v,side),dot(v,up))/PI,ring=fract(round_*.5+i*.31+rayTime*uMotion*(mod(i,2.)<.5?1.:-1.))*2.-1.;
     float lit=uRayOpen>=.995&&uRaySlits<.5?1.:rayMask(ring,0.,0.)*rayScan(ring,i+own);
     got+=lit*rayFade(r)*raySmoke(vec2(dot(v,side),dot(v,up))/sin(open)+9.,i+own)*exp(-(t+rayGone)*.12)*smoothstep(0.,.35,t+rayGone)*(t>stop_?1.-solid:1.)*.06*facing/(facing*facing+.02+thick);
    }
    if(uRayFloor>0.&&under>0.&&pass==0){vec3 v=ground-at;float r=length(v),d=(acos(clamp(dot(v,axis)/r,-1.,1.))-open)*r,band=.006+under*rayPx+.03*uRayThick;got+=uRayFloor*exp(-d*d/(band*band))*rayFade(r)*.9;}
   }else{
    // A single beam: how close the ray passes to its line.
    float g=i*2.39996,a=uRaySpread*1.35*sqrt((i+.5)/max(n,1.))+sway*.16;
    vec3 d=normalize(aim*cos(a)+(side*cos(g)+up*sin(g))*sin(a));
    float b=dot(rayDir,d),wd=dot(w,d),wr=dot(w,rayDir),den=max(1.-b*b,1e-4),s=max((wd-b*wr)/den,0.),t=max(s*b-wr,0.);
    float gap=length(w+rayDir*t-d*s),real=.0035+.05*uRayThick*(.4+s*.6),wide=max(real,(t+rayGone)*rayPx*.8),hand=dot(cross(rayDir,d),w)<0.?-1.:1.;
    // The smoke shows in the beam itself; the haze round it is even.
    float core=exp(-gap*gap/(wide*wide))*real/wide;if(core>2e-4)core*=raySmoke(vec2(s*1.5,gap*hand*1.5+4.),i+own);
    got=(core+.0004/(gap+.012)*exp(-gap*3.))*rayFade(s)*1.1/sqrt(den+.03)*smoothstep(0.,.35,t+rayGone)*smoothstep(0.,.3,s)*(under>0.?1.-solid*smoothstep(-real,real,(t-stop_)*max(abs(rayDir.y),.02)):1.);
    if(uRayFloor>0.&&under>0.&&pass==0&&d.y<-.05){vec3 spot=at+d*((-.98-at.y)/d.y)-ground;got+=uRayFloor*.9*exp(-dot(spot,spot)/(.004+.05*uRayThick));}
   }
   if(got>0.)light+=share_*on*got*(lean!=0.?hue5((i/max(n,1.)+float(l)*.21+lean)*uRayHues-uRayCycle*rayTime):tint);
  }
  // The lamp itself, and the haze lit close round it.
  float ahead=max(dot(-w,rayDir),0.);if(ahead>stop_)ahead=mix(ahead,stop_,solid);float off=length(w+rayDir*ahead);vec3 glare=hue5((float(l)*.21+.04)*uRayHues-uRayCycle*rayTime);
  light+=share_*uRayLamp*(mix(glare,vec3(1.),.6)*.0016/(off*off+.0004)+glare*.0045/(off*off+.02))*(uRayForm<1.5?1.:.8);
 }
 }
 outputLight(light*uRayPower*4.);
}`;
