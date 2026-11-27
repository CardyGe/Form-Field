export const foilDeformation = /* glsl */`
uniform float studioFoilMotion, studioFoilDirection, studioFoilTravel, studioFoilGather;
uniform float studioFoilDelay, studioFoilHold, studioFoilWidth;
uniform float studioFoilBody;

float foilPacket(float x, float centre, float width) {
  float gap=(x-centre)/width;
  return exp(-gap*gap);
}

float foilValley(float u, float v, float centre, float phase, float width, float density) {
  float d=u-centre;
  float pocket=foilPacket(d,0.,width);
  // A broad trough compresses into several much narrower adjacent ridges.
  float bands=density*(d+.052*tanh(d*7.))+phase;
  return pocket*(-.19+.038*sin(bands)+.009*sin(2.*bands+.5))*mix(.64,1.,.5+.5*cos(2.4*v));
}

vec3 studioInflatedFoil(vec3 source, float seed) {
  vec2 p=source.xy;
  float r2=dot(p,p), t=studioPhase, phase=t+seed;
  vec2 direction=vec2(cos(studioFoilDirection),sin(studioFoilDirection));
  float u=dot(p,direction), v=dot(p,vec2(-direction.y,direction.x));
  float delay=studioFoilDelay;
  float travel=studioFoilTravel;
  float curl=studioCurl;
  float bunch=smoothstep(-.8,mix(.9,.1,studioFoilHold),cos(phase-2.9*v*delay));
  float density=19.+10.*studioFoldFrequency;
  float width=mix(.12,.32,studioFoilWidth);
  float spine=.27*travel*sin(phase)+(.24+.19*curl)*sin(v*3.6+.75*sin(t));
  float flank=-.5+.21*travel*cos(phase+1.9)+.21*sin(v*4.1-t);
  float crossFold=.53+.19*travel*sin(t+2.6)-.23*cos(u*4.6+phase);
  float compression=foilValley(u,v,spine,phase,width,density)
    +.74*foilValley(u,v,flank,-phase,width*.73,density*.95)
    +.58*foilValley(v,u,crossFold,t+.8,width*.67,density*.85);
  float lobes=.21*sin(u*3.1+v*1.3+.63*sin(phase))
    +.19*cos(v*4.1-u*1.6-phase)+.105*sin(u*4.2+v*4.8+t);
  float accordion=.14*sin(u*density*.31-t)*(1.+.25*cos(v*4.));
  float rolling=lobes+.72*studioFoilGather*compression;
  float gathering=lobes+studioFoilGather*compression*mix(.46,1.22,bunch);
  float height=studioFoilMotion<.5 ? rolling : studioFoilMotion<1.5 ? gathering : accordion+.54*lobes;
  float depth=mix(.38,.74,studioThickness);
  float z=source.z*(depth+.10*cos(u*4.-v*2.+phase)) + studioFold*height;
  z+=curl*.13*(p.x*p.x-p.y*p.y);

  // Round rectangular outline, with small, independent changes on each edge.
  // The polynomial widens the diagonals without a pole or a UV seam.
  vec2 xy=p*(1.+.71*p.x*p.x*p.y*p.y);
  xy.x*=1.+studioAsymmetry*.14*sin(p.y*4.-phase);
  xy.x+=studioAsymmetry*.092*sin(p.y*3.1+t+seed);
  xy.y*=studioStretch;
  return vec3(xy,z);
}

vec3 studioFoil(vec3 source, float seed) {
  if(studioFoilBody>.5) return studioInflatedFoil(source,seed);
  vec2 p=source.xy;
  float t=studioPhase;
  float angle=studioFoilDirection;
  vec2 axis=vec2(cos(angle),sin(angle));
  float u=dot(p,axis), v=dot(p,vec2(-axis.y,axis.x));
  float travel=studioFoilTravel;
  float delay=studioFoilDelay;
  float accordion=step(1.5,studioFoilMotion);
  float gather=studioFoilGather;
  float skew=sin(2.9*v+seed+t)*.18+sin(5.1*v-.5*seed-t)*.07;
  float sweep=u+(1.-accordion)*skew;
  float bunch=sin(t-v*(.7+2.4*delay)+seed);
  float build=smoothstep(-.8,mix(.9,.0,studioFoilHold),bunch);
  float centre=.52*travel*sin(t+seed+v*delay);
  float second=-.58+.38*travel*cos(t+2.6-v*(.7+delay));
  float width=mix(.13,.39,studioFoilWidth);
  float primary=foilPacket(sweep,centre,width);
  float secondary=foilPacket(sweep,second,width*.84);
  float density=mix(12.,29.,clamp((studioFoldFrequency-.5)/1.5,0.,1.));
  float compact=sweep+.15*gather*tanh((sweep-centre)*5.);
  float pleatPhase=density*compact-t+1.2*sin(v*2.2+seed);
  float ripple=sin(pleatPhase)+.28*sin(2.*pleatPhase-.72);
  float crease=primary*(.4+.6*build)*ripple+
    .64*secondary*(.55+.45*cos(t+v*delay))*sin(pleatPhase+.8+v*1.8);
  float broad=sin(4.2*sweep+1.4*sin(v*2.1-t+seed)-t)
    +.62*sin(4.5*v+2.4*sweep+seed+t)+.24*cos(3.2*v-3.7*sweep-t);
  float rolling=.19*broad+.14*gather*build*primary+.077*gather*crease;
  float clustered=.11*broad+.24*gather*build*primary+.125*gather*crease*build;

  float front=.65*travel*sin(t-v*delay*.35);
  float passage=foilPacket(sweep,front,mix(.36,.75,studioFoilWidth));
  float pleat=density*.78*sweep-t+gather*1.45*sin(t-v*delay);
  float ordered=(.04+.13*passage*mix(.7,build,gather))*(sin(pleat)+.24*sin(2.*pleat))
    +.09*sin(3.6*sweep-t);
  float height=studioFoilMotion<.5 ? rolling : studioFoilMotion<1.5 ? clustered : ordered;

  // Each face is a height field over the same XY coordinates. Positive
  // thickness keeps the front and back apart through every fold.
  float z=studioFold*height + source.z*mix(.019,.12,studioThickness);
  z+=studioCurl*(.21*(p.x*p.x-p.y*p.y)+.10*p.x*p.y);
  // Round off the card-like silhouette, and let its edges flex asymmetrically.
  vec2 xy=p*(1.-.14*p.yx*p.yx);
  xy.x+=studioAsymmetry*(.19*p.y*p.y+.09*sin(3.1*p.y+t+seed));
  xy.x*=mix(1.,1.19,accordion);
  xy.y*=studioStretch;
  return vec3(xy,z);
}

vec3 studioFoilNormal(vec3 source, vec3 face) {
  const float e=.001;
  vec3 tangent=abs(face.x)>.5 ? vec3(0,1,0) : vec3(1,0,0);
  vec3 bitangent=cross(face,tangent);
  vec3 a=studioDeform(source+tangent*e)-studioDeform(source-tangent*e);
  vec3 b=studioDeform(source+bitangent*e)-studioDeform(source-bitangent*e);
  return studioSafeNormal(cross(a,b),face);
}
`;

export const foilReflection = /* glsl */`
uniform vec3 studioFoilBase, studioFoilMain, studioFoilSecondary, studioFoilHighlight;
uniform float studioFoilLightAngle, studioFoilLightPower, studioFoilHighlightWidth, studioFoilSparkle, studioFoilGrey;
uniform float studioFoilBody, studioFoilFilm;

float foilCard(float x, float centre, float width) {
  float d=(x-centre)/width;
  return exp(-d*d);
}

vec3 studioFoilLight(vec3 normal, vec3 view, float roughness) {
  vec3 r=reflect(-view,normal);
  vec2 axis=vec2(cos(studioFoilLightAngle),sin(studioFoilLightAngle));
  float across=dot(r.xy,axis);
  float vertical=dot(r.xy,vec2(-axis.y,axis.x));
  float wrap=smoothstep(-.48,.64,across+.45*vertical);
  float width=mix(.045,.38,studioFoilHighlightWidth)+.25*roughness;
  float strip=exp(-pow(abs(vertical-.55+.25*across)/width,2.));
  float grazing=pow(1.-max(0.,dot(normal,view)),2.7);
  vec3 cards=mix(studioFoilMain,studioFoilSecondary,wrap)*(.31+.39*wrap+.20*grazing)
    +studioFoilHighlight*(1.02*strip+.31*grazing);
  vec2 grid=studioSource.xy*76.;
  vec2 cell=floor(grid);
  float hash=fract(sin(dot(cell,vec2(143.17,81.37))+studioSeed)*43758.54);
  float spots=(1.-smoothstep(.065,.18,length(fract(grid)-.5)))*step(.94,hash);
  spots*=1.-smoothstep(.33,.83,max(fwidth(grid.x),fwidth(grid.y)));
  float sparkle=spots*studioFoilSparkle*(.22+1.35*strip+.43*grazing);
  if(studioFoilBody>.5) {
    // Directional studio colours seen through a shallow optical layer. The
    // bent ray samples an analytic environment and keeps the main pass opaque.
    vec3 bent=refract(-view,normal,.73);
    float pool=dot(bent.xy,axis)*2.4+.55*vertical+.75*studioSource.y;
    float tint=.5+.5*sin(pool*3.1+1.8*across);
    vec3 body=mix(studioFoilBase,studioFoilMain,.84*smoothstep(.55,.97,tint));
    body=mix(body,studioFoilSecondary,.78*smoothstep(.58,.91,vertical+.55*across));
    float card=foilCard(vertical+.24*across,.62,width*1.21);
    float fill=foilCard(across-.5*vertical,-.68,width*1.07);
    float ndv=max(0.,dot(normal,view));
    float film=9.4*(1.-ndv)+2.6*vertical+2.3*studioSource.y;
    vec3 spectrum=.51+.49*cos(film+vec3(0.,4.18,2.09));
    vec3 rim=mix(studioFoilHighlight,spectrum,studioFoilFilm*.76);
    float edge=pow(1.-ndv,3.2);
    return (body*(.52+.23*edge)
      +studioFoilHighlight*(.95*card+.43*fill)
      +rim*(.64*edge+.21*studioFoilFilm*fill))*studioFoilLightPower
      +sparkle*2.5*studioFoilHighlight;
  }
  return cards*studioFoilLightPower+sparkle*studioFoilHighlight;
}
`;

export const foilBackgroundFragment = /* glsl */`
varying vec2 vUv;
uniform vec3 uStart, uEnd;
uniform vec2 uDirection;
uniform float uOpacity, uBody, uPhase;
void main(){
  float axis=dot(vUv-.5,uDirection);
  float field=.19*sin(vUv.y*6.3-uPhase)+.21*cos(vUv.x*5.5+uPhase)+.13*cos(uPhase);
  float t=uBody>.5 ? smoothstep(.09,.53,axis+field) : smoothstep(-.63,.63,axis);
  gl_FragColor=vec4(mix(uStart,uEnd,t)*uOpacity,uOpacity);
}
`;
