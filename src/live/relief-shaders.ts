// Four travelling crests, in +x, -x, +y and -y. Each transports its own
// height, so opposed gestures can cross without changing each other's course.
export const sweepFragment = /* glsl */`
uniform sampler2D uState, uFlow;
uniform float uStep, uReach, uSettle, uFresh;
void main() {
  vec2 travel = uStep * uReach * vec2(.32, .57);
  vec4 wave = vec4(
    texture2D(uState, vUv - vec2(travel.x, 0.)).r,
    texture2D(uState, vUv + vec2(travel.x, 0.)).g,
    texture2D(uState, vUv - vec2(0., travel.y)).b,
    texture2D(uState, vUv + vec2(0., travel.y)).a
  ) * exp(-3.5 * uStep / uSettle);
  if (uFresh > .5) {
    vec3 flow = texture2D(uFlow, vUv).rgb;
    vec2 shift = flow.xy * vec2(160., 90.);
    float strength = smoothstep(.018, .55, flow.b) * smoothstep(.025, .65, length(shift));
    vec2 dir = shift / max(.001, abs(shift.x) + abs(shift.y));
    vec4 push = max(vec4(dir.x, -dir.x, dir.y, -dir.y), vec4(0.)) * strength;
    wave += (1. - wave) * push * .7;
  }
  gl_FragColor = wave;
}`;

// Cardinal crests bounce at the boundary. Each backward lookup follows
// exactly one ray, exchanging directions once if it crosses an edge.
export const ricochetFragment = /* glsl */`
uniform sampler2D uState, uFlow;
uniform float uStep, uReach, uSettle, uFresh;

float bounce(vec2 p, int axis, bool positive, float distance) {
  p[axis] += positive ? -distance : distance;
  bool crossed = p[axis] < 0. || p[axis] > 1.;
  p[axis] = 1.-abs(1.-abs(p[axis]));
  vec4 old = texture2D(uState,p);
  int channel = 2*axis + ((positive != crossed) ? 0 : 1);
  return old[channel]*(crossed ? .78 : 1.);
}

void main() {
  vec2 travel = uStep*1.24*uReach*vec2(1.,16./9.);
  vec4 wave = vec4(
    bounce(vUv,0,true,travel.x), bounce(vUv,0,false,travel.x),
    bounce(vUv,1,true,travel.y), bounce(vUv,1,false,travel.y)
  )*exp(-1.52*uStep/uSettle);
  if (uFresh > .5) {
    vec3 movement = texture2D(uFlow,vUv).rgb;
    vec2 speed = movement.xy*vec2(160.,90.);
    float strength = smoothstep(.025,.40,movement.b)*smoothstep(.075,.85,length(speed));
    vec4 heading = max(vec4(speed.x,-speed.x,speed.y,-speed.y),0.);
    heading *= heading;
    heading /= max(.0001,dot(heading,vec4(1.)));
    wave += (1.-wave)*heading*strength*.86;
  }
  gl_FragColor = wave;
}`;

// A damped membrane. R carries height and G carries velocity in units per second.
// The renderer splits long frames so a wave travels less than .65 cells per step.
export const rippleFragment = /* glsl */`
uniform sampler2D uState, uFlow;
uniform float uStep, uReach, uSettle, uFresh;
void main() {
  vec2 cell = vec2(1./160., 1./90.);
  vec2 prev = texture2D(uState,vUv).rg;
  float lap = texture2D(uState,vUv+vec2(cell.x,0.)).r + texture2D(uState,vUv-vec2(cell.x,0.)).r
    + texture2D(uState,vUv+vec2(0.,cell.y)).r + texture2D(uState,vUv-vec2(0.,cell.y)).r - 4.*prev.x;
  float speed = 52.*uReach;
  float v = prev.y + (speed*speed*lap - 86.*prev.x)*uStep;
  if (uFresh > .5) {
    vec3 flow = texture2D(uFlow,vUv).rgb;
    v += 2.8*smoothstep(.018,.55,flow.b)*smoothstep(.025,.65,length(flow.xy*vec2(160.,90.)));
  }
  float damp = exp(-3.5*uStep/uSettle);
  v *= damp;
  gl_FragColor = vec4((prev.x + uStep*v)*damp, v, 0., 0.);
}`;

// Local spring-loaded shutters. A deliberate gesture holds the shutter open,
// then the spring returns it with a small overshoot when the timer expires.
export const latchFragment = /* glsl */`
uniform sampler2D uState, uFlow;
uniform float uStep, uReach, uSettle, uFresh;
void main() {
  vec4 shutter = texture2D(uState,vUv);
  float hold = max(0.,shutter.b-uStep);
  float side = shutter.a;
  if (uFresh > .5) {
    vec2 span = vec2(.035,.062)*uReach;
    vec3 best = texture2D(uFlow,vUv).rgb;
    for(int i=0; i<4; i++) {
      vec2 offset = i<2 ? vec2(i==0 ? span.x : -span.x,0.) : vec2(0.,i==2 ? span.y : -span.y);
      vec3 f = texture2D(uFlow,vUv+offset).rgb;
      if(f.b > best.b) best = f;
    }
    vec2 direction = best.xy*vec2(160.,90.);
    if(best.b>.11 && length(direction)>.12) {
      if(hold<=0.) side = dot(direction,vec2(1.,.75))<0. ? -1. : 1.;
      hold = uSettle;
    }
  }
  float target = hold>0. ? side : 0.;
  float velocity = (shutter.g + (target-shutter.r)*480.*uStep)*exp(-16.*uStep);
  gl_FragColor = vec4(shutter.r+velocity*uStep,velocity,hold,side);
}`;

// R is the current body imprint. G/B carry inward sweeps from either side
// of the play area, and A holds the light where those sweeps meet.
export const audienceFragment = /* glsl */`
uniform sampler2D uPrevious, uPeople, uFlow;
uniform float uStep, uFresh;
uniform vec4 uBox;

float mask(vec2 p) { return texture2D(uPeople,p).r; }
void main() {
  vec2 p = vUv;
  vec2 margin = vec2(.012,.021);
  float model = max(mask(p), .70*max(
    max(mask(p+vec2(margin.x,0.)),mask(p-vec2(margin.x,0.))),
    max(mask(p+vec2(0.,margin.y)),mask(p-vec2(0.,margin.y)))));
  float body = smoothstep(.23,.64,model);
  float x = (p.x-uBox.x)/max(.01,uBox.y-uBox.x);
  float travel = .50*uStep*(uBox.y-uBox.x);
  vec2 left = p-vec2(travel,0.), right = p+vec2(travel,0.);
  vec2 waves = vec2(texture2D(uPrevious,left).g,texture2D(uPrevious,right).b);
  waves *= exp(-2.2*uStep);
  if (uFresh > .5) {
    vec3 movement = texture2D(uFlow,p).rgb;
    float strength = smoothstep(.02,.22,movement.b)*smoothstep(.09,.43,model);
    vec2 inward = vec2(movement.x,-movement.x);
    vec2 zones = vec2(1.-smoothstep(.39,.46,x),smoothstep(.54,.61,x));
    vec2 pulse = smoothstep(vec2(.0006),vec2(.007),inward)*zones*strength;
    waves += (1.-waves)*pulse*.72;
  }
  float centre = smoothstep(.29,.45,x)*(1.-smoothstep(.55,.71,x));
  float meet = smoothstep(.022,.145,min(waves.x,waves.y))*centre;
  float glow = max(meet,texture2D(uPrevious,p).a*exp(-4.5*uStep));
  gl_FragColor = vec4(body,waves,glow);
}`;

export const reliefVertex = /* glsl */`
attribute vec3 aInstance;
attribute float aFinish;
uniform sampler2D uState, uAudience, uBody;
uniform bool uBodyImprint;
uniform float uDepth, uPitch, uTime;
uniform int uSurface, uMotion;
varying vec3 vWorld, vNormal;
varying float vFinish, vTurn, vEnergy;
varying vec2 vTape;
varying vec2 vAudiencePoint;
varying float vWeft, vCrimp;

float collision(vec4 wave) {
  return max(min(wave.r,wave.g),min(wave.b,wave.a));
}
vec3 gesture(vec2 panel) {
  vec2 st = panel / vec2(16.,9.) + .5, blur = vec2(.012,.023);
  vec4 f = .4*texture2D(uState,st) + .15*(
    texture2D(uState,st+vec2(blur.x,0.)) + texture2D(uState,st-vec2(blur.x,0.)) +
    texture2D(uState,st+vec2(0.,blur.y)) + texture2D(uState,st-vec2(0.,blur.y)));
  if (uMotion == 2) return vec3(f.x,abs(f.x),abs(f.x))*uDepth;
  if (uMotion == 1) {
    float crest = tanh(f.x*2.8)*uDepth;
    return vec3(crest, crest, abs(crest));
  }
  if (uMotion == 3) {
    float crest = max(max(f.r,f.g),max(f.b,f.a));
    float clash = smoothstep(.055,.38,collision(f));
    float roll = tanh(2.3*(f.r-f.g) + 1.75*(f.b-f.a));
    return vec3(roll+.24*clash, min(1.35,.85*crest+.68*clash), min(1.,crest+.4*clash))*uDepth;
  }
  float turn = tanh(1.8*(f.r-f.g) + 1.5*(f.b-f.a))*uDepth;
  float lift = min(1.,dot(f,vec4(1.)))*uDepth;
  return vec3(turn,lift,lift);
}
vec4 audience(vec2 panel) {
  return uBodyImprint ? texture2D(uAudience,panel/vec2(16.,9.)+.5) : vec4(0.);
}
// How the wall answers whoever stands at it: they press out of it, and rings of leaning plates run away from them.
// xy: lean across and up. z: rise. w: distance from the outline.
vec4 body(vec2 panel) {
  vec4 b = texture2D(uBody,panel/vec2(16.,9.)+.5);
  float out_ = max(b.r,0.), clear = smoothstep(0.,.05,b.r);
  float slope = smoothstep(-.09,-.01,b.r)*smoothstep(.05,0.,b.r);
  float ring = sin(b.r*25.-uTime*3.1), fall = exp(-out_*2.3);
  float lean = b.a*(.52*slope + clear*fall*(.36*ring+.30*exp(-out_*7.)));
  float rise = b.a*(.62*smoothstep(.03,-.055,b.r) + .13*clear*fall*(1.+sin(b.r*25.-uTime*3.1+1.4)));
  // With nobody near, a slow swell keeps the wall alive.
  vec2 p = panel*.42;
  vec2 swell = vec2(sin(p.x*1.3+.9*sin(p.y+uTime*.17)-uTime*.38), sin(p.y*1.7-.8*sin(p.x*.8-uTime*.13)+uTime*.31));
  swell *= .30*(1.-.85*b.a*exp(-out_*1.4));
  return vec4((vec2(b.y,b.z)*lean+swell)*uDepth, (rise+.10*swell.x*swell.y)*uDepth, b.r);
}
vec3 movement(vec2 panel) {
  vec4 a = audience(panel);
  vec4 b = body(panel);
  // Gestures ruffle the wall around people, not the figure itself: its plates would turn edge-on and leave holes in it.
  float calm = 1.-.8*texture2D(uBody,panel/vec2(16.,9.)+.5).a*smoothstep(.09,-.01,b.w);
  return gesture(panel)*vec3(calm,calm,1.) + vec3(b.x+.29*a.a, b.z+.55*a.a, .22*a.a);
}
float restAngle(vec2 p) {
  float spine = p.y - .24*p.x - .8*sin(p.x*.55);
  return .19*exp(-.60*spine*spine)-.075;
}

// Local ribbon axes rotate together, keeping the horizontal weft front-facing.
vec2 orient(vec2 p) { return aInstance.z > .5 ? vec2(-p.y,p.x) : p; }
vec3 ribbon(float along, out float angle, out vec3 motion) {
  vec2 panel = aInstance.xy + orient(vec2(0.,along));
  motion = movement(panel);
  float rest = restAngle(panel);
  angle = rest + 1.05*tanh(1.12*motion.x);
  float c=cos(angle), s=sin(angle);
  vec2 face = panel + orient(vec2(position.x*c + position.z*s + .20*motion.x,0.));
  float rise = -position.x*s + position.z*c + .80*motion.y + rest*.5;
  return vec3(face,rise);
}
// A 2/2 twill. Crossing phase is measured on the strand centreline and
// held across its width. Opposite directions share the same sheet deformation.
float crimp(float along) {
  vec2 centreline = aInstance.xy + orient(vec2(0.,along));
  vec2 crossing = (centreline + vec2(8.,4.5))/uPitch-.5;
  float level = cos(1.5707963*(crossing.x-crossing.y)+.7853982);
  return mix(1.,-1.,aInstance.z)*(2.*smoothstep(-.64,.64,level)-1.);
}
vec3 sheet(vec2 p, vec3 motion) {
  float fold = .14*sin(.43*p.x+.39*p.y) + .09*sin(.85*p.y-.29*p.x);
  return vec3(p+vec2(.18*motion.x,.09*motion.y), fold+.98*motion.y);
}
void weave(float along, out vec3 motion) {
  vec2 p = aInstance.xy + orient(vec2(position.x,along));
  const float d = .055;
  vec2 acrossStep = orient(vec2(d,0.)), alongStep = orient(vec2(0.,d));
  motion = movement(p);
  vec3 sheetOrigin = sheet(p,motion);
  vec3 across = sheet(p+acrossStep,movement(p+acrossStep))-sheetOrigin;
  vec3 tangent = sheet(p+alongStep,movement(p+alongStep))-sheetOrigin;
  float level = crimp(along);
  float crimpHeight = .089*uPitch;
  tangent.z += crimpHeight*(crimp(along+d)-level);
  // Convert the tape profile's normal to a tangent across the deformed face.
  across = across*normal.z - vec3(0.,0.,d*normal.x);
  vNormal = normalize(cross(across,tangent));
  vWorld = sheetOrigin+vec3(0.,0.,crimpHeight*level+position.z);
  vTape = vec2(position.x/uPitch,along/uPitch);
  vWeft = aInstance.z;
  vCrimp = level;
}
vec3 hinge(vec3 p, float tilt, float yaw) {
  vec3 q = vec3(p.x, cos(tilt)*p.y-sin(tilt)*p.z, sin(tilt)*p.y+cos(tilt)*p.z);
  return vec3(cos(yaw)*q.x+sin(yaw)*q.z, q.y, -sin(yaw)*q.x+cos(yaw)*q.z);
}
void main() {
  vec3 motion;
  vTape = vec2(0.); vWeft = 0.; vCrimp = 0.;
  float along = position.y*mix(9.,16.,aInstance.z);
  vAudiencePoint = aInstance.xy + (uSurface == 1 ? position.xy : orient(vec2(position.x,along)));
  if (uSurface == 2) {
    weave(along,motion);
  } else if (uSurface == 1) {
    vec2 centre = aInstance.xy;
    motion = movement(centre);
    float yaw = restAngle(centre) + .14*sin(1.2*centre.x+.65*centre.y) + .82*motion.x;
    // Plates lean up or down by the way out of the person, not by their rise, which would turn them all one way.
    vec4 b = body(centre);
    float tilt = .16*sin(.53*centre.x-.77*centre.y) - .96*(motion.y-b.z) - .85*b.y;
    vec3 pin = vec3(0.,.77*aInstance.z,0.);
    vWorld = vec3(centre, .32*motion.y) + pin + hinge(position-pin,tilt,yaw);
    vNormal = hinge(normal,tilt,yaw);
  } else {
    float angle, unusedAngle;
    vec3 unusedMotion;
    vWorld = ribbon(along,angle,motion);
    vec3 dy = ribbon(along+.06,unusedAngle,unusedMotion)-ribbon(along-.06,unusedAngle,unusedMotion);
    vec3 dx = vec3(orient(vec2(normal.z*cos(angle)-normal.x*sin(angle),0.)), -normal.z*sin(angle)-normal.x*cos(angle));
    vNormal = normalize(cross(dx,dy));
  }
  vFinish = aFinish; vTurn = motion.x; vEnergy = motion.z;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(vWorld,1.);
}`;

export const reliefFragment = /* glsl */`
varying vec3 vWorld, vNormal;
varying float vFinish, vTurn, vEnergy;
varying vec2 vTape;
varying vec2 vAudiencePoint;
varying float vWeft, vCrimp;
uniform int uFinish, uSurface, uMotion;
uniform float uEdgeLight;
uniform sampler2D uAudience, uState, uBody;
uniform float uTime;
uniform bool uBodyImprint, uUsePalette;
uniform vec3 uPalette[6];
uniform vec2 uLight;
float square(float x) { return x*x; }
float filament(float phase) {
  return cos(phase*6.2831853)*(1.-smoothstep(.24,.62,fwidth(phase)));
}
vec3 wovenFinish(vec3 n) {
  vec2 across = mix(vec2(1.,0.),vec2(0.,-1.),vWeft);
  vec2 along = vec2(-across.y,across.x);
  vec2 lightXY = uLight*.37 + vec2(-.12,.19);
  float crossSlope = dot(n.xy-lightXY,across);
  float lengthSlope = dot(n.xy-lightXY,along);
  // A long satin highlight stretches with the filaments and widens over a fold.
  float sheen = exp(-10.*square(crossSlope)-1.5*square(lengthSlope));
  float glint = exp(-58.*square(crossSlope+.06)-4.*square(lengthSlope));
  float cord = filament(vTape.x*10.+.19*sin(vTape.x*34.)+.08*sin(vTape.y*2.4));
  float thread = filament(vTape.x*31.+.12*sin(vTape.y*3.4));
  float ply = filament(vTape.x*19.+.13*sin(vTape.y*2.8));
  float fleck = filament(vTape.y*46.+vTape.x*9.);
  float selvedge = smoothstep(.342,.411,abs(vTape.x));
  float seam = smoothstep(-.93,.27,vCrimp);
  float lift = smoothstep(.035,.87,vEnergy);
  float broadLight = .72+.28*sin(.41*vWorld.x-.34*vWorld.y+.9);
  float keyLight = .66+.34*cos(.25*vWorld.x+.48*vWorld.y-.55);
  float under = 1.-seam;
  vec3 base = mix(vec3(.10,.15,.19),vec3(.14,.19,.24),vWeft);
  vec3 lustre = vec3(.70,.79,.86);
  vec3 accent = vec3(.64,.32,.14);
  if (uFinish == 1) {
    base = mix(vec3(.24,.099,.019),vec3(.14,.055,.013),vWeft);
    lustre = vec3(.96,.71,.32);
    accent = vec3(.87,.58,.24);
  } else if (uFinish == 2) {
    base = mix(vec3(.41,.44,.49),vec3(.39,.34,.38),vWeft);
    lustre = vec3(.64,.72,.77);
    accent = vec3(.61,.70,.84);
  } else if (uFinish == 3) {
    float shift = .5+.5*sin(5.1*crossSlope+.45*lengthSlope+.36*vWorld.y);
    vec3 indigo = vec3(.11,.038,.32), teal = vec3(.017,.28,.25);
    base = mix(mix(teal,indigo,shift*.64), mix(indigo,teal,shift*.37), vWeft);
    lustre = mix(vec3(.68,.32,.77),vec3(.25,.84,.73),shift);
    accent = mix(vec3(.76,.31,.55),vec3(.16,.75,.67),shift);
  }
  float fibre = 1.+.10*thread+.055*ply+.027*fleck+.085*cord;
  vec3 fabric = base*(.42+broadLight*.58)*(1.-.23*selvedge);
  fabric += lustre*keyLight*(.28*sheen+.24*glint)*fibre;
  fabric *= (1.-.48*under)*fibre;
  fabric += lustre*selvedge*(.014+.072*sheen);
  fabric += accent*uEdgeLight*lift*(.12+.21*selvedge+.29*glint);
  return fabric;
}
// Map the finish's luminance onto the palette so bevels and fibre detail follow
// their original lighting. Two body hues make the wall change across its span.
vec3 paletteSurface(vec3 surface, vec3 normal) {
  if (!uUsePalette) return surface;
  float luma = dot(max(surface,0.),vec3(.2126,.7152,.0722));
  float flow = .5+.5*sin(.53*vWorld.x-.34*vWorld.y+.72*normal.x);
  vec3 body = mix(uPalette[1],uPalette[2],smoothstep(.12,.88,flow));
  vec3 colour = mix(uPalette[0],body,smoothstep(.012,.44,luma));
  colour = mix(colour,uPalette[3],smoothstep(.23,1.05,luma));
  if (uMotion != 3) {
    float force = smoothstep(.055,.82,vEnergy);
    colour = mix(colour,mix(uPalette[4],uPalette[5],smoothstep(-.45,.45,vTurn)),force*(.24+.40*uEdgeLight));
  }
  return colour;
}
vec3 crestLight(vec3 surface, vec3 normal) {
  if (uMotion != 3) return surface;
  vec4 wave = texture2D(uState,vAudiencePoint/vec2(16.,9.)+.5);
  vec4 light = smoothstep(vec4(.05),vec4(.63),wave);
  float clash = smoothstep(.075,.42,max(min(wave.r,wave.g),min(wave.b,wave.a)));
  vec3 tint = light.r*vec3(.022,.40,.72) + light.g*vec3(.68,.12,.028)
    + light.b*vec3(.31,.085,.66) + light.a*vec3(.055,.46,.33);
  float grazing = .34+.40*abs(normal.x)+.26*uEdgeLight;
  // A soft shoulder below the main crest keeps a weaker wake visible.
  float leading = pow(max(max(wave.r,wave.g),max(wave.b,wave.a)),1.45);
  if (uUsePalette) {
    vec3 first = uPalette[4], second = uPalette[5];
    tint = light.r*first + light.g*second + light.b*mix(first,second,.32) + light.a*mix(second,first,.32);
    float amount = clamp(dot(light,vec4(1.)),0.,1.);
    vec3 base = surface*(1.-.22*leading-.20*amount);
    return mix(base, min(tint,vec3(1.)), amount*grazing*.78) + clash*uPalette[3]*.36;
  }
  return surface*(1.-.24*leading) + tint*grazing
    + clash*vec3(.53,.48,.38)*(1.25-.35*abs(normal.z));
}
// A dark room lit from the people: warm on them, turning to the finish's far colour as it falls away.
vec3 room(vec3 surface) {
  vec4 b = texture2D(uBody,vAudiencePoint/vec2(16.,9.)+.5);
  float away = max(b.r,0.), near = exp(-away*2.4);
  vec3 warm = vec3(1.28,.86,.52), far = vec3(.42,.66,1.12);
  if (uFinish == 1) { warm = vec3(1.25,1.02,.62); far = vec3(1.05,.42,.22); }
  else if (uFinish == 2) { warm = vec3(1.18,.92,.82); far = vec3(.62,.60,1.12); }
  else if (uFinish == 3) { warm = vec3(1.2,.86,1.05); far = vec3(.58,.72,1.2); }
  if (uUsePalette) { warm = vec3(1.); far = vec3(.85); }
  vec3 idle = mix(far,warm,.5+.5*sin(vWorld.x*.33-vWorld.y*.21+uTime*.11))*.8;
  vec3 lit = mix(far,warm,near)*(.2+1.3*near)*(1.-.6*smoothstep(-.004,.01,b.r)*exp(-away*30.));
  // Deeper shadows and hotter highlights than the plain finish: metal in a dark room.
  surface = surface*surface*1.75/(.24+surface);
  lit *= mix(.72,1.5,smoothstep(.006,-.006,b.r));
  surface *= mix(idle,lit,b.a);
  return surface*(1.+.12*surface)/(1.+.42*surface);
}
vec3 audienceLight(vec3 surface, vec3 normal) {
  surface = room(crestLight(paletteSurface(surface,normal),normal));
  if (!uBodyImprint) return surface;
  vec4 imprint = texture2D(uAudience,vAudiencePoint/vec2(16.,9.)+.5);
  vec3 path = vec3(.26,.081,.018)*imprint.g + vec3(.025,.12,.26)*imprint.b;
  return surface + path*.50 + vec3(.30,.59,.43)*imprint.a;
}
void main() {
  vec3 n = normalize(vNormal);
  if (uSurface == 2) {
    gl_FragColor = vec4(audienceLight(wovenFinish(n),n),1.);
    return;
  }
  vec3 r = reflect(vec3(0.,0.,-1.),n);
  float card = dot(r.xy + vWorld.xy*vec2(.06,.045),uLight) - .033*vWorld.y + .12*sin(uTime*.23);
  // Narrow enough that a plate facing the room stays dark and only the leaning ones flash.
  float softbox = exp(-13.*square(card-.36+.22*r.y));
  float strip = exp(-110.*square(card+.38-.35*r.y));
  float warm = exp(-18.*square(card+.72+.13*r.y));
  float grain = .008*sin(vWorld.x*185.)*(1.-smoothstep(.5,2.,fwidth(vWorld.x)*185.));
  vec3 metal = vec3(.028,.054,.083)+softbox*vec3(.18,.29,.36)+strip*vec3(.72,.77,.74)+warm*vec3(.25,.15,.085)+grain;
  vec3 edge = vec3(.11,.14,.17)+(.16+softbox*.30+strip*.42)*vec3(.84,.90,.93);
  vec3 accent = vec3(.40,.040,.013);
  if (uFinish == 1) {
    float hammer = sin(34.*vWorld.x + 1.2*sin(23.*vWorld.y))*sin(37.*vWorld.y);
    float glint = exp(-52.*square(card+.27+.047*hammer));
    metal = vec3(.083,.031,.008) + vec3(.63,.34,.084)*softbox + vec3(.82,.68,.34)*glint + .014*hammer;
    edge = vec3(.63,.36,.12)*(.42+softbox+strip);
    accent = vec3(.018,.30,.21);
  } else if (uFinish == 2) {
    float glaze = exp(-190.*square(card-.18));
    metal = vec3(.32,.43,.48)+vec3(.33,.23,.20)*softbox+vec3(.50,.53,.56)*glaze;
    metal += vec3(.055,.02,.075)*(1.-abs(n.z));
    edge = vec3(.32,.61,.68)*(.45+.65*softbox);
    accent = vec3(.028,.13,.34);
  } else if (uFinish == 3) {
    // Thin-film colour shifts with the surface normal and the strip light.
    float phase = 3.8*card + 1.4*(1.-n.z) + .72*r.y + .28*vWorld.y;
    float petrol = .5+.5*cos(phase);
    vec3 film = mix(vec3(.22,.035,.38),vec3(.012,.37,.38),petrol);
    film = mix(film,vec3(.77,.20,.27),.82*smoothstep(.63,.98,sin(phase))*softbox);
    metal = vec3(.012,.014,.032)+film*(.36+.72*softbox)+strip*vec3(.56,.72,.75);
    edge = vec3(.11,.15,.21)+.70*film;
    accent = mix(vec3(.92,.12,.25), vec3(.03,.72,.59), petrol);
  }
  // Keep the hex bevels close to the face tone so the projected grid
  // stays subordinate to the wider reflections and movement.
  if (uSurface == 1) edge = mix(metal, edge, .42);
  vec3 enamel = accent*(.55+.45*abs(n.x))+strip*.16;
  vec3 surface = vFinish < .5 ? metal : (vFinish < 1.5 ? edge : enamel);
  if (vFinish < .5) surface += smoothstep(.18,.82,abs(vTurn))*accent*.56*(.35+warm);
  float light = uEdgeLight*smoothstep(.015,.8,vEnergy);
  surface += light*mix(.06,.98,step(.5,vFinish))*(.18+accent);
  gl_FragColor = vec4(audienceLight(surface,n),1.);
}`;
