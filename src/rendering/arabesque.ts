import { lightOutGLSL } from './light-out';

/** Arabesque: one mirrored drawing repeated over the wall. A height map is cut at a level that sweeps, so it grows from dots to lace and sinks away. */
export const arabesqueGLSL = lightOutGLSL + /* glsl */`
float laceTime;
float laceNoise(vec2 s,float seed){
 vec2 o=vec2(seed*17.3,seed*5.9)+uLaceMorph*.7*vec2(cos(TAU*laceTime+seed),sin(TAU*laceTime+seed));
 float n=smoothNoise(s*5.+o)*.62+smoothNoise(s*11.+o*1.7+3.)*.38*uLaceDetail*1.6;
 return n/(.62+.38*uLaceDetail*1.6);
}
// Mirrors with slightly rounded folds: a sharp one would make the line width jump where two drawings meet.
float laceAbs(float x){return sqrt(x*x+.0002);}
float laceFold(float t,float A){return A*.25*(1.-.6366198*asin(.985*cos(TAU*t/A)));}
float laceMax(float a,float b){return .5*(a+b+sqrt((a-b)*(a-b)+.003));}
// Height of the drawing at g (one tile is 1 wide): a flower on each centre, a smaller one on each corner, lace between.
vec2 laceOut;
float laceHeight(vec2 g,float seed){
 vec2 d,q,corner;float grid=floor(uLaceGrid+.5);
 if(grid<.5){d=fract(g+.5)-.5;q=vec2(laceAbs(d.x),laceAbs(d.y));q=.5*(q.x+q.y+vec2(1.,-1.)*laceAbs(q.x-q.y));corner=vec2(.5);}
 else{
  const vec2 S=vec2(1.,1.7320508);vec2 a=(fract(g/S+.5)-.5)*S,b=(fract(g/S)-.5)*S;d=dot(a,a)<dot(b,b)?a:b;
  float A=PI/3.,t=laceFold(atan(d.y,d.x),A);q=length(d)*vec2(cos(t),sin(t));corner=vec2(.5,.28867513);
 }
 laceOut=d;float r=length(d),n=max(3.,floor(uLacePetals+.5)),A=TAU/n,t=laceFold(atan(d.y,d.x),A);
 vec2 petal=r*vec2(cos(t),sin(t));vec2 k=q-corner;float rk=length(k);
 float own=1.-smoothstep(.24,.47,r),h=mix(laceNoise(q,seed),laceNoise(petal*1.15+.7,seed+3.),own);
 float reach=length(corner);
 float rise=laceMax(1.-r/reach,.62*(1.-rk/(reach*.62)));
 // Rings of beads and a scalloped rim give every flower a made edge.
 float bead=.5+.5*cos(TAU*r*(5.+4.*hash21(vec2(seed,8.))));
 return rise*.62+h*.62+bead*.1*own;
}
void main(){
 vec2 p=domain();laceTime=uMotion>0.?uPhase/TAU:0.;
 float n=floor(uLaceGrows+.5),u=n>0.?n*laceTime-uLaceSpread*length(p)*.55:.5,f=fract(u),turn=n>0.?mod(floor(u),n):0.,seed=turn+1.+hash21(vec2(3.));
 // Up slowly, a rest when it is whole, down. The drawing is swapped only while nothing shows.
 float rise=min(f/.5,1.),fall=clamp((1.-f)/.3,0.,1.),level=n>0.?(1.-(1.-rise)*(1.-rise))*(1.-(1.-fall)*(1.-fall)):1.,here=smoothstep(.03,.16,level);level*=uLaceAmount;
 float tilt=TAU*uLaceTurn*laceTime;vec2 g=spin(tilt)*p*uLaceSize*exp(uLaceZoom*(.5-f));
 float px=max(length(dFdx(p)),length(dFdy(p)))*uLaceSize*1.4;
 if(here<=0.||level<.004){outputLight(vec3(0.));return;}
 float h=laceHeight(g,seed);vec2 away=laceOut/max(length(laceOut),1e-3);vec2 E=vec2(clamp(px*.35,.0003,.004),0.);
 // The steeper side counts: across a mirror line the two sides would cancel and leave a visible seam.
 vec4 side=vec4(laceHeight(g+E.xy,seed)-h,h-laceHeight(g-E.xy,seed),laceHeight(g+E.yx,seed)-h,h-laceHeight(g-E.yx,seed))/E.x;
 vec2 slope=vec2(abs(side.x)>abs(side.y)?side.x:side.y,abs(side.z)>abs(side.w)?side.z:side.w);
 float cut=mix(1.22,.2,level),depth=h-cut,steep=max(length(slope),.7),dist=depth/steep;
 float inside=smoothstep(-px*.6,px*.6,dist),wide=.003+.022*uLaceLine*uLaceLine,w=max(wide,px*.75);
 float line=exp(-dist*dist/(w*w))*min(wide/w*1.3,1.);
 // A second, finer line inside the first.
 float d2=dist-wide*3.4-.008,line2=exp(-d2*d2/(w*w*.4))*min(wide/w,1.)*.6*inside;
 float shift=uLaceHues*(turn*.4+(h-.6)*.1)-uLaceCycle*laceTime;
 vec3 body=hue5(shift),rim=hue5(shift+.2);
 // The fill is lit from the middle of each flower, so the light keeps the drawing's own symmetry.
 float shade=.5-.5*dot(slope/steep,away),hollow=n>0.?1.-uLaceHollow*smoothstep(.5,.8,f):1.-uLaceHollow;
 float veins=.5+.5*cos(TAU*h*(9.+13.*uLaceDetail)),fine=1.-smoothstep(.2,.7,px*steep*(9.+13.*uLaceDetail));
 veins=mix(1.,mix(.6,.25+veins*.9,fine),uLaceVein);
 vec3 l=body*inside*uLaceFill*hollow*(.22+1.35*shade*shade)*veins*mix(1.25,.4,smoothstep(0.,.45,depth));
 l+=rim*(line*2.4+line2)+rim*exp(-abs(depth)*24.)*.22*uLaceGlow;
 // Fine drawn lines at even heights fill the body with filigree.
 float N=4.+6.*uLaceDetail,wire=(.5-abs(fract(depth*N)-.5))/(N*steep),ww=max(wide*.45,px*.6);
 l+=rim*exp(-wire*wire/(ww*ww))*min(wide*.45/ww,1.)*inside*step(.5/N,depth)*uLaceVein*1.1*(1.-smoothstep(.25,.6,px*steep*N));
 outputLight(l*uLaceLight*here);
}`;
