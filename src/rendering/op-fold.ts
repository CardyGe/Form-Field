import { lightOutGLSL } from './light-out';

/** Op Fold: the frame is cut, and cut again, and every piece is folded paper with stripes. Moving one cut squeezes everything inside it. */
export const opFoldGLSL = lightOutGLSL + /* glsl */`
float creaseTime;
// A half-and-half stripe averaged over w, so it turns to even grey instead of shimmering.
float creaseBar(float x,float w){
 w=max(w,1e-5);float a=x-w*.5,b=x+w*.5;
 vec2 s=vec2(floor(a)*.5+min(fract(a),.5),floor(b)*.5+min(fract(b),.5));return clamp((s.y-s.x)/w,0.,1.);
}
float creaseXor(float a,float b){return a+b-2.*a*b;}
void main(){
 vec2 p=domain();creaseTime=uMotion>0.?uPhase/TAU:0.;
 vec2 box=vec2(uAspect,1.),l=p/box+.5;
 if(uCreaseMirror>.5)l.x=abs(l.x*2.-1.);if(uCreaseMirror>1.5)l.y=abs(l.y*2.-1.);
 l=1.-abs(1.-mod(l,2.));
 // Each of l.x and l.y carries its own change per pixel through every cut, so no seam ever reaches a derivative.
 vec2 ax=vec2(dFdx(p.x),dFdy(p.x))/box.x*(uCreaseMirror>.5?2.:1.),ay=vec2(dFdx(p.y),dFdy(p.y))/box.y*(uCreaseMirror>1.5?2.:1.);
 vec2 size=box;float id=1.;int cuts=int(uCreaseFolds+.5);
 for(int i=0;i<9;i++){
  if(i>=cuts)break;
  vec2 k=vec2(id,float(i));float h=hash21(k),h2=hash21(k+13.),h3=hash21(k+29.);
  if(i>2&&h3<.16)break;
  bool across=size.x*(.6+.8*h2)>size.y;
  // Where the cut rests decides how the piece is cut next, so no piece ever re-cuts itself mid-slide.
  float rest=.5+(h-.5)*.5*uCreaseUneven,part;
  // Cuts that slide twice as often go half as far, so nothing whips past.
  float at=rest+uCreaseTravel*(h3<.6?.36:.18)*sin(TAU*(uCreaseMoves*(h3<.6?1.:2.)*creaseTime+h2)),other=across?l.y:l.x;
  float lean=uCreaseSkew*(h2-.5)*1.1;at+=lean*(other-.5);at=clamp(at,.04,.96);
  float x=across?l.x:l.y;bool far=x>at;float span=far?1.-at:at,local=far?(1.-x)/span:x/span;part=far?1.-rest:rest;
  // Folding back at the cut: both sides count from their own outer edge.
  if(across){l.x=local;ax=(ax-local*lean*ay)/span;size.x*=part;}else{l.y=local;ay=(ay-local*lean*ax)/span;size.y*=part;}
  id=mod(id*2.+(far?1.:0.),4093.);
 }
 vec2 k=vec2(id,77.);float kind=hash21(k),h=hash21(k+3.),h2=hash21(k+9.);
 vec2 px=vec2(length(ax),length(ay))*1.25;int nest=int(floor(hash21(k+21.)*2.99*uCreaseNest));
 for(int i=0;i<2;i++){if(i>=nest)break;l=abs(l*2.-1.);px*=2.;}
 // Whole stripes in every piece: more in some, so light and dense sit side by side.
 float many=floor(exp2(mix(1.,log2(max(uCreaseStripes,1.)*2.),h))+.5),run=uCreaseRun*creaseTime*(h2<.5?1.:-1.);
 vec2 n=vec2(many,max(1.,floor(many*mix(.35,1.6,h2)+.5)));
 float sx=creaseBar(l.x*n.x+run,px.x*n.x),sy=creaseBar(l.y*n.y+run,px.y*n.y),v;
 float m=max(l.x,l.y),mw=l.x>l.y?px.x:px.y,corner=creaseBar(m*many+run,mw*many);
 vec2 c=abs(l*2.-1.);float ring=creaseBar(max(c.x,c.y)*many*.5-run,(c.x>c.y?px.x:px.y)*many);
 kind=mod(kind*8.,8.);
 if(kind<1.)v=h2<.62?0.:1.;
 else if(kind<2.2)v=sx;
 else if(kind<3.2)v=sy;
 else if(kind<4.7)v=corner*(l.y>l.x?1.:mix(1.,sx,step(.4,h2)));
 else if(kind<5.7)v=ring;
 else if(kind<6.7)v=sx*sy;
 else v=creaseXor(sx,sy);
 if(uCreaseSolid>0.&&hash21(k+55.)<uCreaseSolid)v=h2<.6?0.:1.;
 float tone=hash21(k+91.),shift=uCreaseHues*(tone+.25*l.y)-uCreaseCycle*creaseTime;
 vec3 ink=mix(uPalette[0],hue5(shift),uCreaseTint);
 // Paper folded at a cut is darker towards the crease.
 float depth=mix(1.,.25+.75*sqrt(clamp(min(l.x,l.y)*1.6+.15,0.,1.)),uCreaseShade);
 vec3 ground=mix(vec3(0.),hue5(shift+.45),uCreaseTint*uCreaseBack)*.35;
 outputLight((mix(ground,ink*2.8,v)*depth)*uCreaseLight);
}`;
