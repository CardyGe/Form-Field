import { lightOutGLSL } from './light-out';

/** Op Fold: the frame is cut, and cut again, and every piece is folded paper with stripes. Moving one cut squeezes everything inside it. */
export const opFoldGLSL = lightOutGLSL + /* glsl */`
float creaseTime;
// A half-and-half stripe averaged over w, so it turns to even grey instead of shimmering.
float creaseBar(float x,float w){
 w=max(w,1e-5);float a=x-w*.5,b=x+w*.5;
 vec2 s=vec2(floor(a)*.5+min(fract(a),.5),floor(b)*.5+min(fract(b),.5));return clamp((s.y-s.x)/w,0.,1.);
}
// A round dot or a leaning edge in a cell, softened over one pixel.
float creaseEdge(float d,float w){return clamp(.5-d/max(w,1e-5),0.,1.);}
float creaseXor(float a,float b){return a+b-2.*a*b;}
void main(){
 vec2 p=domain();creaseTime=uMotion>0.?uPhase/TAU:0.;
 // A ball pushing through the paper, or a dent in it.
 p/=1.+uCreaseBulge*1.6*exp(-dot(p,p)*5.)*(uCreaseBulge<0.?.55:1.);
 vec2 dx=vec2(dFdx(p.x),dFdy(p.x)),dy=vec2(dFdx(p.y),dFdy(p.y)),box=vec2(uAspect,1.),l,ax,ay;
 float shape=floor(uCreaseForm+.5);bool turned=shape>1.5;
 // Each of l.x and l.y carries its own change per pixel through every cut, so no seam ever reaches a derivative.
 if(!turned){
  if(uCreaseMirror>.5)p.x=abs(p.x);if(uCreaseMirror>1.5)p.y=abs(p.y);
  if(shape>.5){p=vec2(p.x+p.y,p.y-p.x)*.7071;vec2 t=(dx+dy)*.7071;dy=(dy-dx)*.7071;dx=t;box=vec2(uAspect+1.)*.7071;}
  vec2 fold=vec2(uCreaseMirror>.5?2.:1.,uCreaseMirror>1.5?2.:1.);if(shape>.5)fold=vec2(max(fold.x,fold.y));
  vec2 off=vec2(uCreaseMirror>.5?0.:.5,uCreaseMirror>1.5?0.:.5);if(shape>.5)off=vec2(.5);
  l=p/box*fold+off;ax=dx/box.x*fold.x;ay=dy/box.y*fold.y;
 }else{
  // Round the middle: across is the angle, along is the way in. A tunnel gets smaller evenly, a wheel keeps its rings.
  float r=max(length(p),1e-4),k=floor(uCreaseSides+.5);vec2 out_=(p.x*dx+p.y*dy)/r;
  l.x=atan(p.y,p.x)/PI*k;ax=(p.x*dy-p.y*dx)/(r*r)/PI*k;
  if(shape>2.5){l.y=log(r)/1.4;ay=out_/r/1.4;box=vec2(PI/k,1.4);}else{l.y=r*1.35;ay=out_*1.35;box=vec2(1.5/k,.74);}
 }
 l.y-=2.*uCreaseFly*creaseTime;
 l=1.-abs(1.-mod(l,2.));
 vec2 size=box,folds=turned?vec2(1.):vec2(uCreaseMirror>.5?2.:1.,uCreaseMirror>1.5?2.:1.);if(shape>.5&&!turned)folds=vec2(1.);float id=1.,drop=1.;int cuts=int(uCreaseFolds+.5);
 for(int i=0;i<9;i++){
  if(i>=cuts)break;
  // Shuffle reaches each fold at its own point of the turn, so the sheet is refolded piece by piece.
  vec2 k=vec2(id,float(i));k.y+=floor(uCreaseDeal+hash21(k+61.)*.999)*37.;float h=hash21(k),h2=hash21(k+13.),h3=hash21(k+29.);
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
  // One side of every fold lies on the other, and its shadow falls across it. Narrow pieces throw a narrow one.
  if(uCreaseLift>0.&&far==(h2>.5)){float away=(1.-local)*(across?size.x/folds.x:size.y/folds.y)/(.012+.05*uCreaseLift);drop*=1.-.85*uCreaseLift*exp(-away*away);}
  id=mod(id*2.+(far?1.:0.),4093.);
 }
 vec2 k=vec2(id,77.);k.y+=floor(uCreaseDeal+hash21(k+61.)*.999)*37.;float kind=hash21(k),h=hash21(k+3.),h2=hash21(k+9.);
 vec2 px=vec2(length(ax),length(ay))*1.25;int nest=int(floor(hash21(k+21.)*2.99*uCreaseNest));
 for(int i=0;i<2;i++){if(i>=nest)break;l=abs(l*2.-1.);px*=2.;}
 // Whole stripes in every piece: more in some, so light and dense sit side by side.
 float many=floor(exp2(mix(1.,log2(max(uCreaseStripes,1.)*2.),h))+.5),run=uCreaseRun*creaseTime*(h2<.5?1.:-1.);
 vec2 n=vec2(many,max(1.,floor(many*mix(.35,1.6,h2)+.5)));
 float sx=creaseBar(l.x*n.x+run,px.x*n.x),sy=creaseBar(l.y*n.y+run,px.y*n.y),v;
 float m=max(l.x,l.y),mw=l.x>l.y?px.x:px.y,corner=creaseBar(m*many+run,mw*many);
 vec2 c=abs(l*2.-1.);float ring=creaseBar(max(c.x,c.y)*many*.5-run,(c.x>c.y?px.x:px.y)*many);
 float pick=floor(uCreaseFill+.5);
 // Mixed deals every piece one of them; the others keep to one family.
 // A very large piece is never left plain: it would be a blank wall.
 bool vast=size.x*size.y>.07*box.x*box.y;
 if(pick<.5)kind=vast?1.+floor(kind*12.):floor(kind*13.);else if(pick<1.5)kind=kind<.5?1.:2.;else if(pick<2.5)kind=kind<.6?6.:5.;else if(pick<3.5)kind=kind<.5?3.:4.;
 else if(pick<4.5)kind=7.;else if(pick<5.5)kind=kind<.65?8.:9.;else if(pick<6.5)kind=10.;else if(pick<7.5)kind=11.;else if(pick<8.5)kind=12.;else kind=pick+4.;
 // Cells of the checked fills, near square whatever the piece's shape.
 float ratio=length(ay)/max(length(ax),1e-6);many=max(many,kind>14.5?3.:kind>12.5?4.:kind>10.5&&kind<11.5?6.:kind>9.5&&kind<10.5?4.:1.);
 // Basket and spirals change about from cell to cell, so they pass in pairs.
 // Counted on the piece at rest: a leaning or sliding piece would change its count halfway and tear the print.
 float still=clamp(size.x/folds.x/max(size.y/folds.y,1e-4),.2,5.);vec2 m2=still<1.?vec2(max(1.,floor(many*still+.5)),many):vec2(many,max(1.,floor(many/still+.5)));
 m2=ceil(m2*(kind>14.5?.25:.5));vec2 cell=l*m2+vec2(0.,(kind>15.5?2.*ceil(abs(uCreaseRun)*.25):ceil(abs(uCreaseRun)*.5))*sign(uCreaseRun)*creaseTime*(h2<.5?1.:-1.)),f=fract(cell),cw=px*m2;float far_=smoothstep(.45,.9,max(cw.x,cw.y));
 if(kind<.5)v=h2<.62?0.:1.;
 else if(kind<1.5)v=sx;
 else if(kind<2.5)v=sy;
 else if(kind<3.5)v=corner*(l.y>l.x?1.:mix(1.,sx,step(.4,h2)));
 else if(kind<4.5)v=ring;
 else if(kind<5.5)v=sx*sy;
 else if(kind<6.5)v=creaseXor(sx,sy);
 else if(kind<7.5){float tall=max(1.,floor(n.y*.5+.5)),teeth=max(1.,floor(h2*3.+.5));v=creaseBar(l.y*tall+abs(fract(l.x*teeth)-.5)*2.*mix(.6,1.8,h)+run,px.y*tall+px.x*teeth*2.*mix(.6,1.8,h));}
 else if(kind<9.5){
  // Arches stand on a corner, or on the middle of the piece's edge.
  vec2 a=kind<8.5?l:vec2(c.x,l.y);vec2 real=a*vec2(kind<8.5?1.:.5,1.)*vec2(1.,1./clamp(ratio,.35,2.8));float r=length(real)*many;
  v=creaseBar(r-run,length(px*vec2(1.,1./clamp(ratio,.35,2.8)))*many*.8);
 }
 else if(kind<10.5){float e=f.x-f.y;v=mix(creaseEdge(e*.7071,length(cw)),.5,far_);if(mod(floor(cell.x),2.)>.5&&h2>.5)v=mix(creaseEdge((1.-f.x-f.y)*.7071,length(cw)),.5,far_);}
 else if(kind<11.5){vec2 mid=l+(.5-f)/m2;float big=mix(.13,.49,.5+.5*sin(TAU*(mid.x*.5+mid.y*.5+h-creaseTime*sign(uCreaseRun))));v=mix(creaseEdge(length(f-.5)-big,length(cw)),big*big*3.,far_);}
 else if(kind>12.5){
  // Eight-pointed stars, eyes that look about, stacked cubes, basket weave or spirals.
  vec2 e=abs(f-.5);float w=length(cw);
  if(kind<13.5){float s=min(max(e.x,e.y),(e.x+e.y)*.7071)-.36;v=creaseEdge(s,w)-creaseEdge(s+.1,w)+creaseEdge(s+.2,w);v=mix(v,.45,far_);}
  else if(kind>16.5){vec2 o=f-.5;float r=length(o);v=creaseBar(r*5.-atan(o.y,o.x)/TAU*(mod(floor(cell.x)+floor(cell.y),2.)<.5?1.:-1.)-run,w*5.);v=mix(v,.5,far_);}
  else if(kind>15.5){bool over=mod(floor(cell.x)+floor(cell.y),2.)<.5;vec2 o=over?f:f.yx;float ow=over?cw.y:cw.x;v=creaseBar(o.y*3.+.25,ow*3.)*(.35+.65*sin(PI*clamp(o.x,0.,1.)));v=mix(v,.4,far_);}
  else if(kind>14.5){vec2 o=cell*vec2(2.,3.),a=vec2(fract(o.x+.5)-.5,(fract(o.y/3.+.5)-.5)*3.);if(abs(a.y)+abs(a.x)>1.)a=vec2(fract(o.x)-.5,(fract(o.y/3.)-.5)*3.);
   vec2 e=abs(a);w*=1.5;v=mix(mix(.1,.45,smoothstep(-w,w,a.x)),1.,smoothstep(-w,w,a.y-e.x));v=mix(mix(.28,v,smoothstep(0.,w,.5-e.x)),v,step(.5,e.y));v=mix(.62,v,smoothstep(0.,w,1.-e.x-e.y));v=mix(v,.52,far_);}
  else{float lid=length(vec2(e.x,e.y+.36))-.6,at=.12*sin(TAU*(creaseTime*max(1.,floor(abs(uCreaseRun)*.25))+hash21(floor(mod(cell,1.))+k)));vec2 o=f-.5-vec2(at,0.);float r=length(o);v=creaseEdge(lid,w)*(1.-creaseEdge(r-.19,w)+creaseEdge(r-.13,w)-creaseEdge(r-.07,w));v=mix(v,.4,far_);}
 }
 else {float sway=.32*sin(TAU*(l.x*max(1.,floor(1.+h2*2.5))+h));v=creaseBar(l.y*n.y+sway*n.y*.35+run,px.y*n.y+px.x*4.*n.y*.35);}
 if(uCreaseSolid>0.&&!vast&&hash21(k+55.)<uCreaseSolid)v=h2<.6?0.:1.;
 float tone=hash21(k+91.),shift=uCreaseHues*(tone+.07*l.y)-uCreaseCycle*creaseTime;
 vec3 ink=mix(uPalette[0],hue5(shift),uCreaseTint);
 // Paper folded at a cut is darker towards the crease.
 float depth=mix(1.,.25+.75*sqrt(clamp(min(l.x,l.y)*1.6+.15,0.,1.)),uCreaseShade);
 vec3 ground=mix(vec3(0.),hue5(shift+.45),uCreaseTint*uCreaseBack)*.35;
 outputLight((mix(ground,ink*2.8,v)*depth*drop)*uCreaseLight);
}`;
