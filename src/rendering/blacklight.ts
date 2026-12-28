import { lightOutGLSL } from './light-out';

/** Blacklight: a wall of line drawing on black, each patch its own motif, with colour travelling through it so that only parts of it are lit. */
export const blacklightGLSL = lightOutGLSL + /* glsl */`
float doodleTime,doodleThick;
// Light of a line d away, with w a pixel's width in the same measure.
float doodleInk(float d,float thick,float w){return 1.-smoothstep(thick-w,thick+w,abs(d));}
float doodleSolid(float d,float w){return smoothstep(w,-w,d);}
// One motif in a patch: q runs from -1 to 1, w is a pixel there.
float doodleMotif(vec2 q,vec2 id,float w){
 bool middle=id==vec2(7.);float h=middle?.24:hash21(id+3.),h2=hash21(id+8.),h3=hash21(id+15.),dir=h3<.5?-1.:1.,r=length(q),k=h*9.;
 float turn=TAU*uDoodleSpin*doodleTime*dir+h2*TAU,a=atan(q.y,q.x),flow=uDoodleFlow*doodleTime*dir,t=doodleThick,body=doodleSolid(r-.95,w),v=0.;
 if(k<1.6){ // spiral, with beads on its back
  float x=r*3.2-(a+turn)/TAU;v=doodleInk((abs(fract(x)-.5))/3.2,t*.85,w)*smoothstep(.02,.1,r);v=max(v,doodleInk(r-.9,t,w));
  float s=mod(a+turn,TAU/22.)-TAU/44.;v=max(v*step(r,.93),doodleSolid(length(vec2((r-1.05),s*1.05))-.07,w));return v;
 }
 if(k<2.8){ // flower
  float n=5.+floor(h2*5.),b=cos(n*(a+turn))*.5+.5;float e=r-mix(.42,.9,sqrt(b));v=doodleInk(e*.6,t,w);
  v=max(v,doodleInk((r-mix(.2,.6,b))*.6,t*.6,w));v=max(v,doodleSolid(r-.15,w));return v;
 }
 if(k<3.9){ // eye
  vec2 e=spin(floor(h2*4.)*PI*.25)*q;float lid=length(vec2(e.x*.72,abs(e.y)+.38))-.8,look=.22*sin(turn);
  v=doodleInk(lid,t,w);float iris=length(e-vec2(look,0.));v=max(v,step(lid,0.)*max(doodleInk(iris-.32,t,w),doodleSolid(iris-.15,w)));
  float s=mod(a,TAU/20.)-TAU/40.;v=max(v,step(.03,lid)*doodleInk(s*r,t*.6,w)*body);return v;
 }
 if(k<5.1){ // scales
  vec2 g=q*3.+vec2(0.,flow);float row=floor(g.y);g.x+=mod(row,2.)*.5;vec2 f=vec2(fract(g.x)-.5,fract(g.y));
  float c=length(f)-.5;v=max(doodleInk(c/3.,t*.8,w),doodleInk((c+.2)/3.,t*.5,w));v=max(v,doodleSolid((length(f-vec2(0.,.12))-.09)/3.,w));return v*body+doodleInk(r-.95,t,w);
 }
 if(k<6.3){ // rings of dots
  float ring=floor(r*4.),rr=(ring+.5)/4.,n=max(1.,floor(rr*17.)),s=(fract((a+turn*(mod(ring,2.)*2.-1.))/TAU*n)-.5)*TAU/n*r;
  v=doodleSolid(length(vec2(r-rr,s))-.075-.03*sin(TAU*(flow+rr)),w)*step(r,1.);if(ring<.5)v=doodleSolid(r-.13,w);return v;
 }
 if(k<7.4){ // leaf
  vec2 e=spin(h2*TAU)*q;e.y+=.12*sin(e.x*3.+TAU*flow);float leaf=length(vec2(e.x*.62,abs(e.y)+.55))-.83;v=doodleInk(leaf,t,w)+step(leaf,0.)*doodleInk(e.y,t*.6,w);
  float vein=(fract((e.x-abs(e.y)*.9)*3.5)-.5)/3.5;v=max(v,step(leaf,-.02)*doodleInk(vein*.75,t*.55,w));return min(v,1.);
 }
 if(k<8.2){ // sun
  float n=9.+floor(h2*6.),s=abs(fract((a+turn)/TAU*n)-.5)*2.;float ray=r-mix(.5,.95,1.-s);v=max(doodleInk(ray*.55,t,w),doodleInk(r-.4,t,w));
  float x=r*3.+flow;v=max(v,step(r,.36)*doodleInk((abs(fract(x)-.5)-.25)/3.,t*.5,w));return v;
 }
 // wave rings
 float x=(r+.05*cos(8.*(a+turn)))*4.-flow;v=doodleInk((abs(fract(x)-.5)-.0)/4.,t*.8,w)*body;return v;
}
vec2 doodleBend(vec2 g){return vec2(sin(g.y*1.9+1.3*sin(g.x*1.1))+.4*sin(g.y*4.3+2.),sin(g.x*1.7+1.9*sin(g.y*.9)+2.)+.4*sin(g.x*3.9));}
void main(){
 vec2 p=domain();doodleTime=uMotion>0.?uPhase/TAU:0.;
 if(uDoodleMirror>.5)p.x=abs(p.x);if(uDoodleMirror>1.5)p.y=abs(p.y);
 vec2 g=p*uDoodleSize+7.5;
 // Bends the hidden grid so that no row reads as a row. The middle stays put, so one whole motif sits where the mirrors meet.
 g+=uDoodleWobble*.34*(doodleBend(g)-doodleBend(vec2(7.5)))*smoothstep(.2,1.1,length(g-7.5));
 float px=max(length(dFdx(g)),length(dFdy(g)))*.75;doodleThick=.035+.075*uDoodleLine;
 // A vine: a long wandering tube of rungs or beads that runs in front of the patches.
 vec2 s=g*.55;float n=smoothNoise(s)+.35*smoothNoise(s*2.1+5.)-.67;vec2 e=vec2(.01,0.);
 vec2 grad=vec2(smoothNoise(s+e.xy)+.35*smoothNoise((s+e.xy)*2.1+5.)-.67-n,smoothNoise(s+e.yx)+.35*smoothNoise((s+e.yx)*2.1+5.)-.67-n)/.01*.55;
 float vd=n/max(length(grad),.12),half_=.2*uDoodleVines*smoothstep(.75,1.15,length(g-7.5));vec2 id;float v,lit;
 if(half_>.01&&abs(vd)<half_){
  float w=px/half_,x=vd/half_;v=doodleInk(abs(x)-.86,.1,w);
  // Twisted like rope; the twist follows the wall, so it never tears where the tube turns.
  float rope=(abs(fract((g.x+g.y)*2.6+x*.55-uDoodleFlow*doodleTime)-.5)-.25)/2.6;
  v=max(v,step(abs(x),.7)*doodleSolid(-rope,px));v=max(v,0.);id=vec2(91.);
 }else{
  // Patches: each square is one motif, or splits in four, and again.
  float size=1.;vec2 c=floor(g),f=fract(g);id=c;
  for(int i=0;i<3;i++){if(id==vec2(7.)||hash21(id+float(i)*53.)>uDoodleDetail*(i==0?1.15:.75))break;f*=2.;vec2 sub=floor(f);f-=sub;size*=.5;id=id*2.+sub+101.;}
  vec2 q=f*2.-1.;float w=px*2./size;v=doodleMotif(q*1.03,id,w);
  // Dots fill the corners between round motifs.
  vec2 k=1.-abs(q);v=max(v,doodleSolid(length(k-.15)-.085,w));
  // Motifs too small to read become an even glow.
  v=mix(v,.32,smoothstep(.12,.34,w));
 }
 float own=hash21(id+61.),far=length(p);
 // Broad zones of colour drift through the drawing, and a patch lights when a wave reaches it.
 float zone=wrapNoise(p*mix(5.,1.2,uDoodleZone)+30.+vec2(uDoodleWaves*8.*doodleTime,0.),vec2(8.,256.));
 float wave=.5+.5*cos(TAU*(zone*1.6+far*.7-uDoodleWaves*doodleTime+own*.35));wave=mix(1.,.045+1.5*wave*wave*wave,uDoodleWave);
 vec3 tone=hue5(uDoodleHues*(zone*.9+own*.4)-uDoodleCycle*doodleTime);
 vec3 l=tone*v*wave*2.6+hue5(uDoodleHues*zone*.9-uDoodleCycle*doodleTime)*wave*wave*.03*uDoodleGlow+vec3(1.)*v*max(wave-.9,0.)*.5*uDoodleGlow;
 outputLight(l*uDoodleLight);
}`;
