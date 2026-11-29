const inflatedFoldField = /* glsl */`
uniform float studioFoilMotion, studioFoilDirection, studioFoilTravel, studioFoilGather;
uniform float studioFoilDelay, studioFoilHold, studioFoilWidth;
uniform float studioFoilFlow;

float foilPacket(float x, float centre, float width) {
  float gap=(x-centre)/width;
  return exp(-gap*gap);
}

vec2 foilFrame(vec2 p) {
  vec2 axis=vec2(cos(studioFoilDirection),sin(studioFoilDirection));
  return vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x)));
}

vec2 foilFlowFrame(vec2 uv, float t, float seed, out mat2 slope) {
  float flow=studioFoilFlow*studioFoilTravel;
  float phase=t+seed;
  float across=2.7*uv.y-phase;
  float crest=5.1*uv.y+phase+.47*sin(t);
  float u=uv.x+flow*(.31*sin(across)+.083*sin(crest));
  float along=2.45*u-phase+.77;
  float tail=4.4*u-2.*t+seed;
  float v=uv.y+flow*(.28*sin(along)+.056*sin(tail));
  // Two shears let the bend pass around the surface with no coordinate flips.
  float du=flow*(.837*cos(across)+.4233*cos(crest));
  float dv=flow*(.686*cos(along)+.2464*cos(tail));
  slope=mat2(1.,dv,du,1.+du*dv);
  return vec2(u,v);
}

vec3 foilDistances(vec2 uv, float t, float seed, float curl) {
  float u=uv.x, v=uv.y, phase=t+seed;
  float travel=studioFoilTravel;
  float spine=.26*travel*sin(phase)+(.22+.23*curl)*sin(v*3.3+.75*sin(t))
    +.10*sin(v*6.+phase);
  // A secondary crease peels away from the main fold as it travels. The
  // positive separation keeps those two folds from forming a crossing grid.
  float separation=.29+.23*smoothstep(-.55,.65,sin(v*3.8-phase));
  float returnFold=.46+.19*travel*sin(t+2.6)-.32*cos(u*3.9+phase);
  return vec3(u-spine,u-spine+separation,v-returnFold);
}

vec3 foilWeights(vec2 uv, vec3 d, float width, float phase) {
  float bunch=smoothstep(-.8,mix(.9,.1,studioFoilHold),cos(phase-2.9*uv.y*studioFoilDelay));
  float gather=studioFoilMotion<.5 ? .75 : mix(.43,1.18,bunch);
  float tail=smoothstep(-.89,-.27,uv.y+.23*cos(phase));
  // Fade the returning fold as it approaches the dominant crease.
  float clear=smoothstep(width*.35,width*1.75,abs(d.x));
  return studioFoilGather*vec3(gather,.73*tail,.66*clear*(1.-.62*tail));
}
`;

export const foilDeformation = /* glsl */`
uniform float studioFoilBody;
${inflatedFoldField}

float foilValley(float d, float width) {
  float trough=foilPacket(d,0.,width);
  float shoulder=foilPacket(d,width*.7,width*.67);
  return -.25*trough+.086*shoulder;
}

vec3 studioInflatedFoil(vec3 source, float seed) {
  vec2 p=source.xy;
  float t=studioPhase, phase=t+seed, curl=studioCurl;
  mat2 flowSlope;
  vec2 frame=foilFrame(p);
  vec2 uv=foilFlowFrame(frame,t,seed,flowSlope);
  float u=uv.x, v=uv.y;
  float width=mix(.11,.30,studioFoilWidth);
  vec3 d=foilDistances(uv,t,seed,curl);
  vec3 weights=foilWeights(uv,d,width,phase);
  float compression=dot(weights,vec3(foilValley(d.x,width),foilValley(d.y,width*.75),foilValley(d.z,width*.71)));
  float lobes=.21*sin(u*3.1+v*1.3+.63*sin(phase))
    +.18*cos(v*3.7-u*1.6-phase)+.079*sin(u*4.2+v*4.8+t);
  float density=19.+10.*studioFoldFrequency;
  float accordion=.14*sin(u*density*.31-t)*(1.+.25*cos(v*4.));
  float height=studioFoilMotion<1.5 ? lobes+compression : accordion+.54*lobes;
  float depth=mix(.38,.74,studioThickness);
  float z=source.z*(depth+.10*cos(u*4.-v*2.+phase)) + studioFold*height;
  z+=curl*.13*(p.x*p.x-p.y*p.y);

  // Round rectangular outline, with small, independent changes on each edge.
  // The polynomial widens the diagonals without a pole or a UV seam.
  vec2 xy=p*(1.+.71*p.x*p.x*p.y*p.y);
  xy.x*=1.+studioAsymmetry*.14*sin(p.y*4.-phase);
  xy.x+=studioAsymmetry*.092*sin(p.y*3.1+t+seed);
  xy+=.16*(uv-frame);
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
uniform vec3 studioFoilBase, studioFoilMain, studioFoilSecondary, studioFoilHighlight, studioFoilWarm;
uniform float studioFoilLightAngle, studioFoilLightPower, studioFoilHighlightWidth, studioFoilSparkle, studioFoilGrey;
uniform float studioFoilBody, studioFoilFilm;
uniform float studioPhase, studioFold, studioCurl, studioFoldFrequency, studioFoilOptics, studioFoilDispersion, studioFoilColourTravel;
${inflatedFoldField}

vec3 foilDistanceSlopes(vec2 uv, float t, float seed, float curl) {
  float phase=t+seed;
  float spineSlope=(.22+.23*curl)*3.3*cos(uv.y*3.3+.75*sin(t))+.60*cos(uv.y*6.+phase);
  float x=clamp((sin(uv.y*3.8-phase)+.55)/1.2,0.,1.);
  float separationSlope=.23*6.*x*(1.-x)*3.8*cos(uv.y*3.8-phase)/1.2;
  return vec3(-spineSlope,-spineSlope+separationSlope,-1.248*sin(uv.x*3.9+phase));
}

vec2 foilCreaseGradient(float d, float along, vec2 across, vec2 tangent,
  float phase, float width, float density, vec2 dx, vec2 dy, out float filterWidth) {
  float c=tanh(d*8.);
  float wave=(d+.046*c)*density+1.1*sin(along*4.3+phase)+.44*sin(along*9.2-phase);
  vec2 waveGradient=across*density*(1.+.368*(1.-c*c))+
    tangent*(4.73*cos(along*4.3+phase)+4.048*cos(along*9.2-phase));
  float cells=abs(dot(waveGradient,dx))+abs(dot(waveGradient,dy));
  float pass=1.-smoothstep(.38,1.48,cells);
  float fine=1.-smoothstep(.27,1.28,2.*cells);
  float packet=foilPacket(d,0.,width);
  filterWidth=packet*cells;
  float crest=sin(wave)*pass+.17*sin(2.*wave+.4)*fine;
  float slope=cos(wave)*pass+.34*cos(2.*wave+.4)*fine;
  return packet*(slope*waveGradient-crest*(2.*d/(width*width))*across);
}

vec3 studioInflatedFoilNormal(vec3 position, vec3 normal, out float footprint) {
  footprint=0.;
  if(studioFoilMotion>1.5 || studioRidges<=0.) return normal;
  float seed=mod(studioSeed,97.)*.17, t=studioPhase;
  vec2 source=foilFrame(studioSource.xy);
  mat2 flowSlope;
  vec2 uv=foilFlowFrame(source,t,seed,flowSlope);
  float width=mix(.11,.30,studioFoilWidth);
  vec3 d=foilDistances(uv,t,seed,studioCurl);
  vec3 weight=foilWeights(uv,d,width,t+seed);
  vec3 slopes=foilDistanceSlopes(uv,t,seed,studioCurl);
  float density=31.+12.*studioFoldFrequency;
  vec2 du=flowSlope*dFdx(source), dv=flowSlope*dFdy(source);
  vec3 cells;
  // Evaluate the slope per fragment. Differencing the height in screen space
  // would give neighbouring pixels the same slope and put a grid in reflections.
  vec2 aSlope=foilCreaseGradient(d.x,uv.y,vec2(1.,slopes.x),vec2(0.,1.),t,width,density,du,dv,cells.x);
  vec2 bSlope=foilCreaseGradient(d.y,uv.y,vec2(1.,slopes.y),vec2(0.,1.),-t,width*.73,density*.94,du,dv,cells.y);
  vec2 cSlope=foilCreaseGradient(d.z,uv.x,vec2(slopes.z,1.),vec2(1.,0.),t+.8,width*.72,density*.85,du,dv,cells.z);
  vec2 heightSlope=.024*studioRidges*studioFold*(weight.x*aSlope+weight.y*bSlope+weight.z*cSlope);
  footprint=dot(weight,cells)*studioRidges*studioFold;
  float dhx=dot(heightSlope,du), dhy=dot(heightSlope,dv);
  vec3 dx=dFdx(position), dy=dFdy(position);
  vec3 a=cross(dy,normal), b=cross(normal,dx);
  float det=dot(dx,a);
  vec3 gradient=(dhx*a+dhy*b)*sign(det)/max(abs(det),1.e-10);
  return normalize(normal-gradient);
}

float foilCard(float x, float centre, float width) {
  float d=(x-centre)/width;
  return exp(-d*d);
}

vec3 foilThroughLight(vec2 p) {
  float bluePool=.5+.5*sin(4.2*p.x+2.4*sin(2.1*p.y));
  float cyan=smoothstep(.56,.99,bluePool);
  float rose=smoothstep(.21,.86,p.y+.27*sin(4.4*p.x));
  float warm=smoothstep(.28,.68,p.x-.68*p.y);
  vec3 light=mix(studioFoilBase,studioFoilMain,.83*cyan);
  light=mix(light,studioFoilSecondary,.69*rose);
  light=mix(light,studioFoilHighlight,.54*warm);
  if(studioFoilColourTravel<=0.) return light;

  // Move coloured pools through the bent-ray coordinates. Their positions
  // wrap continuously, while the silver key remains tied to the fold normals.
  float phase=studioPhase+.63*sin(2.4*p.y)+.46*cos(2.3*p.x);
  float ribbon=2.8*p.x-1.74*p.y-phase;
  float amber=smoothstep(.04,.79,cos(ribbon));
  float pink=smoothstep(.16,.91,cos(ribbon+1.66));
  float aqua=smoothstep(-.22,.87,cos(ribbon-2.06+sin(3.1*p.y)));
  float warmPass=mix(.28,1.,smoothstep(-.69,.68,cos(studioPhase-.87)));
  float pinkPass=mix(.42,1.,smoothstep(-.68,.77,cos(studioPhase-2.6)));
  vec3 moving=mix(studioFoilBase,studioFoilMain,.83*aqua);
  moving=mix(moving,studioFoilSecondary,.91*pink*pinkPass);
  moving=mix(moving,studioFoilWarm*vec3(1.08,.88,1.),.93*amber*warmPass);
  vec3 overlap=sqrt(studioFoilWarm*studioFoilMain);
  moving=mix(moving,overlap,.32*warmPass*smoothstep(.10,.33,amber*aqua));
  return mix(light,moving,studioFoilColourTravel);
}

vec3 studioInflatedFoilLight(vec3 normal, vec3 view, vec2 axis, float width) {
  vec3 reflected=reflect(-view,normal);
  vec2 up=vec2(-axis.y,axis.x);
  float across=dot(reflected.xy,axis), vertical=dot(reflected.xy,up);
  float ndv=clamp(dot(normal,view),0.,1.);
  float grazing=pow(1.-ndv,3.);

  // Follow the bent ray into a virtual coloured environment. Travel scales
  // with the local chord through the body, so the tint separates from the
  // surface reflection and feels embedded in the thicker areas.
  vec3 bent=refract(-view,normal,1./1.42);
  float chord=(.26+.74*abs(studioSource.z))*studioFoilOptics;
  vec2 ray=vec2(dot(bent.xy,axis),dot(bent.xy,up));
  vec2 p=.93*ray+chord*(ray*1.42+studioSource.xy*.62);
  vec2 fringe=studioFoilDispersion*(.018+.055*grazing)*vec2(1.,.56);
  vec3 body=vec3(foilThroughLight(p-fringe).r,foilThroughLight(p).g,foilThroughLight(p+fringe).b);
  float absorb=exp(-chord*(.31+.39*body.g));

  float key=foilCard(vertical+.22*across,.60,width*.89)*smoothstep(-.69,-.12,across);
  float fill=foilCard(across-.42*vertical,-.64,width*.82)*(1.-smoothstep(-.23,.74,vertical));
  float kick=foilCard(vertical-.36*across,-.57,width*.29)*smoothstep(-.45,.78,across);
  float film=11.6*(1.-ndv)+2.2*vertical+2.4*studioSource.y;
  film+=studioFoilColourTravel*1.3*sin(studioPhase-3.1*studioSource.y);
  vec3 spectrum=.52+.48*cos(film+vec3(0.,4.18,2.09));
  vec3 rim=mix(studioFoilHighlight,spectrum,studioFoilFilm*.81);
  vec3 keyTint=mix(studioFoilHighlight,studioFoilHighlight*vec3(1.,.72,.37),
    .42*studioFoilFilm*smoothstep(-.12,.54,across));
  float movingKey=smoothstep(-.16,.86,cos(studioPhase-2.4*across+1.45*vertical));
  keyTint=mix(keyTint,studioFoilWarm,.63*studioFoilColourTravel*movingKey);
  vec3 reflectedLight=.93*keyTint*key+.50*studioFoilHighlight*fill+rim*(.29*kick+.44*grazing);
  float fresnel=.14+.86*grazing;
  return (body * absorb * (.84-.22*fresnel)+reflectedLight)*studioFoilLightPower;
}

vec3 studioFoilLight(vec3 normal, vec3 view, float roughness, float footprint) {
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
  bool inflated=studioFoilBody>.5;
  vec2 grid=studioSource.xy*(inflated ? 69. : 76.);
  vec2 cell=floor(grid);
  float hash=fract(sin(dot(cell,vec2(143.17,81.37))+studioSeed)*43758.54);
  vec2 shift=inflated ? vec2(fract(hash*97.4),fract(hash*73.7))*.46+.27 : vec2(.5);
  vec2 fleck=(fract(grid)-shift)*(inflated ? vec2(.81,1.31) : vec2(1.));
  float radius=inflated ? mix(.17,.29,fract(hash*234.3)) : .18;
  float spots=(1.-smoothstep(.065,radius,length(fleck)))*step(inflated ? .968 : .94,hash);
  spots*=1.-smoothstep(.33,.83,max(fwidth(grid.x),fwidth(grid.y)));
  float sparkle=spots*studioFoilSparkle*(.22+1.35*strip+.43*grazing);
  if(inflated) {
    // Broaden sharp cards where the normal varies rapidly inside a pixel.
    // Tight folds keep their colour without producing subpixel glitter.
    float filteredWidth=width+.10*smoothstep(.12,.65,footprint);
    return studioInflatedFoilLight(normal,view,axis,filteredWidth)
      +sparkle*mix(studioFoilHighlight,vec3(.63,.88,1.),fract(hash*249.))*2.25;
  }
  return cards*studioFoilLightPower+sparkle*studioFoilHighlight;
}
`;

export const foilBackgroundFragment = /* glsl */`
varying vec2 vUv;
uniform vec3 uStart, uEnd;
uniform vec3 uRose, uAqua;
uniform vec2 uDirection;
uniform float uOpacity, uBody, uPhase, uColourTravel;
void main(){
  float axis=dot(vUv-.5,uDirection);
  float field=.19*sin(vUv.y*6.3-uPhase)+.21*cos(vUv.x*5.5+uPhase)+.13*cos(uPhase);
  float t=uBody>.5 ? smoothstep(.09,.53,axis+field) : smoothstep(-.63,.63,axis);
  vec3 backdrop=mix(uStart,uEnd,t);
  if(uBody>.5 && uColourTravel>0.) {
    float drift=uPhase+2.9*vUv.x-3.7*vUv.y+uDirection.x;
    float rose=smoothstep(.11,.89,sin(drift));
    float aqua=smoothstep(.36,.91,sin(drift-2.15));
    vec3 light=mix(mix(uStart,uAqua,aqua),uRose,rose);
    float amber=smoothstep(.03,.63,axis+field+.19*cos(drift+.78));
    backdrop=mix(backdrop,mix(light,uEnd,amber),uColourTravel);
  }
  gl_FragColor=vec4(backdrop*uOpacity,uOpacity);
}
`;
