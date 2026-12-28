import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { lightOutGLSL } from './light-out';
import { LightStage } from './light-stage';

/** Sparks for each step of How many. */
export const SWARM_COUNTS = [12_000, 30_000, 60_000, 100_000, 160_000] as const;

/** Swarm: every spark finds its own place from its number and the time, so a flock can be drawn at any moment without having lived through the ones before. */
export class SwarmRenderer {
  private readonly stage = new LightStage('swarm');
  private readonly geometry = new THREE.BufferGeometry();
  private readonly own = { uSparks: { value: 1 } };
  constructor() {
    this.stage.add(this.geometry, this.stage.material(/* glsl */`
      uniform float uSparks;out vec2 vAt;flat out vec4 vEnds;flat out vec3 vLight;flat out vec3 vSize;
      const float LENS=1.9;
      vec3 onBall(vec2 r){float z=1.-2.*r.x,s=sqrt(max(1.-z*z,0.)),a=TAU*r.y;return vec3(cos(a)*s,z,sin(a)*s);}
      float bell(vec2 r){return sqrt(-2.*log(max(r.x,1e-4)))*cos(TAU*r.y);}
      vec3 knot(float t){float a=TAU*t,r=.30+.115*cos(3.*a);return vec3(cos(2.*a)*r,sin(2.*a)*r,.17*sin(3.*a));}
      // A spark's place in each form, about one high. n runs evenly over the swarm and is the order every form is laid out in, so one
      // can unwind into the next. r and s are the spark's own six numbers.
      vec3 formAt(int f,float n,vec3 r,vec3 s,float t){
        if(f==0){
          // A flock: one thin veil folded over itself by slow swells. Where it folds, sparks line up behind each other and it shines like silk; some run in strands.
          float strand=step(.80,s.x);vec3 p=onBall(vec2(mix(n,(floor(n*46.)+.5)/46.,strand),r.y))*(.93+.022*bell(r.xz)*(1.-strand)+.006*bell(s.yz));p*=vec3(.95,.70,.78);float a=TAU*t;
          p+=.40*sin(p.yzx*vec3(2.4,2.9,2.2)+vec3(a,a+2.1,-a+4.))*vec3(1.,.70,.8);
          p+=.26*sin(p.zxy*vec3(4.1,3.7,4.6)+vec3(-2.*a+1.,a,2.*a+3.))*vec3(1.,.8,1.);
          p+=.11*sin(p.yzx*vec3(8.1,7.3,8.7)+vec3(3.*a,-2.*a,3.*a+2.));
          return p*.50+vec3(.14*sin(a),.05*sin(2.*a+1.),0.);
        }
        if(f==1){vec3 d=onBall(vec2(n,fract(n*uSparks*.61803398875)));return d*(.40+.012*bell(s.xy)*(1.+4.*step(.9,s.z)));}
        if(f==2){float a=TAU*n,b=.34+.2*sqrt(r.y);b+=.010*sin(b*150.);return vec3(cos(a)*b,.006*bell(s.xy),sin(a)*b);}
        if(f==3){vec3 c=knot(n);float w=.034*sqrt(s.x)*(1.+.5*sin(TAU*(n*9.-2.*t)));vec3 g=normalize(knot(n+.001)-c),u=normalize(cross(g,vec3(.3,.8,.5))),v=cross(g,u);float a=TAU*(s.y+n*14.);return c+(u*cos(a)+v*sin(a))*w;}
        if(f==4){
          float d=pow(n,.62)*.68,arm=floor(r.y*3.)/3.,a=TAU*(arm+.06*bell(s.xy)*(1.2-d))+5.2*sqrt(d);float thick=.05*exp(-d*7.)+.012;
          return vec3(cos(a)*d,thick*bell(vec2(s.z,r.z)),sin(a)*d);
        }
        if(f==5){vec2 g=(vec2(r.x,floor(n*90.)/90.)*2.-1.)*vec2(1.25,1.1);float a=TAU*t,h=.09*sin(g.x*4.2+2.*a+sin(g.y*3.+a))+.06*sin(g.y*6.1-3.*a+g.x*2.)+.03*sin(g.x*11.+g.y*7.+4.*a);return vec3(g.x,h-.06,g.y);}
        if(f==6){
          float y=n*2.-1.,a=y*7.4,side=s.x<.5?0.:PI;float w=.17;vec3 p=vec3(cos(a+side)*w,y*.62,sin(a+side)*w);
          if(s.y>.72){float rung=(floor(n*34.)+.5)/34.*2.-1.;a=rung*7.4;p=mix(vec3(cos(a)*w,rung*.62,sin(a)*w),vec3(-cos(a)*w,rung*.62,-sin(a)*w),s.z);}
          return p+.007*vec3(bell(r.xy),bell(r.yz),bell(r.zx));
        }
        if(f==7){
          // A cube drawn by its edges and by the grid on its faces.
          vec3 g=r*2.-1.;float face=floor(n*5.9999),k=mod(face,3.),side=face<3.?-1.:1.;vec2 q=g.xy;
          if(s.y<.62){if(s.z<.5)q.x=floor(q.x*4.+.5)/4.;else q.y=floor(q.y*4.+.5)/4.;}
          vec3 p=k<.5?vec3(side,q):k<1.5?vec3(q.x,side,q.y):vec3(q,side);return p*.31;
        }
        // A flower that opens and closes: rings of petals laid over each other.
        float ring=floor(r.z*4.),petals=5.+ring*1.,a=TAU*n,lobe=pow(abs(cos(a*petals*.5+ring*.7)),.55),d=sqrt(r.y),open=.55+.30*sin(TAU*t)-ring*.13;
        float len=(.17+.115*ring)*lobe*d,lift=len*cos(open*1.5+.25*d*ring)*1.0,out_=len*sin(open*1.5+.25*d*ring)+.015;
        return vec3(cos(a)*out_,lift*.95-.10+.02*ring*0.,sin(a)*out_);
      }
      vec3 drift(vec3 p,float t){
        // Swirls whose push has no sources, so the swarm flows and never clots.
        float a=TAU*t;vec3 q=p*3.4;
        vec3 v=vec3(cos(q.y+a)+sin(q.z*1.3-2.*a),cos(q.z+2.*a)+sin(q.x*1.3+a),cos(q.x-a)+sin(q.y*1.3+2.*a));q=p*8.3+v;
        return v*.62+vec3(cos(q.y-3.*a)+sin(q.z+2.*a),cos(q.z+3.*a)+sin(q.x-2.*a),cos(q.x+3.*a)+sin(q.y+a))*.3;
      }
      vec3 placeAt(float n,vec3 r,vec3 s,float t){
        int from=int(uSwarmFrom+.5),to=int(uSwarmTo+.5);vec3 p=formAt(from,n,r,s,t);
        if(uSwarmMorphs>.5&&from!=to){
          float f=fract(t*uSwarmMorphs),late=(.88*n+.12*s.x)*.24*uSwarmStagger,e=smoothstep(.10+late*.8,.30+late,f)-smoothstep(.58+late*.8,.80+late,f);
          if(e>0.){
            vec3 b=formAt(to,n,r,s,t);p=mix(p,b,e);float way=sin(PI*e);
            // Sparks do not go straight across: they are drawn into a turn on the way.
            p.xz=turn2(way*(1.1+.25*s.y))*p.xz;p+=way*(drift(p*.8,t)*.12+.03*(s-.5));
          }
        }
        if(uSwarmBurst>0.&&uMotion>0.){float b=fract(t*uSwarmBursts),go=(1.-exp(-b*26.))*exp(-b*4.4)*(1.-b);p+=normalize(p+1e-4)*go*uSwarmBurst*uMotion*(.12+.75*r.y*r.y);}
        p+=drift(p,t)*.13*uSwarmFlow*uMotion;
        p.xz=turn2(TAU*uSwarmTurn*t)*p.xz;float up=uSwarmTilt*1.5;p.yz=mat2(cos(up),sin(up),-sin(up),cos(up))*p.yz;
        return p;
      }
      void main(){
        float i=float(gl_VertexID/6),n=(i+.5)/uSparks;int c=gl_VertexID%6;vec3 r=hash3(i),s=hash3(i+7777.7);
        vec3 p=placeAt(n,r,s,uTime),was=uSwarmTrail>0.&&uMotion>0.?placeAt(n,r,s,uTime-.0025-.011*uSwarmTrail):p;
        float za=uSwarmNear-was.z,z=uSwarmNear-p.z;vec2 a=was.xy*LENS/max(za,.05),b=p.xy*LENS/max(z,.05);
        b=mix(a,b,1.);a=mix(b,a,min(1.,uSwarmTrail*1.6));vec2 go=b-a;float l=length(go);if(l>.35){a=b-go/l*.35;l=.35;}go=l>1e-5?(b-a)/l:vec2(1.,0.);
        float px=uScale/uHeight,sharp=.0024*uSwarmSize*(.55+.9*r.z*r.z)*LENS/max(z,.12),blur=uSwarmFocus*.05*abs(1./max(z,.15)-1./uSwarmNear)*LENS;
        float want=length(vec2(sharp,blur)),size=clamp(want,px*.8,.055);
        vec2 k=vec2(c==0||c==3||c==5?0.:1.,c==0||c==1||c==3?-1.:1.);if(c==2)k=vec2(1.,1.);if(c==1)k=vec2(1.,-1.);if(c==4)k=vec2(1.,1.);if(c==5)k=vec2(0.,1.);
        float far=size*1.35;vAt=mix(a-go*far,b+go*far,k.x)+vec2(-go.y,go.x)*k.y*far;vEnds=vec4(a,b);
        gl_Position=stagePlace(vec3(vAt,1.),1.);
        // The same light however many sparks share it, and however far a spark is smeared.
        float gone=max(z-uSwarmNear,0.),light=uSwarmLight*.46*pow(60000./uSparks,.72)*sharp*sharp/(size*size)*size/(size+l*.42)*(.30+.7*s.z*s.z+3.2*pow(s.z,14.))*smoothstep(.06,.5,z)*exp(-gone*.9);
        float twinkle=.75+.25*cos(TAU*(floor(2.+4.*s.x)*uTime+s.y));
        float speed=min(l*9.,1.);vec3 tone=hue5((length(p)*.95+.12*(r.x-.5)+.36*abs(n-.5)+speed*.14)*uSwarmHues-uSwarmCycle*uTime);
        vLight=mix(tone,vec3(1.),.04+.12*speed+.35*pow(s.z,14.))*light*twinkle*4.2;vSize=vec3(size,smoothstep(1.3,3.5,want/sharp),px);
        if(light<1e-4||z<.06)gl_Position=vec4(2.,2.,2.,1.);
      }`, /* glsl */`
      in vec2 vAt;flat in vec4 vEnds;flat in vec3 vLight;flat in vec3 vSize;
      void main(){
        vec2 a=vEnds.xy,go=vEnds.zw-a;float f=clamp(dot(vAt-a,go)/max(dot(go,go),1e-10),0.,1.),d=length(vAt-a-go*f)/vSize.x;
        // In focus a spark is a soft point; out of focus it opens into a lens's flat disc with a brighter rim.
        float soft=vSize.z/vSize.x,point=exp(-d*d*2.6),disc=smoothstep(1.+soft,1.-soft-.08,d)*(.62+.55*d*d*d);
        gl_FragColor=vec4(vLight*mix(point,disc,vSize.y)*mix(.12+.88*f*f,1.,step(dot(go,go),1e-9)),1.);
      }`, this.own));
  }
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number): THREE.Texture {
    const count = SWARM_COUNTS[Math.max(0, Math.min(SWARM_COUNTS.length - 1, Math.round(layer.params.swarmCount) - 1))];
    this.own.uSparks.value = count; this.geometry.setDrawRange(0, count * 6);
    this.stage.set(layer, localPhase, width, height);
    return this.stage.render(renderer);
  }
  dispose(): void { this.stage.dispose(); }
}

export const swarmGLSL = lightOutGLSL + /* glsl */`
void main(){outputLight(texture2D(uPatternTexture,vUv).rgb);}`;
