export const foilDeformation = /* glsl */`
uniform float studioFoilMotion, studioFoilDirection, studioFoilTravel, studioFoilGather;
uniform float studioFoilDelay, studioFoilHold, studioFoilWidth;

float foilPacket(float x, float centre, float width) {
  float gap=(x-centre)/width;
  return exp(-gap*gap);
}

vec3 studioFoil(vec3 source, float seed) {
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
uniform vec3 studioFoilMain, studioFoilSecondary, studioFoilHighlight;
uniform float studioFoilLightAngle, studioFoilLightPower, studioFoilHighlightWidth, studioFoilSparkle, studioFoilGrey;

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
  return cards*studioFoilLightPower+sparkle*studioFoilHighlight;
}
`;

export const foilBackgroundFragment = /* glsl */`
varying vec2 vUv;
uniform vec3 uStart, uEnd;
uniform vec2 uDirection;
uniform float uOpacity;
void main(){
  float t=smoothstep(-.63,.63,dot(vUv-.5,uDirection));
  gl_FragColor=vec4(mix(uStart,uEnd,t)*uOpacity,uOpacity);
}
`;
