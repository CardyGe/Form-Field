import { lightOutGLSL } from './light-out';
import { tileMapGLSL } from './tile-map';

/** Arabesque: one mirrored drawing repeated over the wall. A height map is cut at a level that sweeps, so it grows from dots to lace and sinks away. */
export const arabesqueGLSL = lightOutGLSL + tileMapGLSL + /* glsl */`
float laceTime;
float laceNoise(vec2 s,float seed){
 vec2 o=vec2(seed*17.3,seed*5.9)+uLaceVary*vec2(.31,.23)+uLaceMorph*.7*vec2(cos(TAU*laceTime+seed),sin(TAU*laceTime+seed));
 float n=smoothNoise(s*5.+o)*.62+smoothNoise(s*11.+o*1.7+3.)*.38*uLaceDetail*1.6;
 return n/(.62+.38*uLaceDetail*1.6);
}
// Mirrors with slightly rounded folds: a sharp one would make the line width jump where two drawings meet.
bool laceHex(){return floor(uLaceGrid+.5)==1.;}
float laceAbs(float x){return sqrt(x*x+.0002);}
float laceFold(float t,float A){return A*.25*(1.-.6366198*asin(.985*cos(TAU*t/A)));}
float laceMax(float a,float b){return .5*(a+b+sqrt((a-b)*(a-b)+.003));}
// A number of the drawing's own, from 0 to 1. Vary slides them all, each at its own pace, so one drawing melts into the next.
float laceOwn(float seed,float k){return .5+.5*sin(seed*4.7+k*2.4+uLaceVary*(.5+.19*k)+uLaceMorph*.8*sin(TAU*laceTime+seed+k));}
// One wedge of the drawing, from 0 to 1: v.x runs out from the middle, v.y away from the fold, half_ is half the wedge.
float laceDraw(vec2 v,float half_,float seed,int form){
 float r=length(v),a=laceOwn(seed,1.),b=laceOwn(seed,2.),c=laceOwn(seed,3.);
 if(form==2){ // scrolls: two tendrils that curl, and meet their mirror as a pair of horns
  float h=.12;
  for(int i=0;i<2;i++){float k=float(i);vec2 e=v-vec2(mix(.17,.25,a)+k*mix(.2,.26,b),mix(.05,.11,c)+k*.04);float R=length(e),wide=.085+.03*k;
   float curl=.5+.5*cos(atan(e.y,e.x)*(1.-2.*k)-TAU*R*mix(7.,11.,uLaceDetail)+TAU*b);h=max(h,mix(1.,curl,smoothstep(.012,.035,R))*exp(-R*R/(wide*wide)*.55));}
  // The stem they grow from.
  float stem=v.y-.02-.03*sin(r*TAU*2.+a*TAU);return max(h,.8*exp(-stem*stem*2600.));
 }
 if(form==3){ // stars: straps that cross at even spacing
  float lean=mix(.3,1.15,a),f=mix(1.8,3.2,b)*mix(.8,1.5,uLaceDetail);vec2 d=vec2(cos(lean),sin(lean));
  float x=cos(TAU*(dot(v,d)*f+c)),y=cos(TAU*(dot(v,vec2(d.x,-d.y))*f+c));return .5+.5*laceMax(x,y*.8);
 }
 if(form==4){ // leaves: one on the fold with ribs, a smaller one between
  float at=r*mix(1.5,2.1,a),leaf=v.y-mix(.07,.13,b)*sin(PI*clamp(at,0.,1.)),rib=.5+.5*cos(TAU*(v.x-v.y*mix(1.,2.2,c))*mix(6.,14.,uLaceDetail));
  float t=half_-atan(v.y,v.x),side=r*sin(max(t,0.))-.055*sin(PI*clamp((r-.18)*3.4,0.,1.));
  return max((.74+.26*rib)*smoothstep(.02,-.03,leaf),(.55+.3*rib)*smoothstep(.015,-.02,side))+.1*smoothstep(.12,.0,leaf);
 }
 if(form==5){ // arches: rows of pointed arches with scalloped edges
  float y=clamp(atan(v.y,v.x)/half_,0.,1.),x=r*mix(3.2,4.8,a)*mix(.8,1.25,uLaceDetail)+mix(.35,.75,b)*pow(y+.001,1.3)-.12*abs(sin(y*PI*(2.+floor(c*2.99))));
  return .5+.5*cos(TAU*(x+c));
 }
 if(form==6){ // lotus: rows of pointed petals, each row between the last
  float h=0.,t=atan(v.y,v.x);for(int i=0;i<4;i++){float k=float(i),tt=mod(k,2.)<.5?t:max(half_-t,0.),mid=.09+k*mix(.11,.15,a);vec2 e=r*vec2(cos(tt),sin(tt))-vec2(mid,0.);
   float d=length(vec2(e.x/(.1+.02*k),abs(e.y)/((.028+.028*k)*mix(.8,1.3,b))+.35*smoothstep(-.02,.12,e.x)));h=max(h,1.-d*.62);}
  return clamp(h,0.,1.);
 }
 return laceNoise(v,seed);
}
// Height of the drawing at g (one tile is 1 wide): a flower on each centre, a smaller one on each corner, lace between.
vec2 laceOut;
float laceHeight(vec2 g,float seed,int form){
 vec2 d,q,corner;bool hex=laceHex();
 if(!hex){d=fract(g+.5)-.5;q=vec2(laceAbs(d.x),laceAbs(d.y));q=.5*(q.x+q.y+vec2(1.,-1.)*laceAbs(q.x-q.y));corner=vec2(.5);}
 else{
  const vec2 S=vec2(1.,1.7320508);vec2 a=(fract(g/S+.5)-.5)*S,b=(fract(g/S)-.5)*S;d=dot(a,a)<dot(b,b)?a:b;
  float A=PI/3.,t=laceFold(atan(d.y,d.x),A);q=length(d)*vec2(cos(t),sin(t));corner=vec2(.5,.28867513);
 }
 laceOut=d;float r=length(d),n=max(3.,floor(uLacePetals+.5)),A=TAU/n,t=laceFold(atan(d.y,d.x),A);
 vec2 petal=r*vec2(cos(t),sin(t));vec2 k=q-corner;float rk=length(k);
 float own=1.-smoothstep(.24,.47,r),h=0.;
 if(form>1){if(own<1.)h=laceDraw(q,hex?PI/6.:PI/4.,seed,form);if(own>0.)h=mix(h,laceDraw(petal,A*.5,seed+3.,form),own);}
 else{if(own<1.)h=laceNoise(q,seed);if(own>0.)h=mix(h,laceNoise(petal*1.15+.7,seed+3.),own);}
 float reach=length(corner);
 float rise=laceMax(1.-r/reach,.62*(1.-rk/(reach*.62)));
 // The other drawings have edges of their own, and need more say than the hill they stand on.
 if(form>1)return rise*.5+h*.72;
 // Rings of beads and a scalloped rim give every flower a made edge.
 float bead=.5+.5*cos(TAU*r*(5.+4.*hash21(vec2(seed,8.))));
 return rise*.62+h*.62+bead*.1*own;
}
vec2 laceSoft(vec2 p){return sqrt(p*p+.004);}
// Whole tiles per loop, up the wall or into the dome.
vec2 laceTrip(){float t=uLaceTravel*laceTime;return laceHex()?vec2(0.,1.7320508*t):floor(uLaceGrid+.5)==2.?vec2(t):vec2(0.,t);}
// Lays the wall out: g in tiles, and a pixel's width there. The domes keep every angle, so the drawing is never squashed.
vec3 laceMap(vec2 q,float px){
 int k=int(uLaceGrid+.5);
 if(k==2)return vec3(vec2(q.x*1.28-q.y*.78,q.x*1.28+q.y*.78)*.7071*uLaceSize,px*uLaceSize*1.05);
 if(k<3)return vec3(q*uLaceSize,px*uLaceSize);
 return tileMap(q,px,max(3.,floor(uLaceSize*4.+.5)),k-2,1.);
}
// Which way across and up the frame lie in a tile, so a light stays put however the wall is bent.
vec2 laceAcross,laceUp;
vec2 laceTilt(vec2 slope){return vec2(dot(slope,laceAcross),dot(slope,laceUp));}
vec2 laceLamp(){float t=TAU*laceTime+2.2;return vec2(cos(t),sin(t));}
// A made surface: depth is how far inside the shape, tilt its slope on the wall from 0 to 1. line covers the edge.
vec3 laceMade(int made,float shift,vec3 body,vec3 rim,float depth,vec2 tilt,float line,float inside,float veins,float steep,float px,vec2 p){
 vec2 lamp=laceLamp();float lean=dot(tilt,lamp);
 if(made==1){ // plaster: carved, rounded at the edge, cut into grooves
  float round_=exp(-depth*mix(6.,2.4,uLaceLine)),groove=sin(TAU*depth*(5.+4.*uLaceDetail)),fine=1.-smoothstep(.15,.5,px*steep*(5.+4.*uLaceDetail));
  float lit=.5-lean*(.62*round_+.45*groove*fine*uLaceVein);lit*=mix(.3,1.,smoothstep(-.02,.1,depth));
  vec3 stone=mix(vec3(light3(body)),body,.62);return inside*uLaceFill*(stone*max(lit,0.)*1.5+rim*pow(max(-lean*round_,0.),6.)*.9);
 }
 if(made==2){ // gold: beaten metal with a sky and a floor to mirror
  float bend=depth*(4.+3.*uLaceDetail)*mix(.4,1.,uLaceVein),swing=lean*1.5+.6*sin(TAU*bend*.5)+dot(p,lamp)*1.2;
  float sky=smoothstep(-.1,.75,sin(swing*2.6)),hot=pow(max(sin(swing*2.6+.35),0.),26.);
  return inside*uLaceFill*(body*(.1+1.25*sky)+(body*.4+rim*.3+.45)*hot*1.7)+rim*line*.35;
 }
 if(made==3){ // stained glass: lit from behind, in panes, held by black lead
  float pane=depth*(3.+3.*uLaceDetail),which=floor(pane),lead=min(fract(pane),1.-fract(pane))/((3.+3.*uLaceDetail)*steep),w=.004+.012*uLaceLine;
  float sun=.5+.5*cos(TAU*(length(p)*.6-dot(p,lamp)*.35+which*.13));vec3 glass=hue5(shift+which*.21*max(uLaceHues,.5));
  return inside*uLaceFill*glass*(.7+2.6*sun*sun)*smoothstep(w*.5-px,w+px,which<.5?max(lead,step(.5,fract(pane))):lead)*(1.-line);
 }
 // Paper: flat sheets, one on the other, each throwing a shadow on the next.
 float sheets=2.5+3.*uLaceDetail,at=depth*sheets,which=min(floor(at),5.),to=(1.-fract(at))/(sheets*steep),from=fract(at)/(sheets*steep);
 float shade=.85*exp(-to*mix(45.,13.,.5+.5*lean))*step(which,4.5)*uLaceVein,light=smoothstep(.004+.012*uLaceLine+px,.0,from)*max(-lean,0.)*.35;
 vec3 sheet=hue5(shift+which*.13*max(uLaceHues,.4))*(.5+.15*which);return inside*uLaceFill*(sheet*(1.-shade)*1.35+light);
}
// One growth over the whole wall: its light, and how much it covers of what is behind it.
vec4 laceGrowth(vec2 p,vec2 wall,float px0,float late,float reach){
 float n=floor(uLaceGrows+.5),u=n>0.?n*laceTime+late-uLaceSpread*length(p)*.55:.5,f=fract(u),turn=n>0.?mod(floor(u),n):0.,seed=turn+1.+late*90.+hash21(vec2(3.));
 // Up slowly, a rest when it is whole, down. The drawing is swapped only while nothing of it shows.
 float rise=min(f/.5,1.),fall=clamp((1.-f)/.3,0.,1.),level=n>0.?(1.-(1.-rise)*(1.-rise))*(1.-(1.-fall)*(1.-fall)):1.,here=smoothstep(.03,.16,level);level*=uLaceAmount*reach;
 // Uneven: broad patches of the wall grow further than others, the same on both sides.
 if(uLaceUneven>0.)level*=mix(1.,.25+1.15*smoothstep(.2,.8,smoothNoise(laceSoft(p)*1.9+seed*3.1+uLaceVary*.17)),uLaceUneven);
 if(here<=0.||level<.004)return vec4(0.);
 int form=int(uLaceForm+.5);if(form==0)form=1+int(mod(turn+late*6.+floor(hash21(vec2(5.))*6.),6.));
 // A dome only closes in whole tiles, so there a growth climbs instead of swelling.
 bool dome=uLaceGrid>2.5;float swell=uLaceZoom*(.5-f),zoom=dome?1.:exp(swell),px=px0*zoom*1.4;vec2 g=wall*zoom+vec2(0.,dome?swell:0.)+laceTrip();
 // The one behind stands between the others.
 if(late>0.&&uLaceForm!=1.)g+=laceHex()?vec2(.5,.28867513):vec2(.5);
 float wide=.003+.022*uLaceLine*uLaceLine,h=laceHeight(g,seed,form);vec2 out_=laceOut,away=out_/max(length(out_),1e-3);float cut=mix(1.22,.2,level);
 // Far outside every shape there is nothing to draw, not even glow.
 if(h<cut-.3-wide*14.-px*3.)return vec4(0.);
 vec2 E=vec2(clamp(px*.35,.0003,.004),0.);
 // The steeper side counts: across a mirror line the two sides would cancel and leave a visible seam.
 vec4 side=vec4(laceHeight(g+E.xy,seed,form)-h,h-laceHeight(g-E.xy,seed,form),laceHeight(g+E.yx,seed,form)-h,h-laceHeight(g-E.yx,seed,form))/E.x;
 vec2 slope=vec2(abs(side.x)>abs(side.y)?side.x:side.y,abs(side.z)>abs(side.w)?side.z:side.w);
 float depth=h-cut,steep=max(length(slope),.7),dist=depth/steep;
 float inside=smoothstep(-px*.6,px*.6,dist),w=max(wide,px*.75);
 float line=exp(-dist*dist/(w*w))*min(wide/w*1.3,1.);
 // A second, finer line inside the first.
 float d2=dist-wide*3.4-.008,line2=exp(-d2*d2/(w*w*.4))*min(wide/w,1.)*.6*inside;
 float shift=uLaceHues*((turn+late)*.4+(h-.6)*.1+(form>1?.22*smoothstep(.12,.5,length(out_)):0.))-uLaceCycle*laceTime;
 vec3 body=hue5(shift),rim=hue5(shift+.2);
 // The fill is lit from the middle of each flower, so the light keeps the drawing's own symmetry.
 float shade=.5-.5*dot(slope/steep,away),hollow=n>0.?1.-uLaceHollow*smoothstep(.5,.8,f):1.-uLaceHollow;
 float veins=.5+.5*cos(TAU*h*(9.+13.*uLaceDetail)),fine=1.-smoothstep(.2,.7,px*steep*(9.+13.*uLaceDetail));
 veins=mix(1.,mix(.6,.25+veins*.9,fine),uLaceVein);
 vec3 l=body*inside*uLaceFill*hollow*(.22+1.35*shade*shade)*veins*mix(1.25,.4,smoothstep(0.,.45,depth));
 l+=rim*(line*2.4+line2)+rim*exp(-abs(depth)*24.)*.22*uLaceGlow;
 // Fine drawn lines at even heights fill the body with filigree.
 float N=(4.+6.*uLaceDetail)*(form>1?.6:1.),wire=(.5-abs(fract(depth*N)-.5))/(N*steep),ww=max(wide*.45,px*.6);
 l+=rim*exp(-wire*wire/(ww*ww))*min(wide*.45/ww,1.)*inside*step(.5/N,depth)*uLaceVein*1.1*(1.-smoothstep(.25,.6,px*steep*N));
 int made=int(uLaceMade+.5);
 if(made>0){
  // Solid matter covers what is behind it, and throws a shadow on it.
  l=laceMade(made,shift,body,rim,max(depth,0.),laceTilt(slope/steep),line,inside,veins,steep,px,p);
  float thrown=made==3?line:exp(-max(-dist,0.)*mix(26.,60.,.5-.5*dot(laceTilt(slope/steep),laceLamp())))*(1.-inside)*.8;
  l*=mix(.8,1.1,hollow);return vec4(l*here,max(inside,thrown)*here);
 }
 // The drawn forms stay solid when they hollow out, or two of them at once would be a tangle.
 return vec4(l*here,max(inside*(form>1?mix(hollow,1.,.85):hollow),line)*here*(form>1?.98:.92));
}
// The wall behind. Each design is a height that agrees with its neighbour across every tile's edge; the strap runs where it equals a.
float laceTile(vec2 g,int wall,float open,out float a){
 bool hex=laceHex();vec2 d;const vec2 S=vec2(1.,1.7320508);a=.3;
 if(wall==2){ // scales, each row over the next
  float tall=hex?.21650635:.25,row=floor(g.y/tall);a=.44;
  for(int i=0;i<3;i++){float n=row-1.+float(i);d=vec2(fract(g.x+mod(n,2.)*.5)-.5,g.y-n*tall);if(d.y>=0.&&dot(d,d)<.25)return length(d);}
  return .5;
 }
 if(wall==3){ // lanterns: rounded below, pointed above
  float y=hex?g.y/S.y:g.y,x=cos(TAU*g.x);a=.25;return .25-.125*(x+cos(TAU*y-(hex?.6:.95)*x*mix(.7,1.,open)))*mix(1.,1.1,x*x);
 }
 if(!hex)d=abs(fract(g+.5)-.5);else{vec2 b=(fract(g/S+.5)-.5)*S,c=(fract(g/S)-.5)*S;d=dot(b,b)<dot(c,c)?b:c;}
 if(wall==1){ // girih: a line from the middle of every edge, whose lean opens and closes the stars
  float t;if(hex){t=abs(mod(atan(d.y,d.x)+PI/6.,PI/3.)-PI/6.);d=length(d)*vec2(cos(t),sin(t));t=mix(.62,1.1,open);}else{if(d.y>d.x)d=d.yx;t=mix(.6,1.2,open);}
  a=.5*cos(t);return dot(d,vec2(cos(t),sin(t)));
 }
 if(!hex){a=.353553;return min(max(d.x,d.y),(d.x+d.y)*.707107*mix(1.,.86,open));}
 float x=d.x,y=abs(d.y)*.8660254;a=.25;return min(max(-x,x*.5+y),max(x,y-x*.5));
}
// Zellige: small glazed tiles, coloured by where they fall in a great star.
vec3 laceZellige(vec2 g,float px,vec2 p){
 bool hex=laceHex();vec2 n=hex?vec2(18.,18.475209):vec2(12.),q=g*n;q=vec2(q.x+q.y,q.y-q.x)*.5;vec2 at=floor(q)+.5,f=abs(fract(q)-.5),mid=vec2(at.x-at.y,at.x+at.y)/n;
 float a,s=laceTile(mid,0,.5,a),k=floor(s/a*(hex?2.6:3.4)),own=hash21(mod(floor(mid*n+.5),hex?vec2(18.,32.):vec2(12.)));
 float w=px*n.x*.71,grout=smoothstep(.47+w,.47-w,max(f.x,f.y)),shine=.62+.38*smoothstep(.5,.0,length(f-vec2(.12)))+.25*(own-.5);
 float glint=.5+.5*cos(TAU*(length(p)*.7+own*.3-max(1.,floor(uLaceGrows+.5))*laceTime));
 vec3 c=hue5(k*.2*max(uLaceHues,.4)-uLaceCycle*laceTime+.45);return c*mix(.55,grout*shine,1.-smoothstep(.2,.6,w))*(mod(k,2.)<.5?.75:.42)*(.55+.75*glint*glint*glint);
}
vec3 laceTilework(vec2 g,float px,vec2 p){
 int wall=int(uLaceWall+.5);if(wall==4)return laceZellige(g,px,p);
 float open=.5+.5*cos(TAU*(laceTime+length(p)*.35)),a,s=laceTile(g,wall,open,a);
 float strap=a*.13,thin=.004+.012*uLaceLine,w=max(thin,px*.8),dim=min(thin/w,1.);
 float e=abs(abs(s-a)-strap),edge=exp(-e*e/(w*w)),band=smoothstep(px,-px,abs(s-a)-strap);
 float e2=abs(s-a*.52),e3=abs(s-a*.34),inner=exp(-e2*e2/(w*w))+.6*exp(-e3*e3/(w*w));
 float heart=smoothstep(px,-px,s-a*.34),star=smoothstep(px,-px,s-a+strap)*(1.-smoothstep(px,-px,s-a*.52)),rest=smoothstep(-px,px,s-a-strap);
 // Rows of fine cuts in the outer tiles, fading out where they would shimmer.
 float cuts=.5+.5*cos(TAU*s*22./a*.35);cuts=mix(cuts,.5,smoothstep(.25,.6,px*22./a*.35));
 float shift=.45-uLaceCycle*laceTime+uLaceHues*.12*length(p);
 float sweep=.5+.5*cos(TAU*(length(p)*.7-max(1.,floor(uLaceGrows+.5))*laceTime));sweep=.45+.85*sweep*sweep;
 vec3 glaze=hue5(shift)*(star*.34+heart*.1)+hue5(shift+.25)*rest*(.12+.3*cuts)+hue5(shift+.6)*(heart*.45+band*.05);
 if(uLaceMade>.5){ // solid tiles, with a sunk joint where the glow would be
  vec3 clay=hue5(shift)*(star*.6+heart*.2)+hue5(shift+.25)*rest*(.25+.3*cuts)+hue5(shift+.6)*(heart*.5+band*.75);
  return clay*(1.-.85*max(edge,inner*.8)*dim)*mix(.55,1.,sweep);
 }
 return (glaze*.75+hue5(shift+.6)*(edge*1.5+inner*.8)*dim)*sweep;
}
void main(){
 vec2 p=domain();laceTime=uMotion>0.?uPhase/TAU:0.;
 float px=max(length(dFdx(p)),length(dFdy(p)));mat2 face=spin(TAU*uLaceTurn*laceTime);vec3 wall=laceMap(face*p,px);
 if(uLaceMade>.5){
  // Finite steps, with the jump where a dome closes taken out again.
  laceAcross=laceMap(face*(p+vec2(px,0.)),px).xy-wall.xy;laceUp=laceMap(face*(p+vec2(0.,px)),px).xy-wall.xy;
  int k=int(uLaceGrid+.5)-2;if(k>0){vec2 whole=tileTurn(max(3.,floor(uLaceSize*4.+.5)),k,1.);laceAcross-=whole*floor(laceAcross.x/whole.x+.5);laceUp-=whole*floor(laceUp.x/whole.x+.5);}
  laceAcross=normalize(laceAcross+1e-9);laceUp=normalize(laceUp+1e-9);
 }
 // Towards the middle of a dome the tiles become too small to draw, and melt into one light.
 float melt=smoothstep(.1,.35,wall.z);vec3 l=vec3(0.);
 if(melt<1.){
  vec4 front=laceGrowth(p,wall.xy,wall.z,0.,1.);l=front.rgb;float open=1.-front.a;
  // The next one starts behind the last before it has sunk.
  if(uLaceOverlap>0.&&uLaceGrows>.5&&open>.01){vec4 next=laceGrowth(p,wall.xy,wall.z,.5,.55+.45*uLaceOverlap);next*=smoothstep(0.,.25,uLaceOverlap);l+=next.rgb*open;open*=1.-next.a;}
  if(uLaceTiles>0.&&open>.01)l+=laceTilework(wall.xy+laceTrip(),wall.z,p)*uLaceTiles*open;
 }
 if(melt>0.)l=mix(l,hue5(.2-uLaceCycle*laceTime)*.9,melt);
 outputLight(l*uLaceLight);
}`;
