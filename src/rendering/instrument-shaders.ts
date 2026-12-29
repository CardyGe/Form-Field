import { sourceViewGLSL } from './source-view';
import { projectionOpticsGLSL } from './projection-optics';
import { INSTRUMENT_PARAMETERS, type InstrumentKind } from '../core/instruments';
import { surfaceFieldGLSL } from './surface-fields';
import { timingGLSL } from '../core/timing';
import { LOBE } from '../core/flutes';
import { solidLightGLSL } from './solid-light';
import { cathedralGLSL } from './cathedral';
import { fractureGLSL } from './FractureRenderer';
import { irisGLSL } from './iris';
import { eventHorizonGLSL } from './event-horizon';
import { infinityGLSL } from './infinity';
import { ferroGLSL } from './FerroRenderer';
import { medusaGLSL } from './MedusaRenderer';
import { lightningGLSL } from './LightningRenderer';
import { swarmGLSL } from './SwarmRenderer';
import { corridorGLSL } from './CorridorRenderer';
import { voxelsGLSL } from './VoxelsRenderer';
import { afterimageGLSL } from './AfterimageRenderer';
import { creatureGLSL } from './CreatureRenderer';
import { arabesqueGLSL } from './arabesque';
import { blacklightGLSL } from './blacklight';
import { rosettesGLSL } from './rosettes';
import { opFoldGLSL } from './op-fold';

const common=/* glsl */`
precision highp float;
varying vec2 vUv;
${sourceViewGLSL}
uniform vec3 uPalette[6];
uniform float uAspect,uPhase,uSeed;
uniform vec2 uResolution;
uniform sampler2D uPatternTexture;
uniform float uSurfaceEmission;
${projectionOpticsGLSL}
${surfaceFieldGLSL}
const float PI=3.14159265359,TAU=6.28318530718;
mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float hash21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031+uSeed*.000017);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash22(vec2 p){return vec2(hash21(p),hash21(p+71.3));}
float smoothNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);}
vec3 colour(float t){float q=fract(t)*5.;int i=int(floor(q));return mix(uPalette[i],uPalette[min(i+1,4)],smoothstep(0.,1.,fract(q)));}
vec2 orbit(){
 vec2 original=vec2(sin(uPhase),cos(uPhase));
 if(uOrganic==0.)return original*uMotion;
 vec2 layered=vec2(.62*sin(uPhase+.4)+.23*sin(2.*uPhase-1.2)+.15*sin(3.*uPhase),.6*cos(uPhase-.7)+.28*cos(2.*uPhase+.8)+.12*sin(3.*uPhase+.2));
 return mix(original,layered,uOrganic)*uMotion;
}
vec2 domainAt(vec2 uv){
 vec2 p=spin(uRotation)*((uv-.5)*vec2(uAspect,1.))*uScale;
 p.x/=uStretch;
 if(uTwist!=0.)p=spin(uTwist*length(p)*.5)*p;
 if(uWarp>0.){vec2 q=p*uWarpScale+orbit()*.3;
  // Curl of an analytic stream function: coherent deformation, no simulation state.
  vec2 curl=vec2(cos(q.y)*sin(q.x),-cos(q.x)*sin(q.y));
  p+=uWarp*curl*.7/uWarpScale;
 }
 if(uOrganic>0.){
  vec2 d=vec2(cos(uFlowDirection),sin(uFlowDirection)),crossD=vec2(-d.y,d.x);
  float travel=dot(p,d)*uEddyScale-uPhase;
  p+=crossD*sin(travel+.3*sin(dot(p,crossD)*.8+uPhase*2.))*uOrganic*uMotion*(.12+uTravel*.36);
  p+=d*sin(dot(p,crossD)*uEddyScale*.7-uPhase*2.+.7)*uOrganic*uMotion*.16;
 }return p;
}
vec2 domain(){return domainAt(sourceUV(vUv));}
vec3 fieldNormal(vec2 p,float h){
  vec2 a=dFdx(p),b=dFdy(p);float det=a.x*b.y-a.y*b.x;
  if(abs(det)<1e-12)return vec3(0,0,1);
  vec2 g=vec2(dFdx(h)*b.y-dFdy(h)*a.y,dFdy(h)*a.x-dFdx(h)*b.x)/det;
  g=clamp(g,vec2(-8.),vec2(8.));return normalize(vec3(-g,1.));
}
vec3 coat(vec3 base,vec3 n,float angle,float rough,float metal){
  vec3 l=normalize(vec3(cos(angle)*.65,sin(angle)*.65,uLightHeight));
  vec3 halfL=normalize(l+vec3(0,0,1));
  float diffuse=uFillLight+(1.-uFillLight)*max(dot(n,l),0.);
  float variance=0.;
  if(uAnisotropy>0.||uClearcoat>0.){vec3 dx=dFdx(n),dy=dFdy(n);variance=min(.25,max(dot(dx,dx),dot(dy,dy))*.5);}
  float filteredRough=sqrt(min(1.,rough*rough+variance));
  if(variance==0.)filteredRough=rough;
  float shine=pow(max(dot(n,halfL),0.),mix(96.,7.,filteredRough));
  if(uAnisotropy>0.)shine=mix(shine,optAnisotropic(n,l,filteredRough,uSheenAngle),uAnisotropy);
  float rim=pow(1.-max(n.z,0.),3.);
  vec3 environment=mix(uPalette[2],uPalette[4],smoothstep(-.3,.8,n.y));
  vec3 result=base*diffuse*(1.-metal*.25)+environment*(shine*.9+rim*.2)*metal+vec3(shine)*mix(.14,.6,metal);
  if(uClearcoat>0.){
   float f=.04+.96*pow(1.-n.z,5.);
   float coat=pow(max(dot(n,halfL),0.),max(6.,48./(1.+variance*96.)));
   result=result*(1.-uClearcoat*f*.3)+vec3(coat*.35+f*.08)*uClearcoat;
  }return result;
}
void outputField(vec3 pigment,float coverage){
  float c=clamp(coverage,0.,1.);float a=c+(1.-c)*uBackgroundOpacity;
  vec3 rgb=max(pigment,vec3(0.))*c+uPalette[5]*(1.-c)*uBackgroundOpacity;
  float surface=uSurfaceEmission>.5?1.:surfaceCoverage(sourceUV(vUv));gl_FragColor=vec4(a>0.?rgb*surface:vec3(0.),a*surface);
}
// The six palette colours as one closed ring, so whole turns of t loop.
vec3 ring6(float t){float q=fract(t)*6.,i=min(floor(q),5.);return mix(uPalette[int(i)],uPalette[int(mod(i+1.,6.))],smoothstep(0.,1.,q-i));}
// A picture that fills its field: Field background fades everything but the coverage.
void outputFull(vec3 rgb,float coverage){float alpha=mix(clamp(coverage,0.,1.),1.,uBackgroundOpacity)*surfaceCoverage(sourceUV(vUv));gl_FragColor=vec4(max(rgb,0.)*alpha,alpha);}
// F1, distance to a connected Voronoi border, stable cell identity.
vec4 sites(vec2 p,float jitter){
 vec2 b=floor(p),f=fract(p);float first=10.,second=10.,id=0.;vec2 nearest=vec2(0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 g=vec2(float(x),float(y)),j=hash22(b+g);vec2 r=g+.2+.6*j-f;if(jitter!=.6)r=g+.5+jitter*(j-.5)-f;float d=dot(r,r);
  if(d<first){second=first;first=d;id=hash21(b+g);nearest=r;}else second=min(second,d);
 }return vec4(nearest,sqrt(second)-sqrt(first),id);
}
vec3 cells(vec2 p){vec4 s=sites(p,.6);return vec3(length(s.xy),s.z,s.w);}
`;
// Hard-cut texture generators shared by Texture Cuts and Feedback Glitch.
const cutTexturesGLSL=/* glsl */`
// Hard cuts between unrelated textures, like a fast edit of found footage.
// Each cut hashes its index into one generator and its settings; the cut
// index wraps with the loop, so the sequence repeats exactly.
float cutRand(float k,float s){return hash21(vec2(k*1.731+s*.917,s*7.13+k*.371));}
vec3 pick(float t){return uPalette[int(floor(fract(t)*5.))];}
float fbm(vec2 q){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*smoothNoise(q);q=spin(.6)*q*2.03+11.7;a*=.5;}return v;}
vec4 rock(vec2 p,vec4 r){
 vec2 q=p*(1.8+r.x*2.5)+r.yz*40.;
 float n=fbm(q),crack=1.-smoothstep(0.,.035,abs(fbm(q*.6+9.)-.5));
 float speck=hash21(floor(q*36.));
 vec3 c=mix(vec3(.16,.15,.14),vec3(.8,.78,.74),smoothstep(.2,.8,n))*(.82+.36*speck);
 c=mix(c,c*vec3(1.12,.94,.78),r.w)*(1.-.75*crack);
 return vec4(c,1.);
}
vec4 gravel(vec2 p,vec4 r){
 vec2 q=p*(2.5+r.x*4.)+r.yz*30.;
 vec4 s=sites(q,.9);
 float shade=.35+.5*s.w-.35*length(s.xy)+.12*smoothNoise(q*9.);
 vec3 c=vec3(shade)*mix(vec3(1.),vec3(1.1,.97,.85),r.w);
 c*=smoothstep(.02,.09,s.z);
 return vec4(max(c,0.),1.);
}
vec4 bits(vec2 p,vec4 r,float k){
 vec2 g=floor(p*(10.+r.x*26.));
 float on=step(hash21(g+k*13.17),.35+.3*r.y);
 return vec4(pick(r.z)*on,on);
}
vec4 stripes(vec2 p,vec4 r,float k){
 vec2 d=normalize(vec2(1.,r.y<.5?1.:-1.));
 float f=4.+r.x*10.,u=dot(p,d)*f,v=dot(p,vec2(-d.y,d.x))*f*.5;
 vec2 px=floor(p*90.)/90.;u=dot(px,d)*f;
 float band=floor(u),on=step(fract(u),.5)*step(.22,hash21(vec2(band,floor(v*1.5)+k)));
 return vec4(pick(r.z+mod(band,2.)*.2)*on,on);
}
vec4 zigzag(vec2 p,vec4 r){
 vec2 px=floor(p*(70.+r.x*50.))/(70.+r.x*50.);
 float f=1.5+r.y*3.5,x=px.x*f,y=px.y*f+abs(fract(x)-.5)*(1.+r.w*2.);
 float side=mod(floor(y*2.),2.);
 // As an overlay the second colour drops out, leaving one zig-zag.
 return vec4(mix(pick(r.z),pick(r.z+.4),side),mix(1.-side,1.,uBackgroundOpacity));
}
vec4 blocks(vec2 p,vec4 r,float k){
 float h=.04+r.x*.08;
 float row=floor(p.y/h);
 vec2 size=vec2(h*(2.+3.*hash21(vec2(row,k))),h);
 vec2 id=floor(vec2(p.x+hash21(vec2(row,k+3.))*size.x,p.y)/size);
 float t=hash21(id+k*5.3),on=step(.3,t);
 return vec4(pick(t*1.7+r.z)*on,on);
}
`;
const bodies:Record<InstrumentKind,string>={
solidlight:solidLightGLSL,cathedral:cathedralGLSL,fracture:fractureGLSL,iris:irisGLSL,eventhorizon:eventHorizonGLSL,
infinity:infinityGLSL,ferro:ferroGLSL,medusa:medusaGLSL,lightning:lightningGLSL,swarm:swarmGLSL,corridor:corridorGLSL,voxels:voxelsGLSL,afterimage:afterimageGLSL,
arabesque:arabesqueGLSL,blacklight:blacklightGLSL,rosettes:rosettesGLSL,opfold:opFoldGLSL,creature:creatureGLSL,masks:creatureGLSL,clay:creatureGLSL,paperstage:creatureGLSL,brush:creatureGLSL,dancers:creatureGLSL,
chromablocks:/* glsl */`
// Uneven rows, each cut into uneven blocks; every block is flat colour, a band of light, bars, fine lines or nothing.
// Rows slide by whole trips of their own 5 to 8 blocks and travel by whole trips of 16 rows, and every layout is one of Recompose hashed states, so the loop closes.
// barNear: this pixel touches a hard edge, so it needs more samples. barAcross: a pixel's width as a share of its block.
// barFog: how much light is left at the far end of the tunnel.
float barTime,barPixel,barPx,barAlong,barAcross,barFog;bool barNear;
// Mixing two far-apart colours passes through grey; put back the colour the blend lost, never more than its two ends have.
float barStrong(vec3 c){return length(c-dot(c,vec3(.2126,.7152,.0722)));}
vec4 barBlend(vec4 a,vec4 b,float w){
 vec4 m=mix(a,b,w);float l=dot(m.rgb,vec3(.2126,.7152,.0722)),lost=mix(barStrong(a.rgb),barStrong(b.rgb),w)/max(barStrong(m.rgb),1e-4);
 m.rgb=clamp(mix(vec3(l),m.rgb,clamp(lost,1.,1.+4.*w*(1.-w))),0.,m.a);return m;
}
// A hashed value that holds, then eases to the next state; each id moves at its own moment.
float barDrift(vec2 id){
 float still=hash21(id);if(uBarSteps<.5||uMotion<=0.)return still;
 float at=barTime*uBarSteps+hash21(id+37.7),k=floor(at);
 float a=hash21(id+vec2(mod(k,uBarSteps)*5.31,0.)),b=hash21(id+vec2(mod(k+1.,uBarSteps)*5.31,0.));
 return mix(still,mix(a,b,smoothstep(.5,1.,fract(at))),uMotion);
}
// Edge i never strays half a cell, so edges keep their order and only the next cell can hold a point.
// One row always fills the frame exactly.
float barRowId(float i){return mod(i,uBarTravel==0.?48.:16.);}
float barRowEdge(float i){return i+(barDrift(vec2(barRowId(i),3.1))-.5)*.88*uBarUneven*min(uBarRows-1.,1.);}
float barEdge(float i,float row,float wrap){return i+(barDrift(vec2(mod(i,wrap)+61.,row))-.5)*.88*uBarUneven;}
// Flat blocks take the four strong colours; the heart colour is kept for light and lines.
vec3 barTone(float i){int k=int(mod(i,4.));return uPalette[k==3?4:k];}
vec3 barPick(float t){float q=fract(t)*4.,i=floor(q);if(min(q-i,1.-q+i)<.3*barAcross)barNear=true;return mix(barTone(i),barTone(i+1.),smoothstep(.9999-.3*uBarMelt,1.,q-i));}
// Bands of light: out of the dark through one edge colour, a hot heart, the other edge colour and back. Premultiplied.
vec4 barLight(float w,float px,float turns,float fringe,float id,vec3 heart,float heartMix){
 float wrap=4.+floor(fract(id*7.7)*3.);w+=id*wrap+turns*wrap*barTime;
 float i=floor(w),k=mod(i,wrap);
 float lo=.02+.3*hash21(vec2(k,id*91.)),hi=.98-.3*hash21(vec2(k+17.,id*91.)),s=(w-i-lo)/(hi-lo);px*=2./(hi-lo);
 float up=clamp(s/max(.02+.42*fringe,px),0.,1.),down=clamp((1.-s)/max(.02+.5*fringe,px),0.,1.);
 float h=hash21(vec2(k+31.,id*91.));vec3 hot=mix(h<.6?uPalette[3]:h<.8?uPalette[4]:uPalette[1],heart,heartMix);
 vec3 c=down<1.?mix(uPalette[2],hot,smoothstep(.4,1.,down)):mix(uPalette[0],hot,smoothstep(.4,1.,up));
 float on=smoothstep(0.,.55,up)*smoothstep(0.,.55,down);
 return vec4(c*on,on);
}
// OKLab: blends between far-apart hues stay even in brightness and never turn grey.
vec3 barToLab(vec3 c){vec3 m=pow(max(mat3(.4122214708,.2119034982,.0883024619,.5363325363,.6806995451,.2817188376,.0514459929,.1073969566,.6299787005)*c,0.),vec3(1./3.));
 return mat3(.2104542553,1.9779984951,.0259040371,.793617785,-2.428592205,.7827717662,-.0040720468,.4505937099,-.808675766)*m;}
vec3 barFromLab(vec3 c){vec3 m=mat3(1.,1.,1.,.3963377774,-.1055613458,-.0894841775,.2158037573,-.0638541728,-1.291485548)*c;
 return max(mat3(4.0767416621,-1.2684380046,-.0041960863,-3.3077115913,2.6097574011,-.7034186147,.2309699292,-.3413193965,1.7076147010)*(m*m*m),0.);}
// A long blend through four palette colours, s running 0 to 1.
vec3 barLab[5];float barHue[5];
vec3 barChain(ivec4 stops,float s){
 vec3 lab=vec3(0.);float sum=0.,strong=0.;
 for(int i=0;i<4;i++){
  // Every colour fades in and out of the next as a bell, so there is no point where the blend changes pace.
  float d=s*3.-float(i),w=exp(-2.7*d*d);lab+=barLab[stops[i]]*w;strong+=barHue[stops[i]]*w;sum+=w;
 }
 lab/=sum;lab.yz*=clamp(mix(1.,strong/sum/max(length(lab.yz),1e-3),.9),1.,2.);return barFromLab(lab);
}
// The score of light: 16 bands, from broad glowing fields to razor lines, most of them parted by black.
// x: size. y: 0 black, 1 cool rising out of the dark, 2 white-hot, 3 hot, 4 pale field, 5 cool line, 6 warm rising out of the dark, 7 a hot foot turning cool.
const int BANDS=16;
const vec2 barScore[BANDS]=vec2[](vec2(1.5,1.),vec2(.12,0.),vec2(.07,3.),vec2(.1,0.),vec2(.8,2.),vec2(.45,0.),vec2(.04,5.),vec2(.12,0.),vec2(2.6,4.),vec2(.12,0.),vec2(.16,3.),vec2(.8,0.),vec2(.7,6.),vec2(.1,0.),vec2(.05,5.),vec2(1.,7.));
float barSize[BANDS],barTotal;
// Swell: every band breathes in and out on its own whole number of trips.
// The palette is converted once here, since every band blends it.
void barTune(){for(int i=0;i<5;i++){barLab[i]=barToLab(uPalette[i]);barHue[i]=length(barLab[i].yz);}barTotal=0.;for(int i=0;i<BANDS;i++){float h=hash21(vec2(float(i)+3.,8.1));barSize[i]=barScore[i].x*(1.+.8*uBarSwell*uMotion*sin(TAU*(barTime*(1.+floor(h*2.99))+h*7.)));barTotal+=barSize[i];}}
float barSoftBox(float s,float e){return smoothstep(0.,e,s)*smoothstep(0.,e,1.-s);}
vec4 barBand(int k,float s){
 int kind=int(barScore[k].y);vec3 c;float on=1.;
 if(kind==0)return vec4(0.);
 if(kind==1){on=smoothstep(0.,.7,s);c=barChain(ivec4(2,2,4,3),s*.8);}
 else if(kind==6){on=smoothstep(0.,.6,s);c=barChain(ivec4(0,0,1,3),s);}
 else if(kind==7){on=smoothstep(1.,.45,s);c=barChain(ivec4(0,4,2,2),s);}
 else if(kind==4){on=smoothstep(-.12,.3,s)*smoothstep(1.,.84,s);c=mix(barChain(ivec4(2,4,3,3),s*1.1),uPalette[1],.9*smoothstep(.66,1.,s)*smoothstep(.66,1.,s));}
 else if(kind==3)c=mix(uPalette[0],uPalette[1],.2*barSoftBox(s,.5));
 else if(kind==5)c=uPalette[4];
 else{
  // White light splits at its edges: the warm side of the spectrum above, the cool side below.
  float core=barSoftBox(s,.42),warm=max(barSoftBox(clamp(s+.16,0.,1.),.42)-core,0.),cool=max(barSoftBox(clamp(s-.16,0.,1.),.42)-core,0.);
  c=uPalette[3]*core+uPalette[1]*warm*1.3+uPalette[4]*cool*1.3;on=clamp(max(c.r,max(c.g,c.b)),0.,1.);return vec4(c,on);
 }
 return vec4(c*on,on);
}
vec4 barRamp(float w,float px,float id){
 float x=fract(id+uBarScroll*barTime+w*3./8.69)*barTotal,soft=max(px*1.5,.3*uBarMelt),at=0.,side=0.;vec4 c=vec4(0.);
 // Each band's exact share of a soft window: one pixel wide, or wider with Melt. Lines finer than the window keep their light.
 for(int k=0;k<BANDS;k++){
  float size=barSize[k],d=x-at-size*.5;at+=size;d-=barTotal*floor(d/barTotal+.5);
  float share=smoothstep(-soft,soft,d+size*.5)-smoothstep(-soft,soft,d-size*.5);if(share<=0.)continue;
  vec4 band=barBand(k,clamp(d/size+.5,0.,1.))*share;c+=band;side+=band.a*d/size;
 }
 // Where pale light dies away it splits into colour, warm above and cool below, instead of going grey.
 float pale=smoothstep(.2,.8,min(c.r,min(c.g,c.b))/max(max(c.r,max(c.g,c.b)),1e-4));
 c.rgb=mix(c.rgb,mix(uPalette[4],uPalette[1],smoothstep(-.3,.3,side/max(c.a,1e-4)))*c.a,pale*smoothstep(.95,.35,c.a));
 return c;
}
// Share of a line grid inside a pixel: exact, so lines finer than a pixel turn into an even tint instead of moire.
float barLines(float x,float duty,float w){w=max(w,1e-4);vec2 q=vec2(x-w*.5,x+w*.5),area=floor(q)*duty+min(fract(q),vec2(duty));return clamp((area.y-area.x)/w,0.,1.);}
// One block: s and y run 0 to 1 across it, v is its place in rows.
vec4 barDeal(vec2 id,float deal,float s,float y,float v){
 vec2 key=id+vec2(deal*9.17,deal*3.3);float r=hash21(key+1.9),tint=hash21(key+23.1),odd=hash21(key+47.);
 float total=uBarSolid+uBarFade+uBarGlow+uBarStripe+uBarLine+uBarGap;if(total<=0.)return vec4(0.);
 r*=total;// A new colour crosses the block as an edge, never as a muddy mix.
 vec3 c=barPick(tint+uBarCycle*barTime+.06*clamp(s,0.,1.));
 if((r-=uBarSolid)<0.){float fall=odd<.35?0.:odd<.7?1.-y:y;float on=1.-uBarFringe*.9*smoothstep(.1,1.15,fall);return vec4(c*on,on);}
 if((r-=uBarFade)<0.)return barRamp(v*uBarDetail,barPx*uBarRows*uBarDetail,tint);
 if((r-=uBarGlow)<0.)return barLight(v*uBarDetail*.9,barPx*uBarRows*uBarDetail*.9,uBarScroll,uBarFringe,tint,c,0.);
 if((r-=uBarStripe)<0.)return barLight(v*uBarDetail*2.6,barPx*uBarRows*uBarDetail*2.6,uBarScroll,uBarFringe*.12,tint,odd<.5?uPalette[3]:c,1.);
 if((r-=uBarLine)<0.){
  float duty=.12+.5*odd*odd,on;
  // Loose lines thin out, drop at random and stand still, so their gaps never have to wrap with the loop.
  if(tint>=uBarStand){
   float at=v*uBarFine+(uBarLoose>0.?0.:uBarScroll*4.*barTime),w=barPx*uBarRows*uBarFine;duty=mix(duty,.13,uBarLoose);
   // Each line sits in the middle of its cell here, so a pixel on its edge never reads the next line's fate.
   float keep=step(uBarLoose*.55,hash21(vec2(floor(at+.5-duty*.5),key.x+key.y*7.)));
   on=barLines(at,duty,w)*mix(keep,1.-uBarLoose*.55,smoothstep(.3,.8,w));
  }
  // Standing lines pack together toward one end, like a barcode.
  else{float n=uBarFine*uBarRows*uBarWidth*.45;on=barLines(n*(s*.5+s*s*.5),duty,barPx*barAlong/uBarWidth*n*(.5+s));}
  return vec4(mix(uPalette[3],c,step(.55,fract(odd*5.3)))*on,on);
 }
 return vec4(0.);
}
vec4 barFill(vec2 id,float s,float y,float v){
 if(uBarSteps<.5||uMotion<=0.)return barDeal(id,0.,s,y,v);
 // The next fill wipes in from one side during the last quarter of each hold; Melt softens the edge of the wipe.
 float own=hash21(id+7.3),at=barTime*uBarSteps+own,k=floor(at),side=clamp(own<.5?s:1.-s,0.,1.);
 float soft=uBarMelt*.6+1e-4,front=max(fract(at)-.75,0.)*4.*(1.+soft)-side,in1=clamp(front/soft,0.,1.);if(abs(front)<barAcross*1.2)barNear=true;in1*=in1*(3.-2.*in1);
 vec4 c=in1<1.?barDeal(id,mod(k,uBarSteps),s,y,v):vec4(0.);
 return in1>0.?barBlend(c,barDeal(id,mod(k+1.,uBarSteps),s,y,v),in1):c;
}
// A block is struck, flares toward the heart colour and dies away; the blow runs along its row.
vec4 barStrike(vec4 c,float i,float wrap,float row){
 if(uBarPulse<=0.)return c;
 float f=fract(barTime*uBarHits+mod(i,wrap)/wrap+row*.137),env=mix(exp(-3.4*f),1.,smoothstep(.96,1.,f));
 // It cools like an ember, not to grey or brown: pale light sinks into the third colour and the rest deepens in hue.
 float top=max(max(c.r,c.g),max(c.b,1e-4)),low=min(min(c.r,c.g),c.b)/top,cool=uBarPulse*(1.-env);
 c.rgb=mix(c.rgb*pow(max(c.rgb/top,1e-4),vec3(1.5*cool)),uPalette[2]*c.a,cool*smoothstep(.3,.8,low));
 return vec4(mix(c.rgb,uPalette[3]*c.a,uBarPulse*.55*env*env*env),c.a)*mix(1.,.1+.9*env,uBarPulse);
}
vec4 barRow(float line,float u,float y,float v){
 float row=barRowId(line);v+=row-line;
 // In the tunnel every row rushes the same way. In step, all rows take the same trip, so none passes another.
 float wrap=uBarFlow>1.5?8.:5.+floor(hash21(vec2(row,11.))*4.),way=hash21(vec2(row,13.))<.5&&uBarShape!=4.&&uBarFlow<.5?-1.:1.;
 float x=u/uBarWidth+hash21(vec2(row,17.))*wrap+way*uBarSlide*wrap*barTime;
 float i=floor(x),lo=barEdge(i,row,wrap),hi=barEdge(i+1.,row,wrap);
 // At full width one block is the whole row.
 bool whole=uBarWidth>=2.5;if(whole){x=.5+clamp(u*.12,-.49,.49);i=lo=0.;hi=1.;}
 if(x<lo){i-=1.;hi=lo;lo=barEdge(i,row,wrap);}else if(x>=hi){i+=1.;lo=hi;hi=barEdge(i+1.,row,wrap);}
 barAcross=barPx*barAlong/(uBarWidth*(hi-lo));if(min(x-lo,hi-x)<barAcross*(hi-lo))barNear=true;
 vec4 c=barStrike(barFill(vec2(mod(i,wrap),row),(x-lo)/(hi-lo),y,v),i,wrap,row);
 if(uBarMelt<=0.||whole)return c;
 float side=x-lo<hi-x?-1.:1.,edge=side<0.?lo:hi,far=barEdge(side<0.?i-1.:i+2.,row,wrap);
 float reach=uBarMelt*.5*min(hi-lo,abs(far-edge)),d=abs(x-edge);
 if(d>=reach)return c;
 float a=min(edge,far),b=max(edge,far);
 return barBlend(barStrike(barFill(vec2(mod(i+side,wrap),row),(x-a)/(b-a),y,v),i+side,wrap,row),c,smoothstep(-reach,reach,d));
}
vec4 barWall(vec2 q){
 float v=q.y*uBarRows+.5-uBarTravel*16.*barTime,i=floor(v),lo=barRowEdge(i),hi=barRowEdge(i+1.);
 if(v<lo){i-=1.;hi=lo;lo=barRowEdge(i);}else if(v>=hi){i+=1.;lo=hi;hi=barRowEdge(i+1.);}
 if(min(v-lo,hi-v)<barPx*uBarRows*1.2)barNear=true;
 vec4 c=barRow(i,q.x,(v-lo)/(hi-lo),v);
 // A single row fills the frame, so the rows outside it never bleed in.
 if(uBarMelt<=0.||uBarRows<=1.)return c;
 float side=v-lo<hi-v?-1.:1.,edge=side<0.?lo:hi,far=barRowEdge(side<0.?i-1.:i+2.);
 float reach=uBarMelt*.5*min(hi-lo,abs(far-edge)),d=abs(v-edge);
 if(d>=reach)return c;
 float a=min(edge,far),b=max(edge,far);
 return barBlend(barRow(i+side,q.x,(v-a)/(b-a),v),c,smoothstep(-reach,reach,d));
}
// Along the rows, across the rows. Every layout is mirrored where it closes, so none has a seam.
vec2 barLayout(float kind,vec2 p){
 if(kind<.5)return p;
 // Lines that stand on a ring crowd together toward its centre.
 if(kind<1.5){barAlong=max(1.,.55/max(length(p),1e-3));return vec2(abs(atan(p.x,p.y+1e-6))*.55,length(p));}
 vec2 a=abs(p);
 if(kind<2.5)return vec2(a.x-a.y,a.x+a.y)*.72;
 if(kind<3.5)return vec2(p.x,p.y+a.x*.6);
 if(kind>5.5){
  // Hall: one wall running away to the left. Corner: two walls running away to where they meet. The wall is one unit tall.
  float t=kind<6.5?p.x/uAspect+.5:abs(p.x-uMotion*.05*uAspect*sin(TAU*barTime))/uAspect*2.,tall=kind<6.5?mix(.24,.8,t):mix(.36,.92,t);
  tall=max(tall,.06);barPx=barPixel/tall;barAlong=1./tall;return vec2(kind<6.5?.62/tall:sign(p.x)*(.7/tall-3.),(p.y-.06)/tall);
 }
 // A corridor: rows run along its walls, floor and ceiling toward a vanishing point that sways.
 p-=uMotion*vec2(.16*uAspect*sin(TAU*barTime),.1*sin(TAU*2.*barTime));
 vec2 e=p/(vec2(uAspect,1.)*.5);a=abs(e);
 float z=1./max(max(a.x,a.y),.03);barPx=barPixel*max(1.,z);barAlong=max(1.,z);barFog=exp(-.2*max(z-1.,0.));
 float across=a.x>a.y?e.y*z*.5:(e.y<0.?-1.:1.)*(.5+.5*uAspect*(1.-a.x*z));
 return vec2(z*.55,across);
}
vec2 barPlace(vec2 p){
 barAlong=barFog=1.;barPx=barPixel;
 if(uBarShape<4.5||uBarShape>5.5)return barLayout(uBarShape,p);
 float at=barTime*5.,k=mod(floor(at),5.),to=smoothstep(.55,1.,fract(at));
 if(to<=0.)return barLayout(k,p);
 // Each layout sets its own pixel size, crowding and fog, so they come and go with it like its shape.
 vec2 a=barLayout(k,p);vec3 own=vec3(barPx,barAlong,barFog);
 barAlong=barFog=1.;barPx=barPixel;vec2 b=barLayout(mod(k+1.,5.),p);
 own=mix(own,vec3(barPx,barAlong,barFog),to);barPx=own.x;barAlong=own.y;barFog=own.z;
 return mix(a,b,to);
}
// Dark gloss: pale light sinks toward the cool colour instead of going grey.
vec4 barGloss(vec4 c){float grey=min(c.r,min(c.g,c.b));c.rgb=c.rgb-grey*.6+uPalette[2]*grey*.45;return c;}
// The wall, the polished floor in front of it, and in a Hall or Corner the ceiling that catches its light.
vec4 barScene(vec2 p){
 vec2 q=barPlace(p);bool room=uBarShape>5.5;float ground=room?-.5:-.22,below=ground-q.y,top=room?.5:mix(.5,.34,uBarFloor),above=room||uBarFloor>0.?q.y-top:-1.;
 // Where wall meets floor or ceiling the picture turns a corner, so that line is smoothed too.
 if((room||uBarFloor>0.)&&min(abs(below),abs(above))<barPx)barNear=true;
 if(below>0.&&(room||uBarFloor>0.)){
  // Ripples widen toward the viewer.
  float wave=sin(q.x*9.+2.*sin(q.x*3.1+TAU*barTime)+below*14.)+.5*sin(q.x*31.-below*23.-TAU*barTime);
  q.y=ground+max(below+wave*.009*min(below*5.,1.),0.);barPx*=2.;
  return barGloss(barWall(q)*barFog*uBarFloor*.7*exp(-1.9*below));
 }
 // The ceiling catches a wide blur of the top of the wall, so it drifts in colour and never flashes.
 if(above>0.){bool near=barNear;q.y=top-.1;barPx=.09;vec4 c=barGloss(barWall(q)*(room?.14*exp(-5.*above):.1*exp(-14.*above)));barNear=near;return c;}
 return barWall(q)*barFog;
}
void main(){
 vec2 p=domain(),dx=dFdx(p),dy=dFdy(p);barTime=uMotion>0.?uPhase/TAU:0.;barPixel=max(length(dx),length(dy));
 // Fills smooth their own edges; only pixels on the edge of a block take four samples, and a melted wall has no such edges.
 barTune();barNear=false;vec4 sum=barScene(p);
 if(barNear&&uBarMelt<.03){
  sum=vec4(0.);
  for(int i=0;i<4;i++){vec2 o=i==0?vec2(-.125,-.375):i==1?vec2(.375,-.125):i==2?vec2(.125,.375):vec2(-.375,.125);sum+=barScene(p+dx*o.x+dy*o.y);}
  sum*=.25;
 }
 // Height closes the wall to a band along the rows, whatever way Direction turns them.
 if(uBarOpen<1.){float reach=.5*(abs(dx.y)*uResolution.x+abs(dy.y)*uResolution.y)*uBarOpen;sum*=clamp((reach-abs(p.y))/max(barPixel,1e-6)+.5,0.,1.);}
 outputField(sum.rgb/max(sum.a,1e-4),sum.a);
}`,
soundtunnel:/* glsl */`
// The dots' summed light (SoundTunnelRenderer). It keeps its hue as it brightens; only the brightest pile-ups burn towards white.
void main(){
 vec3 l=max(texture2D(uPatternTexture,vUv).rgb,0.);float peak=max(l.r,max(l.g,l.b));
 vec3 hue=l/max(peak,1e-5);
 // Overlapping colours add up to grey. Taking out most of the grey that no palette colour has itself keeps the mix pure and leaves a soft palette soft.
 float own=1.;for(int i=0;i<5;i++){vec3 q=uPalette[i];own=min(own,min(q.r,min(q.g,q.b))/max(max(q.r,max(q.g,q.b)),1e-4));}
 float grey=.8*max(min(hue.r,min(hue.g,hue.b))-own,0.);hue=(hue-grey)/(1.-grey);peak*=1.2;
 vec3 c=mix(hue*(1.-exp(-peak)),1.-exp(-l),.75*smoothstep(2.5,9.,peak));float cover=max(c.r,max(c.g,c.b));
 outputField(c/max(cover,1e-4),cover);
}`,
moire:/* glsl */`
// Two rulings of one family; the second is turned, detuned, swollen and moved. Only where they coincide is there light, so the beat
// between them draws the picture on a bare ground. Each stage has an exact average to fall back on once it is finer than the pixels.
uniform vec2 uMoireShift;
uniform float uMoireTurn,uMoireRun,uMoireColour,uMoireRuns,uMoireSpokes,uMoireSpokesB;
float ruled(float f,float d,float w){return 1.-smoothstep(d*.5-w,d*.5+w,abs(fract(f)-.5));}
float beat(float s,float d){return max(d-abs(fract(s+.5)-.5),max(2.*d-1.,0.));}
vec3 run5(float t){float q=fract(t)*5.,i=min(floor(q),4.);return mix(uPalette[int(i)],uPalette[int(mod(i+1.,5.))],smoothstep(.15,.85,q-i));}
// Ruling count at q on two axes, with its screen gradient taken from q itself: atan's own seam never reaches a derivative.
vec2 count(vec2 q,float spokes,out vec4 g){
 vec2 x=dFdx(q),y=dFdy(q);float n=uMoireLines,r=max(length(q),1e-4);g=vec4(0.);
 if(uMoireForm<.5){g.xy=n*vec2(x.x,y.x);return vec2(q.x*n,0.);}
 if(uMoireForm<1.5){g.xy=n*vec2(dot(q,x),dot(q,y))/r;return vec2(r*n,0.);}
 if(uMoireForm<2.5){g.xy=spokes/TAU*vec2(q.x*x.y-q.y*x.x,q.x*y.y-q.y*y.x)/(r*r);return vec2(atan(q.y,q.x+(q.x==0.&&q.y==0.?1e-6:0.))/TAU*spokes,0.);}
 g=n*vec4(x.x,y.x,x.y,y.y);return q*n;
}
float widest(vec4 g){return max(length(g.xy),length(g.zw));}
void main(){
 vec2 p=domain(),q=spin(uMoireTurn)*(p-uMoireShift)*(1.+uMoireSwell*dot(p,p));
 if(uMoireForm<1.5||uMoireForm>2.5)q*=1.+uMoireDetune;
 bool dots=uMoireForm>2.5;float d=uMoireWeight,low=max(2.*d-1.,0.);
 vec4 ga,gb;vec2 a=count(p,uMoireSpokes,ga),b=count(q,uMoireSpokesB,gb),s=a-b,sb=s-uMoireRun;b+=uMoireRun;
 float wa=widest(ga),wb=widest(gb),ws=widest(ga-gb),fine=smoothstep(.3,.65,max(wa,wb)),lost=smoothstep(.3,.7,ws);
 float ea=max(wa*.7,.001)+uMoireSoft*.25*d,eb=max(wb*.7,.001)+uMoireSoft*.25*d;
 float A=ruled(a.x,d,ea),B=ruled(b.x,d,eb),both=mix(beat(sb.x,d),d*d,lost),glow=(both-low)/(d-low),area=d;
 if(dots){
  A*=ruled(a.y,d,ea);B*=ruled(b.y,d,eb);float o=mix(beat(sb.y,d),d*d,lost);
  both*=o;glow*=(o-low)/(d-low);area*=d;
 }
 float line=mix(A*B,both,fine),loneA=mix(A*(1.-B),area-both,fine),loneB=mix(B*(1.-A),area-both,fine);
 glow*=glow*(3.-2.*glow);float light=mix(glow,line,uMoireCrisp);
 // The runs of colour ride the same fringes, on their own whole count of cycles.
 vec3 every=(uPalette[0]+uPalette[1]+uPalette[2]+uPalette[3]+uPalette[4])*.2;
 vec3 tint=mix(uPalette[2],mix(run5((s.x+s.y)*uMoireRuns-uMoireColour+uMoireEdge*.4*mix(1.-glow,.5,smoothstep(.06,.2,ws))),every,smoothstep(.25,.7,length((ga-gb).xy+(ga-gb).zw)*uMoireRuns)),uMoireTint);
 // The crest is a seventh of a fringe wide and the colour turns within one, so both settle to their averages well before the fringe does.
 float crest=mix(pow(glow,18.),dots?.016:.125,smoothstep(.04,.14,ws));tint=mix(tint,vec3(1.),uMoireShine*crest);
 // Lone rulings never meet a lit one, so only the smooth glow covers them; that stays true of their averages.
 vec2 ghost=uMoireGhost*vec2(loneA,loneB)*(1.-(1.-uMoireCrisp)*glow);
 float cover=light+ghost.x+ghost.y;
 outputField((tint*light+uPalette[0]*ghost.x+uPalette[1]*ghost.y)/max(cover,1e-4),cover);
}`,
dotlattice:/* glsl */`
// Straight columns of round dots. A turning height field slides each dot up its column, so one side of the relief packs
// dots into bars and the other spreads them; each colour slides by its own amount and takes its own wave of light.
float relief(vec2 p){
 float ph=uMotion>0.?uPhase:0.;
 // The turn must bring the relief back onto itself: a quarter turn for pyramid and cone, a half for the ridge, a whole one for dunes; twin peaks trade places in a half.
 float turn=uDotRelief<1.5?.25:uDotRelief<2.5||uDotRelief>3.5?.5:1.;
 vec2 q=spin(.35+ph*turn*uDotTurn+.12*uMotion*sin(ph))*(p-uDotWander*uMotion*.32*vec2(sin(ph+.6)*min(uAspect,1.6),sin(2.*ph)*.7));
 if(uDotRelief<.5)return max(abs(q.x),abs(q.y));
 if(uDotRelief<1.5)return length(q);
 if(uDotRelief<2.5)return abs(q.x);
 // Two pyramids side by side: they fold the wall into a valley where they meet.
 if(uDotRelief>3.5){vec2 a=abs(vec2(abs(q.x)-.36,q.y));return max(a.x,a.y)*1.1;}
 return .36+.17*sin(q.x*5.1+sin(q.y*2.3))+.17*sin(q.y*4.3+1.7*sin(q.x*1.9));
}
void main(){
 vec2 p=domain();float ph=uMotion>0.?uPhase:0.;
 float col=p.x*uDotCount,px=fwidth(p.y)*uDotCount,dx=fract(col)-.5;
 vec2 at=vec2((floor(col)+.5)/uDotCount,p.y);
 float h=relief(at),rise=(relief(at+vec2(0.,.002))-relief(at-vec2(0.,.002)))/.004;
 vec3 lit,bed;
 for(int i=0;i<3;i++){
  float c=float(i-1),fold=uDotFold*(1.+.45*uDotSplit*c);
  float pack=max(abs(1.+rise*fold),.25);
  float dy=(fract((p.y+h*fold+.01*uDotSplit*c)*uDotCount)-.5)/pack;
  float wave=.5+.5*cos(TAU*h*uDotBands-ph*uDotPulse+c*uDotLag*1.7);
  float level=smoothstep(mix(-.35,.45,uDotContrast),mix(1.2,1.,uDotContrast),wave);
  float size=.56*uDotSize*sqrt(level),soft=.03+.5*uDotSoft*size+px*.6;
  float r=length(vec2(dx,dy));
  // Where dots shrink to a pixel or two they give way to their share of the area: no moire.
  float even=smoothstep(.3,.65,px*max(pack,1.));
  float glow=uDotGlow*.55*level*exp(-max(r-size*.6,0.)*7.);
  lit[i]=max(mix(1.-smoothstep(size-soft,size+soft*.5,r),min(PI*size*size*pack,1.),even)*smoothstep(0.,.1,level),glow);
  bed[i]=mix(1.-smoothstep(.2-px*.7,.2+px*.7,r),min(.126*pack,1.),even);
 }
 vec3 c=min(uPalette[0]*lit.r+uPalette[1]*lit.g+uPalette[2]*lit.b,vec3(1.));
 c=mix(c,uPalette[3],min(lit.r,min(lit.g,lit.b)));
 float on=max(lit.r,max(lit.g,lit.b)),bulb=bed.g*uDotBed;
 c=max(c,uPalette[4]*bulb);
 float cover=max(on,bulb);
 outputField(c/max(cover,1e-4),cover);
}`,
agate:/* glsl */`
// Few, thick rings round one or more centres. phi counts rings, so whole turns of Flow close the loop.
float agateCloud(vec2 q){return .55*smoothNoise(q)+.3*smoothNoise(q*2.13+7.3)+.15*smoothNoise(q*4.31+3.1);}
float agatePhase,agateScale,agateHole;
// Looking down a pipe papered with rings: six petals round, stretched along the pipe. Travel moves whole pairs of rows, so the loop closes.
float agatePipe(vec2 p){
 vec2 q=p-vec2(-.1*min(uAspect,1.3)+.05*uMotion*sin(agatePhase),-.12+.04*uMotion*cos(agatePhase));
 float R=max(length(q),1e-4),around=uAgatePetals;
 float deep=around/6.;agateScale=R*2.6/deep;agateHole=smoothstep(.075,.1,R)*mix(.25,1.,smoothstep(.07,.42,R));
 vec2 g=vec2(atan(q.y,q.x)/TAU*around,-log(R)*.6*deep+agatePhase/TAU*uAgateTravel*2.);
 float sum=0.;vec2 base=floor(g);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 id=base+vec2(i,j);float odd=mod(id.y,2.);
  vec2 h=hash22(vec2(mod(id.x,around),odd+11.)),l=(g-id-.5-vec2(odd*.5-.25,0.)-(h-.5)*.22)*vec2(1.,.95);
  float a=atan(l.y,l.x);
  float lobe=.12*sin(2.*a+h.x*TAU)+.09*sin(3.*a+h.y*TAU);
  lobe+=uAgateChurn*uMotion*.06*sin(3.*a+agatePhase+h.y*TAU);
  sum+=exp(-11.*length(l)*(1.+uAgateWobble*lobe*1.6));
 }
 return max(-log(max(sum,1e-30))/11.+.02,0.)*.85;
}
float agateRadius(vec2 p){
 if(uAgateEyes<1.5)return length(p);
 float sum=0.;
 for(int i=0;i<5;i++){
  if(float(i)>=uAgateEyes)break;
  float n=float(i),turn=TAU*(n/uAgateEyes+.09*hash21(vec2(n,5.)));
  vec2 at=vec2(cos(turn)*uAspect,sin(turn))*uAgateSpread*.42*(.65+.5*hash21(vec2(n,9.)));
  at+=.07*uAgateChurn*uMotion*vec2(sin(agatePhase+n*2.1),cos(agatePhase+n*1.3));
  sum+=exp(-9.*length(p-at));
 }
 return max(-log(max(sum,1e-30))/9.+.03,0.);
}
// A few hairs and specks of dust, re-dealt like frames of film.
float agateDust(vec2 q,float deal){
 vec2 g=q*7.,id=floor(g),f=fract(g)-.5;float h=hash21(id+deal*3.7);if(h>.3)return 0.;
 vec2 o=(hash22(id+deal*1.9+4.)-.5)*.5;f=spin(h*60.)*(f-o);
 float w=.005+.012*hash21(id+deal+8.),len=h<.1?.25:.02;f.y+=f.x*f.x*(hash21(id+2.)-.5)*3.;
 return 1.-smoothstep(w*.5,w*1.6,length(vec2(max(abs(f.x)-len,0.),f.y)));
}
void main(){
 vec2 p=domain();agatePhase=uMotion>0.?uPhase:0.;
 vec2 drift=uAgateChurn*uMotion*.55*vec2(cos(agatePhase),sin(agatePhase));
 bool pipe=uAgateView>.5;agateScale=1.;agateHole=1.;
 // Two turned octaves: a third, or both on one grid, kinks the outline.
 vec2 at=p*uAgateLobes+drift+3.;
 float r0=pipe?agatePipe(p):agateRadius(p),wander=pipe?0.:.72*smoothNoise(at)+.28*smoothNoise(spin(.6)*at*1.9+7.3)-.5;
 float r=r0+wander*uAgateWobble*.75*smoothstep(0.,.35,r0);
 if(pipe){float R=length(p)+.05;p=p/pow(R,.7)*.8;}
 if(uAgateStyle>2.5)r+=(agateCloud(p*26.)-.5)*.02*uAgateGrain;
 float phi=r*uAgateRings-agatePhase/TAU*uAgateFlow+.12,f=fract(phi),px=clamp(fwidth(phi),1e-4,1.);
 float w=uAgateWidth,edge=min(min(f,1.-f),abs(f-w)),side=f<w?edge:-edge,crowd=smoothstep(.25,.7,px);
 float band=mix(smoothstep(-px*.6,px*.6,side),w,crowd);
 float far=edge/uAgateRings*agateScale; // distance to the nearest edge, in frame heights
 float rim=exp(-far/mix(.004,.045,uAgateGlow*uAgateGlow+.02))*(1.-crowd);
 float cloud=agateCloud(p*5.5+20.),patches=smoothstep(.42,.62,cloud+(agateCloud(p*21.)-.5)*.35);
 vec3 a=uPalette[0],b=uPalette[1],c;float cover;
 if(uAgateStyle<.5){
  // Brushed paint: long diagonal strokes, darker toward each ring's middle.
  vec2 s=spin(-.35)*p;float brush=smoothNoise(s*vec2(1.3,7.)+4.),slab=smoothstep(.45,.55,smoothNoise(s*vec2(.5,2.2)+9.));
  a=mix(a,uPalette[3],clamp(uAgateMottle*(.2+1.1*slab)*(.55+.6*brush),0.,.92))*(.6+.75*brush);
  b=mix(b,uPalette[4],patches*uAgateMottle*.75)*(.5+cloud);
  c=mix(a,b,band);
  c=mix(c,uPalette[2],uAgateRim*rim);c+=uPalette[2]*uAgateRim*.18*exp(-far/.06)*(1.-crowd);
  cover=max(band,uAgateRim*rim);
 }else if(uAgateStyle<1.5){
  // Every edge as a pair of lines, with the clouds inside traced faintly.
  float line=.003,gap=.013,wide=px/uAgateRings;
  float d2=abs(far-gap*.5),core=1.-smoothstep(line*.5,line*.5+max(wide,.0012)*1.4,d2);
  float t=agateCloud(p*9.+drift)*7.,tw=max(fwidth(t),1e-4),trace=(1.-smoothstep(.04,.04+tw*1.5,abs(fract(t)-.5)))*(1.-smoothstep(.3,.9,tw));
  float t2=smoothNoise(p*70.),spark=smoothstep(.93,.97,t2)*band;
  float halo=exp(-d2/mix(.003,.03,uAgateGlow))*uAgateRim*.42;
  c=uPalette[2]*halo+mix(uPalette[2],uPalette[4],.55)*core+uPalette[1]*trace*uAgateMottle*(.25+.5*band)+uPalette[1]*spark*uAgateGrain;
  c*=1.-crowd*.7;cover=clamp(max(c.r,max(c.g,c.b)),0.,1.);
  if(pipe){c*=agateHole;outputFull(c,max(cover,1.-agateHole));return;}
  outputField(c/max(cover,1e-4),cover);return;
 }else if(uAgateStyle<2.5){
  // Heat falling away from the ring: bright lip, body colour, dark heart.
  float cool=smoothstep(0.,mix(.08,.3,uAgateGlow),far);
  a=mix(uPalette[2],mix(uPalette[0],uPalette[3],smoothstep(.35,1.,cool)),smoothstep(0.,.45,cool));
  a*=.88+.24*mix(.5,cloud,uAgateMottle);
  b=mix(b,uPalette[4],patches*uAgateMottle*.4);
  c=mix(a,b,smoothstep(-.012,.012,side/uAgateRings));
  c=mix(c,uPalette[4],uAgateRim*rim*.8);
  cover=max(band,exp(-far/.05)*uAgateRim);
 }else{
  b=mix(b,uPalette[3],patches*uAgateMottle);
  a=mix(a,uPalette[4],cloud);
  c=mix(a,b,band);
  // Ink pools where a wash dries.
  float pool=exp(-far/mix(.003,.03,uAgateGlow))*(.55+.75*agateCloud(p*30.))*(1.-crowd);
  c=mix(c,uPalette[2],clamp(pool*uAgateRim,0.,1.));
  cover=max(band,clamp(pool*uAgateRim,0.,1.));
 }
 if(uAgateStyle<.5||uAgateStyle>2.5){
  float deal=floor(agatePhase/TAU*24.),film=1.-step(2.5,uAgateStyle);
  c*=1.+(hash21(floor(sourceUV(vUv)*vec2(uAspect,1.)*620.)+deal*film)-.5)*.38*uAgateGrain*mix(.35,1.,film);
  float dust=agateDust(p+hash22(vec2(deal*film,3.))*5.,deal*film)*uAgateGrain;
  c=mix(c,film>.5?uPalette[4]:uPalette[3]*.4,dust*.7);
 }
 c=mix(uPalette[5]*.3,c,agateHole);cover=max(cover,1.-agateHole);
 outputFull(c,cover);
}`,
lantern:/* glsl */`
// One lamp, sampled per colour through two sheets of glass rods. Only y bends, so its sides stay cut straight where a rod fills.
// The back sheet curves the other way: its cooler, softer copy flares out exactly where the front one pinches in.
float lampField(vec2 q,float r){
 if(uLampShape<.5)return max(length(q)-r,abs(q.x)-r*mix(1.,.86,uRodPower*uRodPower*1.6));
 if(uLampShape<1.5){float w=r*.42;q.y=abs(q.y)-(r-w);return length(vec2(q.x,max(q.y,0.)))-w;}
 if(uLampShape<2.5)return (abs(q.x)+abs(q.y)-r)*.7071;
 return max(abs(length(q)-r*.72)-r*.28,abs(q.x)-r*.93);
}
vec3 lampInk(float t){float q=clamp(t,0.,.9999)*4.,i=floor(q);float f=q-i;return mix(uPalette[int(i)],uPalette[int(i)+1],smoothstep(.45*uLampStep,1.-.45*uLampStep,f));}
void main(){
 vec2 p=domain();float ph=uMotion>0.?uPhase:0.;
 float across=uAspect/uLampCopies,lag=0.;
 if(uLampCopies>1.)lag=TAU*uLampStagger*floor((p.x+(mod(uLampCopies,2.)<.5?0.:across*.5))/across)/uLampCopies;
 if(uLampCopies>1.)p.x=mod(p.x+(mod(uLampCopies,2.)<.5?0.:across*.5),across)-across*.5;
 // Rod position; the uneven term never folds because its slope stays under one.
 float v=p.y*uRodCount+uRodUneven*.75*sin(p.y*4.7+1.1)-ph/TAU*uRodRoll,px=max(fwidth(v),1e-5);
 float thick=uRodCount+uRodUneven*.75*4.7*cos(p.y*4.7+1.1),f=2.*fract(v)-1.;
 float soft=.004+.05*uLampSoft*uLampSoft,aa=max(length(vec2(dFdx(p.x),dFdy(p.x))),1e-5);
 float breath=uLampBreath*uMotion*.75*sin(ph-lag);
 // The lamp never outgrows its share of the frame's width.
 float r=min(uLampSize*.5,across*.46/(uLampShape>.5&&uLampShape<1.5?.42:1.));
 vec3 light=vec3(0.),mask=vec3(0.),spill=vec3(0.),back=vec3(0.),backMask=vec3(0.);
 for(int i=0;i<3;i++){
  float power=uRodPower*(1.+uRodPrism*.6*float(i-1));
  // A round rod bends light harder toward its edge: the offset runs away there, back across the lamp from far rods.
  float bend=power*(1.1*f+.75*f*(1./sqrt(1.-f*f*.994)-1.));
  // Upside of that runaway: rods well clear of the lamp still catch a thin line of it.
  float y=p.y+bend*.5/max(thick,.5);
  float d=lampField(vec2(p.x,y),r),spread=max(fwidth(y),aa);
  // Near a rod's edge one pixel sees a tall slice of the lamp; widening the edge keeps those lines from crawling.
  float blur=soft+.018*uRodPrism*abs(float(i-1));
  float m=1.-smoothstep(-blur-spread*.5,blur+spread*.5,d);
  float wave=.5+.5*sin(TAU*y*uLampBands/max(r*2.,.05)*1.2-ph*uLampRise+lag);
  float heat=clamp((wave-.5)*1.15+uLampHeat+breath,0.,1.);
  vec3 c=lampInk(smoothstep(0.,1.,heat));
  light[i]=c[i]*m;mask[i]=m;
  if(uRodBack>0.){
   float y2=p.y-bend*.36/max(thick,.5)*(1.+.25*uRodPrism*float(i-1));
   float d2=lampField(vec2(p.x*1.06,y2),r),wide=max(fwidth(y2),aa)*.5+.012+.05*uRodBack;
   float m2=1.-smoothstep(-wide,wide,d2),wave2=.5+.5*sin(TAU*y2*uLampBands/max(r*2.,.05)*1.2-ph*uLampRise+lag-1.9);
   back[i]=lampInk(clamp((wave2-.5)*.9+uLampHeat*.55+breath*.6,0.,1.))[i]*m2;backMask[i]=m2;
  }
  spill[i]=c[i]*exp(-max(d,0.)*mix(30.,7.,uLampGlow))*uLampGlow*.55*(1.-m);
 }
 // A dark hairline where two rods meet.
 float joint=smoothstep(0.,max(.035,px*1.5),1.-abs(f));light*=mix(1.,joint,.8*(1.-smoothstep(.3,.8,px)));
 // The front copy covers most of the back one; the little that adds through warms the overlap.
 back*=uRodBack*mix(1.,joint,.8);backMask*=uRodBack;
 light+=back*(1.-.82*mask);mask=max(mask,backMask);
 vec3 c=light+spill*(1.-backMask);float cover=clamp(max(max(mask.r,max(mask.g,mask.b)),max(c.r,max(c.g,c.b))),0.,1.);
 outputField(c/max(cover,1e-4),cover);
}`,
strands:/* glsl */`
// Bands of light that bulge left and right by rows. Every strand passes unbroken through every pinch; its light belongs to a row.
float strandHash(vec2 c,float k){return hash21(c+k*vec2(17.3,41.7));}
// Brightness and palette place of one knot of a strand.
vec2 strandKnot(vec2 c,float ph){
 float a=strandHash(c,1.),b=strandHash(c,2.);
 // Motion blends still and moving light; scaling the turns themselves would break the loop.
 float light=.5+.5*mix(sin(TAU*a),sin(TAU*a+uStrandTwinkle*ph+.9*sin(ph+TAU*b)),uMotion);
 return vec2(light,strandHash(c,3.));
}
vec3 strandInk(float t){float q=clamp(t,0.,.9999)*5.,i=floor(q);return mix(uPalette[int(i)],uPalette[int(mod(i+1.,5.))],smoothstep(.55,1.,q-i)*.6);}
vec3 strandLight(float id,float row,float g,float wrap,float ph){
 float r0=wrap>0.?mod(row,wrap):row,r1=wrap>0.?mod(row+1.,wrap):row+1.;
 vec2 own=vec2(id,r0*2.+1.);
 bool from=strandHash(vec2(id,r0),7.)<uStrandCarry,to=strandHash(vec2(id,r1),7.)<uStrandCarry;
 vec2 a=strandKnot(from?vec2(id,r0*2.):own,ph),b=strandKnot(to?vec2(id,r1*2.):own+vec2(0,.5),ph);
 float s=smoothstep(0.,1.,g),light=mix(a.x,b.x,s);
 float near0=.5+.5*sin(id*.21+r0*.7),near1=.5+.5*sin(id*.21+r1*.7);
 vec3 ink=mix(strandInk(mix(near0,a.y,uStrandMix)),strandInk(mix(near1,b.y,uStrandMix)),s);
 light=mix(.55+.45*light,pow(light,3.)*1.5+.035,smoothstep(0.,.5,uStrandSpark));
 light=mix(light,pow(light,1.9),smoothstep(.45,1.,uStrandSpark));
 return mix(ink,vec3(1.),uStrandGlint*smoothstep(.85,1.7,light)*.8)*light;
}
void main(){
 vec2 p=domain();float ph=uMotion>0.?uPhase:0.;
 float y=p.y*uStrandRows-ph/TAU*uStrandClimb*2.,row=floor(y),g=y-row,side=mod(row,2.)<.5?1.:-1.,wrap=abs(uStrandClimb)*2.;
 float e=2.*g-1.,arc=mix(sin(PI*g),sqrt(max(1.-e*e,0.)),uStrandCurve);
 float swing=1.-uStrandSwing*uMotion*(1.-cos(ph-row*TAU/(wrap>0.?wrap:7.)*(wrap>0.?1.:.8)));
 float x=(p.x-side*arc*.5*uStrandBend*swing/uStrandRows)*uStrandCount,id=floor(x),f=x-id;
 float px=clamp(fwidth(x),1e-4,64.);
 // Neighbours blend over one pixel. In the pinches many strands share a pixel, so the light settles to a plain average there.
 float w=min(px,1.)*.5;
 vec3 c=strandLight(id,row,g,wrap,ph);
 vec3 other=strandLight(f<.5?id-1.:id+1.,row,g,wrap,ph);
 float edge=min(f,1.-f);
 c=mix(c,other,.5*(1.-smoothstep(0.,w,edge)));
 float crowd=smoothstep(.8,3.,px);
 if(crowd>0.){vec3 sum=c;for(int i=1;i<4;i++)sum+=strandLight(id+float(i)*max(1.,floor(px*.4)),row,g,wrap,ph);c=mix(c,sum*.25,crowd);}
 float round=mix(1.,(.35+.65*sqrt(max(1.-pow(2.*f-1.,2.),0.))),uStrandRound*(1.-crowd));
 c*=mix(round,1.,smoothstep(.3,1.,px));
 float sweep=dot(p,vec2(cos(uStrandWaveAngle),sin(uStrandWaveAngle)));
 c*=1.+uStrandWave*uMotion*(1.1*cos(TAU*sweep*.8-ph)-.15);
 // A thin lit edge on each strand's outer side, as light rakes over folded card.
 float lip=exp(-max(side>0.?1.-f:f,0.)/max(.07,px*.6))*(1.-crowd)*smoothstep(.05,.45,arc);
 c+=(c*1.6+vec3(.03))*lip*uStrandEdge;
 // Slow pools of dark drift through the weave; they follow the strands, never cutting one across its width.
 vec2 pool=vec2(id/uStrandCount*2.1,p.y*1.9)+uMotion*.45*vec2(cos(ph),sin(ph));
 float dark=smoothstep(.3,.62,.7*smoothNoise(pool+4.)+.3*smoothNoise(pool*2.3+9.));
 c*=mix(1.,dark*1.25,uStrandShade);
 c=max(c,0.);float cover=clamp(max(c.r,max(c.g,c.b)),0.,1.);
 outputField(c/max(cover,1e-4),cover);
}`,
louvre:/* glsl */`
// A small distance scene marched straight on, coloured by distance, and seen through horizontal lens slats.
float slatPhase;vec3 slatFig; // figure now, figure next, how far between
float slatMin(float a,float b,float k){k=max(k,.0005);float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float slatCone(vec3 q,float r1,float r2,float h){vec2 s=vec2(length(q.xz),q.y);float b=(r1-r2)/h,c=sqrt(1.-b*b),k=dot(s,vec2(-b,c));return k<0.?length(s)-r1:k>c*h?length(s-vec2(0,h))-r2:dot(s,vec2(c,b))-r1;}
float slatSeg(vec2 q,vec2 a,vec2 b){vec2 v=b-a,w=q-a;return length(w-v*clamp(dot(w,v)/dot(v,v),0.,1.));}
float slatRing(vec3 q,float r,float t){return length(vec2(length(q.xz)-r,q.y))-t;}
float slatShape(float kind,vec3 q){
 float fuse=.6*uTotemFuse,bob=.16*uTotemBob*uMotion*sin(slatPhase),turn=slatPhase*uTotemTurns;
 float bead=length(q-vec3(0,.12+bob,.62))-.11;
 if(kind<.5)return min(slatMin(length(q-vec3(0,.44,-.1))-.45,length(q-vec3(0,-.46,-.1))-.4,fuse),bead);
 if(kind<1.5){
  // Four square beams from the crown, out to the shoulder and down to the point.
  vec3 c=q;c.xz=spin(turn)*c.xz;vec2 g=abs(c.xz);if(g.y>g.x)g=g.yx;
  float beam=slatMin(slatSeg(vec2(g.x,c.y),vec2(0,.42),vec2(.4,.1)),slatSeg(vec2(g.x,c.y),vec2(.4,.1),vec2(0,-.66)),.12);
  float d=length(max(vec2(beam,g.y)-.03,0.))+min(max(beam,g.y)-.03,0.)-.03;
  float ends=min(length(q-vec3(0,1.12,-.5))-.55,length(q-vec3(0,-1.2,-.5))-.55);
  return min(slatMin(d,ends,fuse*.5),length(q-vec3(0,.6+bob*.5,.35))-.12);
 }
 if(kind<2.5)return min(slatMin(slatCone(q-vec3(0,-.3,-.1),.42,.1,.95),length(q-vec3(0,-.95,0))-.22,fuse),bead);
 float d=length(q-vec3(0,bob,0))-.2;
 for(int i=0;i<4;i++){float n=float(i)-1.5;vec3 c=q-vec3(0,n*.42,0);c.xy=spin(.35*sin(turn+n*1.3))*c.xy;c.yz=spin(.45)*c.yz;d=slatMin(d,slatRing(c,.52-.09*abs(n),.075),fuse*.4);}
 return d;
}
float slatMap(vec3 q){
 q/=uTotemSize;
 float d=slatFig.z<.999?slatShape(slatFig.x,q):1e3;
 if(slatFig.z>.001)d=slatFig.z<.999?mix(d,slatShape(slatFig.y,q),slatFig.z):slatShape(slatFig.y,q);
 return d*uTotemSize;
}
vec4 slatColour(vec2 p,float px){
 // Bowed slats: the cuts curve across the frame while the figure behind stays upright.
 float bow=uSlatBow*.16*p.x*p.x/max(uAspect,.6);
 float v=(p.y+bow)*uSlatCount,id=floor(v),f=v-id-.5;
 // Magnified about the slat's own centre, more toward its edges.
 vec2 s=vec2(p.x,(id+.5+f*(1.+uSlatLens*(1.+4.*f*f)*1.6))/uSlatCount-bow)*2.;
 s.x+=.5*uSlatSlip*uMotion*sin(slatPhase+id*.55);
 float across=2.*uAspect/uTotemCopies;
 if(uTotemCopies>1.)s.x=abs(mod(s.x-(mod(uTotemCopies,2.)<.5?0.:across*.5),across*2.)-across)-across*.5;
 slatFig=vec3(uTotemFigure-1.,0.,0.);
 if(uTotemFigure<.5){
  float c=mod(slatPhase/TAU*4.-uTotemSweep*.75*(.5-id/uSlatCount)+4.,4.),k=floor(c);
  slatFig=vec3(k,mod(k+1.,4.),smoothstep(.72,1.,c-k));
 }
 float z=1.7,near=1e3,edge=1e3,rise=0.,last=1e3,d=1e3;bool hit=false;
 for(int i=0;i<56;i++){
  d=slatMap(vec3(s,z));
  if(d<.0015){hit=true;break;}
  // Closest approach estimated between two steps (the soft-shadow trick), or far bands would show the step pattern.
  float y=i==0?0.:d*d/(2.*last);near=min(near,sqrt(max(d*d-y*y,0.)));
  if(d-near>rise){rise=d-near;edge=near;} // closest pass by a shape in front, and how far the ray then came clear of it
  last=d;z-=d*.85;if(z<-1.7)break;
 }
 float t,shade=1.;
 if(hit){
  vec2 e=vec2(.002,0);vec3 q=vec3(s,z);
  vec3 n=normalize(vec3(slatMap(q+e.xyy)-slatMap(q-e.xyy),slatMap(q+e.yxy)-slatMap(q-e.yxy),slatMap(q+e.yyx)-slatMap(q-e.yyx))+1e-7);
  float face=clamp(n.z,0.,1.);
  // Toward its outline the figure runs into the colour of the space beside it, so the edge melts instead of cutting.
  float inside=smoothstep(0.,.75,face);
  t=-uTotemBands*(.6*face*face+(.14*n.x+.16*n.y+.12*z+.2*s.y)*inside);
  shade=1.-uTotemRim*(1.-smoothstep(0.,.55,face)*mix(1.,smoothstep(0.,.08,edge),smoothstep(0.,.06,rise)));
 }else{t=uTotemBands*.62*near;shade=1.-uTotemRim*(1.-smoothstep(0.,.11,near));}
 vec3 c=ring6(t+slatPhase/TAU*uTotemCycle-id*uSlatShift);
 c*=mix(1.,.12,1.-shade);
 // The slat's lower edge casts a line of shade, its upper edge catches light; both fade as slats near a pixel.
 float lower=f+.5,seam=exp(-lower/max(.05,px))*uSlatSeam,seen=1.-smoothstep(.25,.6,px);
 c*=1.-.85*seam*seen;c+=c*.5*uSlatSeam*seen*exp(-(.5-f)/max(.04,px));
 return vec4(max(c,0.),hit?1.:1.-smoothstep(0.,.06,near));
}
void main(){
 vec2 p=domain(),dx=dFdx(p),dy=dFdy(p);slatPhase=uMotion>0.?uPhase:0.;
 // Two samples a pixel: the figure's own edges have no analytic width.
 float px=max(uSlatCount*(abs(dx.y)+abs(dy.y)),1e-5);vec2 o=.25*(dx+dy*.6);
 vec4 c=.5*(slatColour(p+o,px)+slatColour(p-o,px));
 outputFull(c.rgb,c.a);
}`,
fluted:/* glsl */`
// Slow phases come from the CPU (src/core/flutes.ts), frozen at Motion 0, so this body never reads uPhase; uGlassAngle is used only through sin and cos.
uniform float uGlassWindow,uGlassPitch,uGlassFlowA,uGlassFlowB,uGlassFlowMix,uGlassFlowDist,uGlassOrbit,uGlassSwayAmp,uGlassAngle,uGlassDrift,uGlassContrast,uGlassSoft,uGlassFloor;
uniform vec2 uGlassSeam;
const float GLASS_MEAN=.4,GLASS_RAMP=.15,GLASS_LOBE=${LOBE.toFixed(4)}; // LOBE in src/core/flutes.ts
float glassFbm(vec2 p){float a=.5,s=0.,k=.2+.6*uMarbleDetail;for(int i=0;i<3;i++){s+=a*smoothNoise(p);p=p*2.+vec2(17.1,9.7);a*=k;}return s*1.596/(1.+k+k*k);}
// The prototype's iterated domain warp; the orbit o stands in for its time terms.
float glassField(vec2 p,vec2 o){
 float w=2.2*uMarbleSwirl/.6;
 vec2 q=vec2(glassFbm(p+o),glassFbm(p+vec2(5.2,1.3)-o.yx));
 vec2 r=vec2(glassFbm(p+w*q+vec2(1.7,9.2)+o*1.1),glassFbm(p+w*q+vec2(8.3,2.8)-o*.8));
 return glassFbm(p+w*r);
}
// Two copies, each travelling one breath, cross-faded where the other jumps back. Mixed before the ramp with the variance kept, so the marble neither ghosts nor softens.
float glassMarble(vec2 p){
 vec2 d=vec2(cos(uFlowDirection),sin(uFlowDirection)),o=uGlassOrbit*vec2(cos(uGlassAngle),sin(uGlassAngle));
 float a=glassField(p-d*uGlassFlowDist*uGlassFlowA,o)-GLASS_MEAN,b=glassField(p-d*uGlassFlowDist*uGlassFlowB,o)-GLASS_MEAN;
 float wa=uGlassFlowMix,wb=1.-wa,x=.5*uGlassFlowDist/GLASS_LOBE,rho=exp(-x*x);
 return GLASS_MEAN+(a*wa+b*wb)/sqrt(max(wa*wa+wb*wb+2.*wa*wb*rho,1e-4));
}
vec3 glassRamp(float x){float q=fract(x)*5.,i=min(floor(q),4.);return mix(uPalette[int(i)],uPalette[int(mod(i+1.,5.))],smoothstep(0.,1.,q-i));}
vec3 glassShade(vec2 uv,float ramp,vec2 sway){
 float s=glassMarble(domainAt(uv)*1.9+sway);
 vec3 c=glassRamp((s-.5)*2.2*uMarbleSpread*.62+GLASS_RAMP+uGlassDrift+ramp);
 // The ground pools below a level that Shadow raises: about the darkest eighth of the field at .35, almost none at 0, over half at 1.
 float t=mix(.15,.5,uMarbleShadow);return mix(c,uPalette[5],1.-smoothstep(t,t+.1,s));
}
float glassLum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
// Big soft lamps drifting on whole turns of the breath, so the loop closes.
vec3 glassLamps(vec2 uv){
 vec2 p=domainAt(uv);vec3 c=uPalette[5];float crisp=.75-.6*uMarbleDetail;
 for(int i=0;i<6;i++){
  float k=float(i),h=hash21(vec2(k,2.3)),g=hash21(vec2(k,8.1)),turn=mod(k,2.)*2.-1.;
  vec2 at=vec2((k-2.5)*.36+(h-.5)*.3,(g-.5)*.62)+uGlassOrbit*vec2(1.5,1.1)*vec2(cos(turn*uGlassAngle+h*TAU),sin(turn*uGlassAngle+g*TAU));
  float r=mix(.2,.44,hash21(vec2(k,5.7))),d=length(p-at)/r;
  vec3 a=glassRamp(k*.2+uGlassDrift),b=glassRamp(k*.2+.2+uGlassDrift);
  vec3 lamp=mix(a,b,smoothstep(-.8,.8,dot(p-at,vec2(.5,.86))/r))*mix(1.15,.35,smoothstep(.1,1.,d)*(1.-uMarbleDetail*.5));
  c=mix(c,lamp,1.-smoothstep(1.-crisp,1.,d));
 }return c;
}
vec3 glassBeams(vec2 uv){
 vec2 p=domainAt(uv);vec3 c=uPalette[5];
 for(int i=0;i<5;i++){
  float k=float(i),h=hash21(vec2(k,4.3)),lean=(h-.5)*2.2+.35*sin(uGlassAngle+h*TAU);
  float x=p.x-lean*p.y-(k-2.)*.42-uGlassOrbit*1.6*sin((mod(k,2.)*2.-1.)*uGlassAngle+k*1.7);
  float w=mix(.07,.24,hash21(vec2(k,7.9))),d=abs(x)/w,soft=.75-.6*uMarbleDetail;
  vec3 b=mix(glassRamp(k*.2+uGlassDrift),glassRamp(k*.2+.2+uGlassDrift),smoothstep(-.5,.5,p.y+.3*sin(uGlassAngle+k)));
  c=mix(c,b*mix(1.2,.5,min(d,1.)),1.-smoothstep(1.-soft,1.,d));
 }return c;
}
vec3 glassBehind(vec2 uv,float ramp,vec2 sway){return uGlassScene<.5?glassShade(uv,ramp,sway):uGlassScene<1.5?glassLamps(uv+sway*.2):glassBeams(uv+sway*.2);}
// capContrast from src/core/flutes.ts.
float glassCap(float r,float b,float c){if(c>=1.||!(r+b>0.)||abs(r-b)/(r+b)<=c)return r;return r>b?b*(1.+c)/(1.-c):b*(1.-c)/(1.+c);}
// One clear rib as a cylinder lens: s runs -1 to 1 across it, and the glass bends the view harder toward its sides.
vec3 glassRib(float xs,float ys,float f,float ramp,vec2 sway,float pitchX,float seen){
 float s=f*2.-1.,curve=s*(.35+.65*s*s),reach=uFluteBend*.30*seen;
 float flat_=xs+(f-.5)*pitchX*(1.-.764*uFluteLens),split=uFluteRainbow*.05*curve*seen;
 vec3 a=glassBehind(vec2(flat_-curve*reach-split+.5,1.-ys),ramp,sway),b=a;
 if(split!=0.)b=glassBehind(vec2(flat_-curve*reach+split+.5,1.-ys),ramp,sway);
 vec3 c=vec3(a.r,mix(a.g,b.g,.5),b.b);
 // Dark where two ribs meet, a tall glint on the lit side and a thin one opposite. The Safety tier holds the depth of the shade.
 float low=max((1.-uGlassContrast)/(1.+uGlassContrast),.18),soft=.35+.65*uFluteSoft;
 c*=mix(1.,mix(low,1.08,pow(max(1.-s*s,0.),soft*.6)),seen);
 float g1=exp(-pow((s+.52)/(.10+.12*uFluteSoft),2.)),g2=exp(-pow((s-.80)/.06,2.))*.45;
 float L=max(c.r,max(c.g,c.b));
 return c+(mix(c,vec3(L),.55)*.9+uPalette[3]*.05)*(g1+g2)*uFluteHighlight*seen;
}
void main(){
 vec2 uv=sourceUV(vUv);float y=1.-uv.y,xc=uv.x-.5;
 float aa=max(fwidth(xc),1e-6),coverage=1.-smoothstep(-aa,aa,abs(xc)-uGlassWindow*.5);
 float u0=xc*uAspect/uGlassPitch,gi=floor(u0),jag=.04*uPaneJag;
 float pane=step(uGlassSeam.x+(hash21(vec2(gi,3.7))-.5)*jag,y)+step(uGlassSeam.y+(hash21(vec2(gi,9.1))-.5)*jag,y);
 if(uFluteGlass>=1.&&uPaneSplit==0.)pane=0.; // one unbroken sheet
 float ph=pane*.37*uPaneSplit,ramp=pane*.11*uPaneSplit,yOff=pane*.31*uPaneSplit;
 // Below the pixel floor the per-flute terms fade out (see the rib band below), stagger and sway included, so thin ribs melt into an even tint.
 float rib=uFluteRib,seen=smoothstep(.5*uGlassFloor,uGlassFloor,rib/max(length(vec2(dFdx(u0),dFdy(u0))),1e-6));
 float u=u0+ph,i=floor(u),f=fract(u),hj=hash21(vec2(i,pane+1.3));
 float pitchX=uGlassPitch/uAspect,mag=.764*uFluteLens;
 vec2 d=vec2(cos(uFlowDirection),sin(uFlowDirection));
 // Sway slides the glimpse inside each flute along the flow (field units); the rib edges stay put.
 vec2 sway=d*uGlassSwayAmp*sin(uGlassAngle+hj*TAU)*seen;
 float xs=(i+.5-ph)*pitchX+(f-.5)*pitchX*mag+(hj-.5)*.03*uFluteStagger*seen;
 float ys=y+(hash21(vec2(i,pane+5.))-.5)*.0375*uFluteStagger*seen+yOff;
 vec3 body=uFluteGlass>=1.?vec3(0.):glassShade(vec2(xs+.5,1.-ys),ramp,sway);
 if(uFluteGlass>=1.){outputField(glassRib(xs,ys,f,ramp,sway,pitchX,seen),coverage);return;}
 // The rib catches the field a third of a frame away (the prototype's offset), so ribs carry colour of their own.
 vec3 far=glassShade(vec2(xs+.5+.35,1.-ys),ramp+.18,sway);
 // Rib band with soft and analytic edges. Below the tier's pixel floor every per-flute term fades to its mean over a flute (the box-filtered value, as Rings does), so the ribs melt into an even tint, never shimmer and never go black.
 float soft=min(.04*(.5+2.5*uGlassSoft),.5*rib),e=max(soft,fwidth(u0)); // soft stays under half a rib, or a fat Softness on a thin Rib would leave no band
 body*=mix(.98,.92+.08*smoothstep(0.,.5,f),seen);
 // The band is a rib of width rib-soft box-filtered over the pixel (e flutes): its mean is rib-soft at every size, so a small or shrinking window never shifts the tint.
 float w=max(rib-soft,0.);vec2 ue=u+vec2(-.5,.5)*e,fe=floor(ue)*w+clamp(fract(ue)-.5*soft,0.,w);
 float band=mix(w,(fe.y-fe.x)/e,seen);
 // shortcut: .07/rib is the highlight ramp's mean for rib >= .12, approximate below; exact only matters if thin ribs show a tint step.
 float edge=mix(min(.07/rib,1.),smoothstep(rib-.12,rib-.5*soft,f),seen);
 vec3 ribc=mix(far*1.25,uPalette[0],uFluteTint);
 ribc=mix(ribc,vec3(1.),uFluteHighlight*.6*edge);
 float L=glassLum(ribc),bodyL=glassLum(body),capped=glassCap(L,bodyL,uGlassContrast);
 ribc=L>1e-5?ribc*(capped/L):vec3(capped);
 vec3 painted=mix(body,ribc,band);
 if(uFluteGlass>0.)painted=mix(painted,glassRib(xs,ys,f,ramp,sway,pitchX,seen),uFluteGlass);
 outputField(painted,coverage);
}`,
rings:/* glsl */`
// Slow phases come from the CPU (src/core/rings.ts), reduced to one turn and frozen at Motion 0, so this body never reads uPhase.
// uRingWeight and uRingContrast are parameter uniforms that the CPU hook overwrites with the drifting weight and the tier-capped contrast.
uniform float uRingCount,uRingFlowPhase,uRingDrift,uRingSpin,uRingTunnel,uRingFloor,uRingTearSteps;
uniform vec2 uRingLo,uRingCentre;
float ringNoise(vec2 p){return .55*smoothNoise(p)+.3*smoothNoise(p*2.1+7.)+.15*smoothNoise(p*4.3+3.);}
vec3 ringTint(vec3 b){
 // Palette: /.9 because demo3's Palette looks used paper .9 as full brightness.
 vec3 c=uRingColour<.5?b*uRingPaper:uRingColour<1.5?min(b.r*uPalette[0]+b.g*uPalette[1]+b.b*uPalette[2],vec3(1.))*(uRingPaper/.9):mix(uPalette[3],uPalette[4],(b.r+b.g+b.b)/3.)*uRingPaper;
 vec3 mid=vec3(uRingPaper*.5);return max(mid+(c-mid)*uRingContrast,0.);
}
void main(){
 vec2 uv=sourceUV(vUv),p=domain()-uRingCentre;
 if(uRingTear>0.){
  // The clip's streak glitch, re-dealt a whole number of times a breath (at most the tier's cap): thin rows slip sideways, a band near the top tears further, a few columns smear.
  float k=floor(uRingDrift*uRingTearSteps/TAU),band=step(.86,uv.y)*step(uv.y,.93),row=floor(uv.y*90.),col=floor(uv.x*160.);
  if(hash21(vec2(row,k))<uRingTear*.3+band)p.x+=(hash21(vec2(k,row+7.))-.5)*uRingTear*(.08+.3*band);
  if(hash21(vec2(col,k+50.))<uRingTear*.08)p.y=hash21(vec2(col,k+3.))-.5;
 }
 float angle=uPrismAngle+uRingSpin,w=uRingWeight,thr=cos(PI*w);vec2 dir=vec2(cos(angle),sin(angle)),lo=uRingLo;
 // The wobble noise travels on a circle (the breath angle), so it repeats every loop; Wobble speed is its radius.
 float wob=uRingWobble*1.6*(ringNoise(p*uRingWobbleScale+lo*.7*uRingWobbleSpeed)-.5);
 vec3 b;
 for(int i=0;i<3;i++){
  float c=float(i-1);
  vec2 d=uPrismAmount*.0042*c*dir+uPrismPatches*.0056*(vec2(ringNoise(p*1.6+float(i)*5.+lo*.5),ringNoise(p*1.6+float(i)*9.-lo*.5))-.5);
  vec2 q=p-d;float r=length(q);
  // Polygon distance: radius projected on the nearest edge normal (demo3's inverse of this drew petals).
  if(uRingFacets>2.5){float s=TAU/uRingFacets;r*=cos(mod(atan(q.y,q.x+1e-9),s)-s*.5);}
  // Each channel's rings are a little wider than the next (0.4% at Prism 1, Spread 1), so fringes grow toward the edge; never denser than the governed count.
  float n=uRingCount*(1.-.004*uPrismSpread*uPrismAmount*(1.-c));
  float phi=(uRingTunnel>.5?.18*log(max(r,1e-4)):r)*n-uRingFlowPhase+wob;
  float k=TAU*fwidth(phi)*.8*(1.+uRingEdge*4.)+.015+uRingEdge*.15;
  // Below the tier's pixel floor the rings fade to their light/dark mean, never to black; gone by half the floor.
  float period=1./max(length(vec2(dFdx(phi),dFdy(phi))),1e-6),fade=1.-smoothstep(.5*uRingFloor,uRingFloor,period);
  if(uRingTunnel>.5)fade=max(fade,1.-smoothstep(.01,.02,r));
  b[i]=mix(smoothstep(-k,k,cos(TAU*phi)-thr),w,fade);
 }
 // Coverage is ink: Field background 1 gives the exact picture, 0 leaves only ink (premultiplied, so bare paper is clear).
 float alpha=mix(1.-(b.r+b.g+b.b)/3.,1.,uBackgroundOpacity);
 gl_FragColor=vec4(ringTint(b)*alpha,alpha)*surfaceCoverage(uv);
}`,
strata:/* glsl */`
// The lit grey form Strata reads its lines from. Smooth everywhere: a step in brightness would smear along a whole ray.
// uPhase turns whole circles, so every form closes the loop.
float formEl(vec3 p,vec3 r){float k=length(p/r);return k*(k-1.)/max(length(p/(r*r)),1e-4);}
float formMix(float a,float b,float k){float q=max(k-abs(a-b),0.)/k;return min(a,b)-q*q*k*.25;}
float formCut(float a,float b,float k){return -formMix(-a,b,k);}
mat2 formYaw,formNodding;float formGap,formRope,formTwists,formStep=1.;
float formHead(vec3 p,mat2 yaw,mat2 nod){
 // The head turns and nods about the top of the neck; the shoulders stay.
 vec3 q=p-vec3(0.,-.1,-.02);q.xz=yaw*q.xz;q.yz=nod*q.yz;q+=vec3(0.,-.1,-.02);
 float x=sqrt(q.x*q.x+.0004); // mirrored, without a crease down the middle
 float d=formEl(q-vec3(0.,.19,-.025),vec3(.205,.225,.26));                    // skull
 d=formMix(d,formEl(q-vec3(0.,.035,.085),vec3(.155,.215,.165)),.11);          // face
 d=formMix(d,formEl(q-vec3(0.,-.13,.165),vec3(.062,.048,.06)),.09);           // chin
 d=formMix(d,formEl(vec3(x-.095,q.y-.035,q.z-.165),vec3(.05,.045,.045)),.08); // cheekbones
 d=formCut(d,formEl(vec3(x-.077,q.y-.1,q.z-.275),vec3(.052,.034,.05)),.05);   // sockets
 d=formMix(d,formEl(vec3(x-.075,q.y-.097,q.z-.2),vec3(.035,.026,.032)),.02);  // closed eyes
 d=formMix(d,formEl(vec3(x-.062,q.y-.152,q.z-.232),vec3(.07,.022,.026)),.075); // brow
 vec3 n=q-vec3(0.,.045,.262);n.z+=n.y*.42;
 d=formMix(d,formEl(n,vec3(.023,.085,.036)),.045);                            // bridge
 d=formMix(d,formEl(q-vec3(0.,-.012,.29),vec3(.032,.021,.034)),.03);          // tip of the nose
 d=formMix(d,formEl(q-vec3(0.,-.066,.247),vec3(.05,.015,.024)),.036);        // lips
 d=formMix(d,formEl(q-vec3(0.,-.09,.24),vec3(.042,.017,.024)),.03);
 d=formMix(d,formEl(vec3(x-.205,q.y-.06,q.z+.02),vec3(.017,.055,.034)),.025); // ears
 float neck=length(p.xz-vec2(0.,-.035-.05*p.y))-.098-.05*smoothstep(-.16,-.36,p.y);
 neck=max(neck,p.y);d=formMix(d,neck,.075);
 return formMix(d,formEl(vec3(p.x,p.y+.59,p.z+.05),vec3(.47,.23,.19)),.13);   // shoulders
}
float formMap(vec3 p){
 if(uFormKind<2.5)return formHead(p,formYaw,formNodding);
 if(uFormKind<3.5){
  // Two figures, mirrored, facing each other across the gap.
  vec3 q=vec3(abs(p.x)-formGap,p.yz);
  return formHead(q,formYaw,formNodding);
 }
 p.yz=formNodding*p.yz;p.xz=formYaw*p.xz;
 float round_=length(p.xy),a=atan(p.y,p.x)*formTwists*.5,slant=formTwists*.5*.105;
 vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*vec2(round_-.29,p.z);
 // Turning round the axis swings the slice past quickly close in, so steps shorten there.
 float hurry=formTwists*.5*length(q)/max(round_,.02);formStep=.9/sqrt(1.+hurry*hurry);
 float strand=.29+sign(q.x)*.105*cos(a);q.x=abs(q.x)-.105;
 // The rope crosses this slice at a slant; undo that, so it stays round.
 q.y*=strand/sqrt(strand*strand+slant*slant);
 return length(q)-formRope;
}
float formLit(vec3 n,float rim){
 float angle=radians(uFormLight);
 float l=max(dot(n,normalize(vec3(cos(angle)*.85,sin(angle)*.85,.5))),0.);
 return .05+.8*pow(l,1.35)+.62*uFormRim*pow(1.-clamp(n.z,0.,1.),2.4)*rim;
}
float formGrain(vec2 q){return ((smoothNoise(q)+.5*smoothNoise(q*2.3+9.))/1.5-.5)*uFormDetail;}
float formHeight(vec2 q){
 vec2 wind=vec2(cos(uPhase),sin(uPhase))*uMotion*.34,back=vec2(sin(uPhase+1.3),cos(uPhase+1.3))*uMotion*.24;
 float a=smoothNoise(q*.9+wind+uSeed*.0001),b=smoothNoise(q*1.1+vec2(5.2,1.3)-back);
 vec2 w=q+uFormFold*2.3*(vec2(a,b)-.5);
 float ridge=smoothNoise(w*vec2(1.15,2.3)+back+3.7);
 return ridge+.32*smoothNoise(w*vec2(2.3,4.1)-wind+17.)+.09*uFormDetail*smoothNoise(w*11.);
}
void main(){
 vec2 uv=sourceUV(vUv),p=domainAt(uv);float v=0.;
 if(uFormKind<.5){
  vec2 q=p*1.35,e=vec2(.012,0.);
  vec2 g=vec2(formHeight(q+e)-formHeight(q-e),formHeight(q+e.yx)-formHeight(q-e.yx))/(2.*e.x);
  v=formLit(normalize(vec3(-g*.95,1.)),1.);
 }else if(uFormKind<1.5){
  float s=0.,size=0.;vec2 g=vec2(0.);
  for(int i=0;i<6;i++){
   float k=float(i);if(k>=uFormCount)break;
   vec2 h=hash22(vec2(k,3.)),at=vec2(cos(uPhase*(mod(k,2.)*2.-1.)+h.x*TAU),sin(uPhase+h.y*TAU))*.3*uMotion;
   at+=vec2(((k+.5)/uFormCount-.5)*2.,h.y-.5)*vec2(.78,.5)*uFormSpread;
   float r=mix(.06,.2,uFormBulk)*(.72+.56*h.x);vec2 d=p-at;float dd=max(dot(d,d),1e-6);
   s+=r*r/dd;size+=r*r*r/dd;g+=d*r*r/(dd*dd);
  }
  // One body alone is an exact hemisphere; where two meet they pour into each other without a crease.
  float edge=clamp(fwidth(s),1e-4,.5);
  vec2 lean=g/(s*s)*size/s;float z=sqrt(max(1.-dot(lean,lean),0.));vec3 n=normalize(vec3(lean,max(z,.02)));
  v=smoothstep(1.-edge*.5,1.+edge,s)*(formLit(n,1.)+.25*formGrain(p*22.)*z);
 }else{
  float swing=uPhase,turn=uFormTurn*1.75,nod=uFormNod*.75;
  if(uFormKind>3.5){turn=uFormTurn*PI+uMotion*1.1*sin(swing);nod=uFormNod*PI*.5+uMotion*.75*cos(swing);formTwists=uFormCount;formRope=mix(.028,.1,uFormBulk);}
  else if(uFormKind>2.5){
   // The gap is measured between the two noses.
   turn=-PI*.5+.12-uFormTurn*.9+uMotion*.16*sin(swing);nod+=uMotion*.1*sin(swing+1.2);formGap=.33+.42*uFormSpread+uMotion*.035*cos(swing);
  }else{turn+=uMotion*.95*sin(swing);nod+=uMotion*.16*sin(2.*swing+.6);}
  formYaw=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));formNodding=mat2(cos(nod),sin(nod),-sin(nod),cos(nod));
  vec2 c=uFormKind>3.5?p:p*1.06+vec2(0.,-.045);
  float px=max(length(vec2(length(dFdx(c)),length(dFdy(c))))*.7,1e-5),far=uFormKind>3.5?.52:.45;
  // Nothing outside these bounds, so most of a wide frame costs nothing.
  bool near=uFormKind>3.5?length(c)<.29+.105+.1+.02:uFormKind>2.5?abs(c.x)<formGap+.5:abs(c.x)<.5;
  if(near){
   vec3 at=vec3(c,far);float t=0.,best=1e3,bestAt=0.;
   for(int i=0;i<96;i++){
    if(i>=56&&uFormKind<3.5)break;
    float d=formMap(at-vec3(0.,0.,t));
    if(d<best){best=d;bestAt=t;}
    if(d<.0006||t>far*2.)break;t+=d*formStep;
   }
   float cover=1.-smoothstep(px*.25,px*1.25,best);
   if(cover>0.){
    vec3 q=at-vec3(0.,0.,bestAt);float e=max(.0016,px);vec2 k=vec2(1.,-1.);
    vec3 n=normalize(k.xyy*formMap(q+k.xyy*e)+k.yyx*formMap(q+k.yyx*e)+k.yxy*formMap(q+k.yxy*e)+k.xxx*formMap(q+k.xxx*e));
    // Mirrored figures are lit as mirror images, so both faces catch the light between them.
    if(uFormKind>2.5&&uFormKind<3.5&&c.x<0.)n.x=-n.x;
    v=cover*(formLit(n,1.)+.22*formGrain(q.xy*26.+q.z*9.));
   }
  }
 }
 v=clamp(v,0.,1.);
 float surface=surfaceCoverage(uv);
 // Strata reads brightness as the eye does, so the form is shaded in those terms and stored linear.
 gl_FragColor=vec4(vec3(pow(v,2.2))*surface,surface);
}`,
glitchtunnel:/* glsl */`
${cutTexturesGLSL}
// Feedback Glitch: the fresh picture stamped into a box each frame. The
// renderer's feedback pass zooms the previous frame outward around it and
// corrupts it, so old pictures become the glitching rings of the tunnel.
float roundBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec4 stamp(float m,vec2 p,vec4 r,float k){
 vec2 q=p*2.;
 if(m<.5){float n=smoothNoise(p*8.)*.5+smoothNoise(p*24.)*.3+smoothNoise(p*90.)*.2;return vec4(vec3(.35+n*.5),1.);}
 if(m<1.5)return vec4(mix(uPalette[5],uPalette[1],step(.5,fract((p.x+p.y)*14.))),1.);
 if(m<2.5)return vec4(p.y>.5?mix(uPalette[5],uPalette[0],step(p.y,fract(p.x*3.))):uPalette[5],1.);
 if(m<3.5){float t=hash21(floor(p*60.)+floor(uPhase*60.));return vec4(vec3(t),1.);}
 if(m<4.5)return rock(q,r);
 if(m<5.5)return gravel(q,r);
 vec4 t=m<6.5?bits(q,r,k):m<7.5?stripes(q,r,k):m<8.5?zigzag(q,r):blocks(q,r,k);
 return vec4(mix(uPalette[5],t.rgb,t.a),1.);
}
void main(){
 vec2 c=(sourceUV(vUv)-.5)*vec2(uAspect,1.)-vec2(uVanishX,uVanishY);
 float reach=uBoxSize*.5,aa=1.5/uResolution.y;
 float d=roundBox(c,vec2(reach),uBoxRound*reach);
 // The picture switches on a loop-exact schedule; Source 0 picks at random.
 float n=max(uSwitches,1.),f=fract(uPhase/TAU)*n,k=floor(f+1e-4);
 if(k>=n||uMotion<=0.)k=0.;
 vec4 r=vec4(cutRand(k,1.),cutRand(k,2.),cutRand(k,3.),cutRand(k,4.));
 // Source 0 shuffles the four classic pictures, 1 shuffles all ten.
 float m=uSource>1.5?uSource-2.:uSource>.5?floor(cutRand(k,9.)*10.):floor(cutRand(k,9.)*4.);
 float a=cutRand(k,6.)*TAU;
 vec2 p=spin(uRotation)*(c/max(uBoxSize,.01))*(uScale/2.4)+.5+vec2(cos(a),sin(a))*fract(f)*uMotion*.3;
 vec3 picture=stamp(m,p,r,k).rgb;
 float inside=1.-smoothstep(-aa,aa,d);
 // A thin flickering rim of static, then an optional dark rule beyond it.
 float rimW=uRim*.006,ruleW=uEdge*.006;
 float rim=uRim>0.?smoothstep(-aa,aa,d)*(1.-smoothstep(rimW-aa,rimW+aa,d)):0.;
 float rule=uEdge>0.?smoothstep(rimW-aa,rimW+aa,d)*(1.-smoothstep(rimW+ruleW-aa,rimW+ruleW+aa,d)):0.;
 float flick=hash21(vec2(floor(uPhase*95.),floor(vUv.x*80.)));
 vec3 rimColour=mix(vec3(flick),pick(flick*3.1),.35);
 vec3 rgb=picture*inside+rimColour*rim;
 float alpha=max(inside,max(rim,rule));
 float surface=surfaceCoverage(sourceUV(vUv));
 gl_FragColor=vec4(rgb,alpha)*surface;
}`,
texturecuts:/* glsl */`
${cutTexturesGLSL}
void main(){
 vec2 p=domain();
 float n=max(uCuts,1.),f=fract(uPhase/TAU)*n,k=floor(f+1e-4);
 if(k>=n||uMotion<=0.)k=0.;
 vec4 r=vec4(cutRand(k,1.),cutRand(k,2.),cutRand(k,3.),cutRand(k,4.));
 float pick0=cutRand(k,5.);
 float g=uTextureSet<.5?floor(pick0*6.):uTextureSet<1.5?floor(pick0*2.):2.+floor(pick0*4.);
 // A slow pan inside each cut; the cut hides the jump back.
 float a=cutRand(k,6.)*TAU;
 p+=vec2(cos(a),sin(a))*fract(f)*uMotion*.6+r.yz*7.;
 vec4 t=g<.5?rock(p,r):g<1.5?gravel(p,r):g<2.5?bits(p,r,k):g<3.5?stripes(p,r,k):g<4.5?zigzag(p,r):blocks(p,r,k);
 // Stone has no empty pixels; as an overlay its darkest cracks and gaps open up.
 if(g<1.5)t.a=mix(smoothstep(.12,.4,dot(t.rgb,vec3(.2126,.7152,.0722))),1.,uBackgroundOpacity);
 outputField(t.rgb,t.a);
}`,
livingink:/* glsl */`
${timingGLSL}
void main(){
 vec2 p=domain(),q=p+uFlow*.28*vec2(sin(p.y*1.4+orbit().x),cos(p.x*1.1+orbit().y));
 q+=orbit()*.13;vec2 uv=q*.36+.5;
 if(uInkMode>.5&&uInkMode<1.5){vec2 aligned=spin(uFlowDirection)*q;
  // Travel advances one whole pattern period per loop. With timing on, each
  // region of the frame runs its own clock, so pulses of flow cross the field.
  float clock=uDelaySpread>0.||uPause>0.?stagedTime(uPhase,delayOrder((sourceUV(vUv)-.5)*vec2(uAspect,1.),uAspect)):uPhase;
  uv=aligned*.36+.5+vec2(clock/TAU,0.);}
 if(uInkMode>1.5)uv=(sourceUV(vUv)-.5)*vec2(uAspect,1.)*uScale/4.8+.5;
 vec4 f=textureGrad(uPatternTexture,uv,dFdx(uv),dFdy(uv));
 if(uInkMode>1.5)f.g=mix(f.g,f.b,uPigmentCarry);
 if(uInkMode>.5&&uInkMode<1.5&&uMotion<1.){vec2 base=q*.36+.5;f=mix(textureGrad(uPatternTexture,base,dFdx(base),dFdy(base)),f,uMotion);}
 float h=f.g;float aa=max(fwidth(h),.005)+uEdgeSoftness*.08;float edge=mix(.32,.08,(uPigment-.15)/.7);
 float cover=smoothstep(edge-aa,edge+aa,h);
 if(uInkMode>1.5){cover=mix(cover,1.-exp(-f.b*(1.+uPigment*5.)),uPigmentCarry);float border=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));cover*=smoothstep(0.,.08,border);}
 float ridge=exp(-pow((h-edge)/.09,2.));
 vec3 n=fieldNormal(p,h*uRelief*.23);
 vec3 base=mix(uPalette[0],uPalette[1],h*.6);
 if(uInkMode>1.5&&uAgeColour>0.){float age=smoothstep(.05,.85,f.b);base=mix(base,age<.5?mix(uPalette[2],uPalette[0],age*2.):mix(uPalette[0],uPalette[4],age*2.-1.),uAgeColour);}
 vec3 color=coat(base,n,uLightAngle,uRoughness,.12);
 color=mix(color,uPalette[3],ridge*uEdgeInk);outputField(color,cover);
}`,
relief:/* glsl */`
${timingGLSL}
void main(){
 if(uReliefMode>.5){outputField(vec3(0.),0.);return;}
 vec2 p=domain(),q=p*uColumns;
 q.x+=mod(floor(q.y),2.)*uStagger*.5;vec2 id=floor(q),f=fract(q)-.5;
 float angle=uAxis<.5?0.:uAxis<1.5?PI*.5:PI*.25;
 vec2 local=spin(angle)*f;
 float clock=uPhase;
 if(uDelaySpread>0.||uPause>0.){vec2 cell=(id+.5)/uColumns;cell.x*=uStretch;vec2 frame=spin(-uRotation)*cell/uScale;clock=stagedTime(uPhase,delayOrder(frame,uAspect));}
 float wave=.5+.5*sin(dot(id,vec2(.23,.17))*uWaveCount+clock+uPhaseSpread*hash21(id)*TAU)*uMotion;
 float opening=uOpening*(.2+.8*wave);float hinge=opening*1.15;
 float projected=max(.2,cos(hinge));
 vec2 plate=vec2((local.x-uHingeBias*.18)/projected+uHingeBias*.18,local.y);
 float box=max(abs(plate.x),abs(plate.y));
 if(uRoundness>0.){float radius=uRoundness*.2;vec2 corner=max(abs(plate)-(.5-uGap*.5-radius),0.);box=length(corner)+min(max(abs(plate.x),abs(plate.y))-(.5-uGap*.5-radius),0.)+(.5-uGap*.5-radius);}float aa=max(fwidth(box),.001);
 float cover=1.-smoothstep(.5-uGap*.5-aa,.5-uGap*.5+aa,box);
 float rim=1.-smoothstep(.5-uGap*.5-uBevel,.5-uGap*.5,box);
 float h=(plate.x+.5)*sin(hinge)*uDepth*.1+rim*uDepth*.018;
 vec3 n=fieldNormal(p,h);vec3 base=mix(uPalette[0],uPalette[2],.18+.34*smoothNoise(id*.2+uSeed*.01));
 vec3 color=coat(base,n,uLightAngle,uRoughness,.2);
 color*=1.-uShadow*(1.-rim)*.4;
 outputField(color,cover);
}`,
resonance:/* glsl */`
// The first five palette colours as a closed ring; the sixth stays the background.
vec3 ring5(float t){float q=fract(t)*5.,i=min(floor(q),4.);return mix(uPalette[int(i)],uPalette[int(mod(i+1.,5.))],smoothstep(0.,1.,q-i));}
float chladni(vec2 q,float modeA,float modeB0,float blend){
 float x=q.x*PI,y=q.y*PI;
 float modeB=modeB0+(abs(modeA-modeB0)<.5?1.:0.);
 float even=uFigureSym>.5?1.:-1.;
 float a=cos(modeA*x)*cos(modeB*y)+even*cos(modeB*x)*cos(modeA*y);
 float other=modeB+1.;if(abs(other-modeA)<.5)other+=1.;
 float b=sin(modeA*x)*sin(other*y)+even*sin(other*x)*sin(modeA*y);
 float field=mix(a,b,blend);
 if(uRadialMix>0.){float angle=atan(q.y,q.x+1e-10),radius=length(q);float radial=cos(modeA*angle)*sin(modeB*radius*PI);field=mix(field,radial,uRadialMix);}
 if(uHarmonic>0.)field+=uHarmonic*.35*sin((modeA+modeB)*x*.5)*sin((modeB+2.)*y);
 return field;
}
float chladniScore(vec2 q){
 if(uSequence>.5&&uMotion>0.){
  // Mode score: the plate holds one figure, then the sand snaps into the next
  // mode, and so on, returning to the first figure as the loop closes.
  float n=uSequence+1.,f=fract(uPhase/TAU)*n,k=floor(f);
  float snap=smoothstep(1.-.45*uSnap,1.,fract(f));
  float kNext=mod(k+1.,n);
  return mix(chladni(q,uModeA+k,uModeB+k,uModalBlend),chladni(q,uModeA+kNext,uModeB+kNext,uModalBlend),snap);
 }
 return chladni(q,uModeA,uModeB,clamp(uModalBlend+sin(uPhase)*uMotion*.2,0.,1.));
}
// How much sand rests where the plate moves this much.
float sandAt(float level){float w=level/max(uBandWidth*1.6,.004);return exp(-w*w)+uSandScatter*.3*exp(-level*(9.-6.*uSandScatter));}
vec3 litSand(vec2 q,float field){
 float level=abs(field),r=length(q);
 vec3 light=vec3(0.);
 float turn=uMotion>0.?uPhase/TAU:0.,travel=uSandCycle*turn;
 vec3 near=ring5(r*.42-travel),far=ring5(r*.42-travel+.4);
 // The vibrating plate: each side of the wave glows in its own colour.
 float swell=smoothstep(.05,1.25,level);
 light+=mix(near,far,step(0.,field))*swell*swell*swell*uPlateGlow*.95;
 if(uPlateRipple>0.){
  float turns=level*uPlateRipple*1.5-2.*turn,w=fwidth(level)*uPlateRipple*1.5;
  float line=1.-smoothstep(.05+w*.5,.05+w*1.5,abs(fract(turns)-.5));
  light+=ring5(level*.6+travel)*line*swell*(.25+.6*uPlateGlow)*(1.-smoothstep(.3,.9,w));
 }
 // Three sizes of grain, each on its own turned grid so no grid shows; a grain stays inside its cell and jumps with the plate.
 float rest=sandAt(level);
 for(int i=0;i<3;i++){
  float k=float(i),size=uGrainSize*(.7+.45*k);
  vec2 g=spin(.5+k*1.1)*q*size+k*17.3,cell=floor(g),h=hash22(cell);
  float hop=hash21(cell+3.7),jump=min(level*1.4,1.)*uMotion;
  vec2 at=.5+(h-.5)*.36+.1*jump*vec2(sin(uPhase*(6.+floor(hop*7.))+h.x*TAU),cos(uPhase*(5.+floor(h.y*8.))+hop*TAU));
  float radius=.13+.09*h.y,d=length(g-cell-at),w=fwidth(g.x)+fwidth(g.y);
  float dotCover=(1.-smoothstep(radius-w*.6,radius+w*.6,d));
  float there=smoothstep(hop-.06,hop+.06,rest*1.15);
  float fine=smoothstep(.45,1.3,w);
  float amount=mix(dotCover*there*(.55+.9*h.x),rest*.3,fine);
  light+=mix(near,mix(far,vec3(1.),.75),clamp(rest*rest*.8*(.4+h.x),0.,1.))*amount*1.15;
 }
 // A soft bloom under the heaps, so lines read from the back of a room.
 return light+near*exp(-level*level/(uBandWidth*uBandWidth*8.+.003))*.34;
}
void main(){
 vec2 p=domain(),q=p*.75+orbit()*.035;
 float field=chladniScore(q);
 float aa=max(fwidth(field),.0005)+uNodalSoftness*.12;
 float cover=1.-smoothstep(uBandWidth-aa,uBandWidth+aa,abs(field));
 vec2 grainUV=q*uGrainSize;float grain=hash21(floor(grainUV));
 float grainFilter=smoothstep(.35,1.5,max(length(dFdx(grainUV)),length(dFdy(grainUV))));
 float grainValue=mix(.55+grain*.45,.775,grainFilter);
 vec3 n=fieldNormal(p,field*uRelief*.018);
 vec3 color=coat(colour(.08+.22*abs(field)),n,uLightAngle,uRoughness,.15);
 color*=mix(1.,grainValue,uGrains);
 if(uFill>0.){
  // Flat fills: the plate between nodal lines takes two palette colours by the
  // sign of the vibration, and the sand lines are drawn over it in a third.
  float side=smoothstep(-aa,aa,field);
  vec3 plate=mix(uPalette[1],uPalette[3],side);
  color=mix(plate,color,cover);cover=mix(cover,1.,uFill*uBackgroundOpacity);
 }
 if(uSandGlow>0.){
  vec3 light=litSand(q,field);float lit=clamp(max(light.r,max(light.g,light.b)),0.,1.);
  color=mix(color,light/max(lit,1e-3),uSandGlow);cover=mix(cover,lit,uSandGlow);
 }
 outputField(color,cover);
}`,
};
export function instrumentFragment(kind:InstrumentKind):string{
 const uniforms=INSTRUMENT_PARAMETERS[kind].filter(d=>!['saturation','hue','exposure','cycles'].includes(d.key)).map(d=>`uniform float u${d.key[0].toUpperCase()+d.key.slice(1)};`).join('\n');
 return common.replace('const float PI=',uniforms+'\nconst float PI=')+bodies[kind];
}
