/**
 * Graphic Patterns with a material: every shape is a small solid with layers, a lit edge and a shadow of its own.
 * All distances are in the shape's own units (fractions of the frame's height before the pattern's size).
 */
export const graphicMadeGLSL = /* glsl */`
uniform float uMade,uRelief,uLift,uLayers,uLayerShift,uUnder,uLampTurn,uOutline,uShade;
varying vec2 vLamp,vMore,vPlace; // Light across the shape; lift and the shape's own number.
const float TURN=6.28318530718;
/** A ribbon's or pipe's piece must not know where its own ends are, or every join would show. */
float across_(){return vStyle.x>5.5&&vStyle.x<6.5?vHalf.y:min(vHalf.x,vHalf.y);}
bool within(float a,float b){return vStyle.x>a-.5&&vStyle.x<b+.5;}
/** Tile motifs swing inside a still square. */
bool motif(){return within(3.,4.)||within(8.,11.);}
float pipeAt(vec2 p){
  float kind=vStyle.z,w=vExtra.x,q=vMore.y;
  if(kind>4.5)return length(p)-w;
  if(kind<.5)return length(p-vec2(clamp(p.x,0.,q>.999?3.:q),0.))-w*smoothstep(0.,.35,q);
  if(kind>3.5)return length(p-vec2(clamp(p.x,-3.,min(q-1.,0.)),0.))-w;
  if(kind<1.5)return length(p-vec2(clamp(p.x,-3.,q>.999?3.:2.*q-1.),0.))-w;
  if(kind>2.5)p.y=-p.y;
  float R=vStyle.y>1.5?.5:vStyle.y>.5?1.:.0001,leg=1.-R,arc=R*TURN*.25,far;vec2 e=p-vec2(-R,R),tip;float s,d;
  if(e.x<0.&&(e.y<=0.||abs(p.y)<abs(p.x))){d=abs(p.y);s=p.x+1.;}
  else if(e.y>0.){d=abs(p.x);s=leg+arc+e.y;}
  else{d=vStyle.y<.5?max(e.x,-e.y):abs(length(e)-R);s=leg+atan(e.x,-e.y)*R;}
  far=q*(2.*leg+arc);
  if(q>.999||s<=far)return d-w;
  if(far<leg)tip=vec2(far-1.,0.);else if(far<leg+arc){float a=(far-leg)/R;tip=vec2(-R,R)+R*vec2(sin(a),-cos(a));}else tip=vec2(0.,R+far-leg-arc);
  return length(p-tip)-w;
}
float solidAt(vec2 at){
  vec2 h=max(vHalf,vec2(.000001));float m=min(h.x,h.y);
  if(vStyle.x<2.5){
    float d;
    if(vStyle.x>1.5){vec2 p=at/h;float sector=TURN/max(vStyle.z,3.),a=atan(p.y,p.x);d=(cos(floor(.5+a/sector)*sector-a)*length(p)-cos(TURN*.5/vStyle.z))*m;}
    else if(vStyle.x>.5)d=(length(at/h)-1.)*m;
    else{float r=m*vStyle.y;vec2 q=abs(at)-vHalf+r;d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    if(vPaint.y>.5&&vPaint.y<1.5)d=max(d,-(d+min(vPaint.z,m)));
    if(vPaint.y>1.5&&vPaint.y<2.5){float spacing=max(vPaint.w,.000001);d=max(d,(abs(fract((-d+vExtra.y)/spacing)-.5)-vExtra.x*.5)*spacing);}
    return d;
  }
  if(within(6.,6.))return abs(at.y)-h.y;
  vec2 p=at/h;
  if(within(7.,7.))return pipeAt(p)*m;
  if(within(5.,5.)){
    // Along the petal, wide in the middle; a blade also bends.
    float room=max(1.-p.x*p.x,0.),e=vStyle.y,wide=pow(room,e);if(vStyle.z>.5)p.y-=.55*(room-.5);
    float slope=2.*e*abs(p.x)*pow(max(room,.02),e-1.);
    return abs(p.x)>1.?length(vec2(abs(p.x)-1.,p.y*h.y/h.x))*h.x+.0001:(abs(p.y)-wide)*h.y/sqrt(1.+pow(slope*h.y/h.x,2.));
  }
  float c=cos(vMore.y),s=sin(vMore.y);p=mat2(c,-s,s,c)*p;
  if(within(3.,3.))return (length(p+1.)-2.)*m;
  if(within(4.,4.))return (length(p+vec2(0.,1.))-1.)*m;
  if(within(8.,8.))return (p.x+p.y)*.70711*m;
  if(within(9.,9.))return max(length(p+1.)-2.,length(p-1.)-2.)*m;
  if(within(10.,10.))return (p.y>-.1?length(p+vec2(0.,.1))-.82:abs(p.x)-.82)*m;
  return (length(p)-.8)*m;
}
/** The deepest a point can lie inside the shape. */
float depthOf(){
  float m=across_();
  if(vStyle.x<1.5&&vPaint.y>.5&&vPaint.y<1.5)return min(vPaint.z,m)*.5;
  if(vStyle.x<2.5&&vPaint.y>1.5)return max(vPaint.w*vExtra.x*.5,.000001);
  if(vStyle.x>1.5&&vStyle.x<2.5)return m*cos(TURN*.5/vStyle.z);
  if(within(3.,3.))return 2.*m;if(within(8.,8.))return 1.41421*m;if(within(9.,9.))return .5858*m;if(within(7.,7.))return vExtra.x*m;if(within(10.,11.))return .82*m;
  return m;
}
float speck(vec2 p){return grainAt(p)+.5*grainAt(p*2.3+17.);}
void drawMade(){
  float px=max(length(dFdx(vPoint)),length(dFdy(vPoint))),reach=uLift*vMore.x*min(across_()*.9,.05);
  // Butted pieces end square; one pixel over, so two halves never show a gap.
  if(within(6.,6.)&&abs(vPoint.x)>vHalf.x+px*.7)discard;
  if(within(7.,7.)&&any(greaterThan(abs(vPoint),vHalf+px*.7)))discard;
  float d=solidAt(vPoint);
  // First only what is solid, in its place in the stack; whatever lies wholly behind it is then never painted.
  if(uUnder>1.5){if(d>-2.*px||motif())discard;gl_FragColor=vec4(0.);return;}
  float aa=max(px*.7,.0000005)*(1.+uSoftness),cover=1.-smoothstep(-aa,aa,d),clip_=1.;
  if(motif()){vec2 q=abs(vPoint)-vHalf;clip_=1.-smoothstep(-aa,aa,max(q.x,q.y));cover*=clip_;}
  bool groove=vExtra.z<.9;
  float shade=0.;
  if(reach>0.&&(uUnder>.5||cover<.999)&&!groove){
    float soft=max(reach*.85,aa),away=solidAt(vPoint+vLamp*reach);
    shade=(1.-smoothstep(-soft*.35,soft,away))*clip_*uShade*smoothstep(0.,.25,uLift);
  }
  // A neighbour's piece carries the shadow on from here.
  if(within(6.,6.))shade*=step(abs(vPoint.x),vHalf.x);if(within(7.,7.))shade*=step(max(abs(vPoint.x)-vHalf.x,abs(vPoint.y)-vHalf.y),0.);
  if(uUnder>.5){if(shade<.002)discard;gl_FragColor=vec4(0.,0.,0.,shade);return;}
  float m=across_(),span=max(depthOf(),.000001),inside=max(-d,0.),glow=0.;
  if(uMade>6.5&&!groove){float air=max(d,0.)/max(min(m*.5,.022),.000001);glow=exp(-air*air*2.2)*step(0.,d)*clip_*smoothstep(1.6,1.1,air);}
  if(cover<.002&&shade<.002&&glow<.004)discard;
  // Layers: smaller copies stacked inside the shape, the ripple pushing them out and in.
  float n=vExtra.w>0.?floor(uLayers+.5):1.,low=0.,high=span,shift=0.,step_=0.,meet=0.,beside=0.,small=0.;
  if(n>1.){
    float power=vExtra.w,f=pow(clamp(inside/span,0.,1.),power),k=min(floor(f*n),n-1.),near_=clamp(floor(f*n+.5),1.,n-1.);
    low=pow(k/n,1./power)*span;high=pow((k+1.)/n,1./power)*span;
    float edge=pow(near_/n,1./power)*span,blend=smoothstep(-aa,aa,inside-edge);
    // Where two layers meet, half a pixel belongs to each.
    bool upper=k>near_-.5;shift=k;beside=upper?near_-1.:near_;meet=upper?1.-blend:blend;
    // Too fine to see: the layers settle into their average.
    small=smoothstep(.35,.9,aa*n/span);shift=mix(shift,(n-1.)*.5,small);beside=mix(beside,(n-1.)*.5,small);
    step_=k<n-1.?high-inside:9.;
  }
  float run=within(6.,6.)?vMore.y*vPoint.x/max(vHalf.x,.000001):0.;
  vec3 ink=palette(vPaint.x+run+shift*uLayerShift);
  float local=inside-low,thick=max(high-low,.000001);
  if(within(7.,7.)&&vExtra.y>0.&&n<1.5){float core=smoothstep(-aa,aa,inside-span*(1.-vExtra.y));ink=mix(ink,palette(vPaint.x+.5),core);}
  vec3 other=palette(vPaint.x+run+beside*uLayerShift);
  if(uMade<1.5){
    ink=mix(ink,other,meet);
    if(uOutline>.5)ink=mix(ink,mix(uPalette[5],uPalette[0],.35),smoothstep(-vPaint.z-aa,-vPaint.z+aa,d));
    if(within(6.,6.))ink*=vExtra.x>0.?1.:.72;if(groove)ink*=vExtra.z;
    gl_FragColor=vec4(ink*cover,cover+(1.-cover)*shade);return;
  }
  // The way the surface leans, from the shape itself.
  float e=max(px*1.1,m*.004);
  vec2 lean=vec2(solidAt(vPoint+vec2(e,0.))-solidAt(vPoint-vec2(e,0.)),solidAt(vPoint+vec2(0.,e))-solidAt(vPoint-vec2(0.,e)));
  lean/=max(length(lean),.000001);
  float bevel=max(min(min(thick,m),.09)*mix(.04,1.,uRelief),aa*2.),t=clamp(local/bevel,0.,1.),slope=cos(t*TURN*.25)*mix(.55,1.35,uRelief);
  vec2 tip=lean*slope;float sunk=1.;
  if(within(6.,6.)){
    // A ribbon rises over its neighbour and dips under the next.
    float x=clamp(vPoint.x/max(vHalf.x,.000001),-1.,1.),dips=x<0.?mod(vStyle.z,2.):floor(vStyle.z*.5);
    tip.x+=vExtra.x*sin(TURN*.25*x)*dips*mix(.35,1.1,uRelief);
    sunk=1.-(vExtra.x>0.?.28*x*x*dips:mix(.62,.62-.34*x*x,dips));
  }
  vec3 normal=normalize(vec3(tip,1.)),lamp=normalize(vec3(vLamp,.85)),halfway=normalize(lamp+vec3(0.,0.,1.));
  float lit=max(dot(normal,lamp),0.)/lamp.z,shine=max(dot(normal,halfway),0.),facing=dot(tip,vLamp);
  // Each layer throws a little shadow on the one under it.
  float ledge=1.,dark=1.-.6*uLift*(1.-small)*(.35+.65*smoothstep(-.4,.8,dot(lean,vLamp)));if(n>1.&&step_<8.)ledge=mix(1.,dark,smoothstep(max(thick*.45*uLift,aa),0.,step_));
  vec2 spot=within(7.,7.)?vec2(0.):vPoint/max(vHalf,vec2(.000001));if(within(6.,6.))spot.x=0.;
  vec3 c;vec2 grit=vPoint/.0016+vec2(vPaint.x*91.,vExtra.w*37.);float fine=1.-smoothstep(.4,1.4,px/.0016);
  if(uMade<2.5){ // Gloss
    c=ink*(.22+.78*lit)+vec3(1.,.98,.95)*(.75*pow(shine,90.)+.16*pow(shine,14.)*smoothstep(.15,.9,length(tip)));
    c+=ink*.35*pow(1.-normal.z,2.)*max(-facing,0.);
  }else if(uMade<3.5){ // Plaster
    vec3 chalk=mix(ink,vec3(dot(ink,vec3(.25,.6,.15)))*1.1+.12,.32);c=chalk*(.16+.84*pow(lit,1.35))*(1.+.16*speck(grit*.6)*fine);
  }else if(uMade<4.5){ // Gold: a bright room seen in bent metal
    vec3 metal=mix(vec3(1.,.50,.07),ink,.34);
    // The room is as wide as the picture, so a flat face still catches a streak of it, and every piece leans its own way.
    float view=dot(normal.xy,vLamp)*2.6+dot(normal.xy,vec2(-vLamp.y,vLamp.x))*1.7+dot(spot,vLamp)*.75+uLampTurn+1.1*sin(TURN*(vPlace.x+vPlace.y))+.7*sin(TURN*(2.*vPlace.x-vPlace.y)+1.)+(within(6.,7.)?0.:1.3*sin(vPaint.x*23.+vStyle.w*3.));
    float room=.5+.5*sin(view*2.4),low_=.5+.5*sin(view*5.3+1.1);
    // Dark bronze in the hollows, deep gold between, nearly white where the light sits.
    c=mix(metal*metal*vec3(.13,.07,.04),metal*vec3(1.2,.98,.8),smoothstep(.12,.82,room*.72+lit*.24))*(.72+.36*low_);
    c+=vec3(1.,.80,.42)*(.9*pow(shine,40.)*room+.95*pow(room,7.)*smoothstep(.15,.9,lit));
  }else if(uMade<5.5){ // Stained glass, lit from behind, in lead
    float lead=min(max(vPaint.z*uOutline,min(m*.09,.0045)),thick*.35),frame=1.-smoothstep(lead-aa,lead+aa,local);
    float wave=grainAt(vPoint*70.+vPaint.x*53.)+.6*grainAt(vPoint*19.+vPaint.x*17.);
    c=ink*(.62+.75*smoothstep(0.,thick,local)+.55*wave)*(1.+.3*dot(spot,vLamp));c+=vec3(1.)*.35*pow(shine,60.)*(1.-frame);
    float round_=sin(clamp(local/max(lead,.000001),0.,1.)*TURN*.5);c=mix(c,vec3(.035,.035,.045)*(.6+round_*(.8+2.2*max(facing+.4,0.))),frame);
  }else if(uMade<6.5){ // Cut paper
    c=ink*(.93+.07*lit)*(1.+.13*speck(grit*vec2(.35,.8))*fine);float rim=1.-smoothstep(0.,max(aa*2.2,.0011*(.4+uRelief)),local);c*=1.+rim*.55*clamp(dot(lean,vLamp),-.7,1.);
  }else{ // Neon
    float at_=min(thick*.42,mix(.0035,.012,uRelief)),w=max(at_*.42,aa*1.2),line=abs(local-at_),tube=exp(-line*line/(w*w)),halo=exp(-line/(w*3.2));
    c=ink*(.05+1.5*tube+.55*halo)+vec3(1.)*tube*tube*.75;sunk=mix(1.,sunk,.6);ledge=1.;
  }
  c*=ledge;
  if(meet>0.&&uMade<6.5){if(uMade>3.5&&uMade<4.5)other=c;else if(uMade>4.5&&uMade<5.5)other=vec3(.05);else other*=beside<shift?dark:1.;c=mix(c,other,meet);}
  c*=sunk*(groove?vExtra.z:1.);
  gl_FragColor=vec4(c*cover+palette(vPaint.x)*glow*.55*(1.-cover),cover+(1.-cover)*max(shade,glow*.12));
}
`;
