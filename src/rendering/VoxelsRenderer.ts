import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { FIGURE_BONES, figureGLSL } from './figure';
import { lightOutGLSL } from './light-out';
import { LightStage } from './light-stage';

/** Tiles round the room's four walls and rows into the distance; and tiles on the thing in the middle for each step of Detail. */
const AROUND = 132, DEEP = 90;
export const VOXEL_COUNTS = [3_000, 7_000, 14_000, 26_000, 48_000] as const;

/** Voxels: solid square tiles that all face you, each at its own distance. */
export class VoxelsRenderer {
  private readonly stage = new LightStage('voxels', { samples: 4, depth: true });
  private readonly shape = new THREE.BufferGeometry();
  private readonly own = { uTiles: { value: 1 } };
  constructor() {
    const room = new THREE.BufferGeometry(); room.setDrawRange(0, AROUND * DEEP * 6);
    for (const [i, geometry] of [room, this.shape].entries()) this.stage.add(geometry, this.stage.material(/* glsl */`
      #define ROOM ${1 - i}
      uniform float uTiles;out vec2 vAt;flat out vec3 vRim,vFill;flat out vec2 vLine;
      const float LENS=1.15;${figureGLSL}
      vec3 onBall(float n){float z=1.-2.*n,s=sqrt(max(1.-z*z,0.)),a=TAU*fract(n*uTiles*.61803398875);return vec3(cos(a)*s,z,sin(a)*s);}
      // Where a tile sits, and which way the skin faces there.
      vec3 formAt(int f,float n,vec3 r,float t,out vec3 out_){
        out_=vec3(0.,0.,-1.);
        float a=TAU*t*uVoxMoves,m=uVoxMove;
        if(f==1){
          // Tiles are shared out by how much skin each bone has.
          float all=0.;float skin[${FIGURE_BONES}];for(int i=0;i<${FIGURE_BONES};i++){Bone b=boneOf(i,0.,0.,0.);skin[i]=(length(b.b-b.a)+b.ra+b.rb)*(b.ra+b.rb);all+=skin[i];}
          float at=n*all;int k=0;for(;k<${FIGURE_BONES - 1};k++){if(at<skin[k])break;at-=skin[k];}
          Bone b=boneOf(k,t*uVoxMoves,m,0.);float h=clamp(at/max(skin[k],1e-5),0.,1.),q=TAU*r.x;vec3 v=b.b-b.a,go=normalize(v+1e-5),u=normalize(cross(go,vec3(.13,.21,.97))),w=cross(go,u);
          float x=h*2.-1.,wide=mix(b.ra,b.rb,h)*1.02,len=length(v),cap=sqrt(max(1.-pow(abs(x),2.+2.*len/wide),0.));out_=normalize((u*cos(q)+w*sin(q))*cap+go*x*(1.-cap));return (b.a+b.b)*.5+go*x*(len*.5+wide*.8)+(u*cos(q)+w*sin(q))*wide*cap;
        }
        if(f==2){vec3 d=onBall(n);out_=normalize(d*(1.+.8*m*cos(d.y*7.+2.*a)*sin(d.x*5.-a)));return d*.36*(1.+m*.16*sin(d.y*7.+2.*a)*sin(d.x*5.-a));}
        if(f==3){float q=TAU*n,w=TAU*fract(n*floor(sqrt(uTiles)*1.74));out_=vec3(cos(q)*cos(w),sin(q)*cos(w),sin(w));float R=.32+.03*m*sin(3.*q+a),s=.105+.03*m*sin(5.*q-2.*a);return vec3(cos(q)*(R+s*cos(w)),sin(q)*(R+s*cos(w)),s*sin(w));}
        if(f==4){float q=TAU*n,w=TAU*fract(n*floor(sqrt(uTiles)*2.9));float c=.27+.10*cos(3.*q);vec3 p=vec3(cos(2.*q)*c,sin(2.*q)*c,.15*sin(3.*q)),g=normalize(vec3(-2.*sin(2.*q)*c-.3*sin(3.*q)*cos(2.*q),2.*cos(2.*q)*c-.3*sin(3.*q)*sin(2.*q),.45*cos(3.*q))),u=normalize(cross(g,vec3(.1,.2,.97))),v=cross(g,u);out_=u*cos(w)+v*sin(w);return p+out_*(.062+.022*m*sin(12.*q-2.*a));}
        if(f==5){vec3 g=r*2.-1.;float face=floor(n*5.9999),k=mod(face,3.),side=face<3.?-1.:1.;vec3 p=k<.5?vec3(side,g.xy):k<1.5?vec3(g.x,side,g.y):vec3(g.xy,side);float fold=.5+.5*sin(a);out_=normalize(mix(k<.5?vec3(side,0.,0.):k<1.5?vec3(0.,side,0.):vec3(0.,0.,side),normalize(p),m*fold*.6));return mix(p*.27,normalize(p)*.36,m*fold*.6);}
        // Towers that rise and fall like the bars of a meter.
        vec2 c=floor(vec2(n,r.x)*7.);vec2 q=(c-3.)/7.;float tall=.10+.62*exp(-dot(q,q)*6.)*(.45+.55*(1.-m)+.55*m*sin(a+hash1(c.x*7.+c.y+50.)*TAU)*.8);float e=floor(r.y*4.);vec2 s=e<.5?vec2(-1.,r.z*2.-1.):e<1.5?vec2(1.,r.z*2.-1.):e<2.5?vec2(r.z*2.-1.,-1.):vec2(r.z*2.-1.,1.);float up=fract(r.y*4.);out_=abs(s.x)>.999?vec3(s.x,0.,0.):vec3(0.,0.,s.y);if(r.y*41.-floor(r.y*41.)>.8){up=1.;out_=vec3(0.,1.,0.);s=vec2(r.z,fract(r.x*57.))*2.-1.;}return vec3(q.x+s.x*.052,-.46+tall*up,q.y+s.y*.052);
      }
      void main(){
        float i=float(gl_VertexID/6);int c=gl_VertexID%6;vec2 k=vec2(c==0||c==3||c==5?-1.:1.,c==0||c==1||c==3?-1.:1.);if(c==4)k=vec2(1.);if(c==2)k=vec2(1.);
        vec3 r=hash3(i+17.),p,skin;float t=uTime,a=TAU*t,near,cell,edge=0.,light=1.,shift=0.;
        float beat=uVoxBurst>0.&&uMotion>0.?fract(t*uVoxBursts):1.,kick=(1.-exp(-beat*22.))*exp(-beat*4.)*(1.-beat)*uVoxBurst;
        #if ROOM
          float around=float(${AROUND}),row=floor(i/around),n=i-row*around;vec2 room=vec2(uVoxWide,1.)*.62;float gap=(room.x+room.y)*4./around,travel=uVoxFlow*t,id=row-floor(travel),own=uVoxFlow==0.?id:mod(id,abs(uVoxFlow)),far=row+fract(travel);
          r=hash3(own*around+n+31.);float s=(n+.5)*gap,w=room.x*2.,h=room.y*2.;vec2 wall,in_;
          if(s<w){wall=vec2(s-room.x,-room.y);in_=vec2(0.,1.);}else if(s<w+h){wall=vec2(room.x,s-w-room.y);in_=vec2(-1.,0.);}else if(s<2.*w+h){wall=vec2(room.x-(s-w-h),room.y);in_=vec2(0.,-1.);}else{wall=vec2(-room.x,room.y-(s-2.*w-h));in_=vec2(1.,0.);}
          float off=smoothstep(.95-.35*uVoxLoose,1.,r.x);off*=off*uVoxLoose*(1.+kick*1.5);
          float swell=uVoxWave*(.10+.10*sin(s*4.+3.*a))*max(sin(TAU*(far/30.)-2.*a),0.);
          p=vec3(wall+in_*(off*.6+swell),.62+far*gap*2.4-off*r.y*.5);near=clamp(1.-far/float(${DEEP}),0.,1.);cell=gap*.60;edge=step(.05,off)*step(.45,r.y);
          light=uVoxRoom*mix(.32,1.15,near*near)*smoothstep(0.,.12,near)*(1.+2.2*swell/max(uVoxWave*.2,.01)*step(.001,uVoxWave)*.5);shift=(1.-near)*.8+.05;
          if(r.z>.76+.24*near||uVoxRoom<=0.)light=0.;
        #else
          int form=int(uVoxForm+.5);float n=(i+.5)/uTiles;p=formAt(form,n,r,t,skin);
          float go=kick*(.15+r.y*r.y);p+=normalize(p+(r-.5)*.3)*go*.8;
          float turn=TAU*uVoxTurn*t;p.xz=turn2(turn)*p.xz;skin.xz=turn2(turn)*skin.xz;
          // The grid it is built on stands still while the shape moves through it, so tiles click from place to place.
          cell=.0125*sqrt(26000./uTiles);cell=max(cell,.010)*1.25;vec3 snapped=(floor(p/cell+.5))*cell;p=mix(p,snapped,uVoxGrid);
          float lit=max(dot(skin,normalize(vec3(-.55,.65,-.6))),0.),rim=form<5?pow(1.-abs(skin.z),3.):0.;
          near=clamp(.5-p.z*1.2,0.,1.);light=.10+1.45*pow(lit,1.4)+.5*rim+go*.6;edge=step(.955,r.z)*step(.35,lit);shift=uVoxTint+(1.-lit)*.22+rim*.25+go*.4;
          p=p*uVoxSize+vec3(0.,uVoxSize*.02,uVoxNear);cell*=uVoxSize*.86*(1.-.5*min(go*2.,1.));if(form==0)light=0.;
        #endif
        float up=uVoxTilt*.6;vec3 pivot=vec3(0.,0.,uVoxNear);p-=pivot;p.yz=mat2(cos(up),-sin(up),sin(up),cos(up))*p.yz;float yaw=.35*uVoxSway*sin(a);p.xz=turn2(yaw)*p.xz;p+=pivot;
        float px=stagePixel(p.z,LENS),half_=max(cell*.5*uVoxTiles,px*.7),spark=step(1.-uVoxSpark*.22,fract(r.x*7.31+r.y*3.7));light*=min(1.,cell*uVoxTiles*.5/half_)*(.85+.15*sin(TAU*(floor(1.+3.*r.x)*t+r.y)));
        vAt=k;gl_Position=stagePlace(p+vec3(k*half_,0.),LENS);if(light<.004||p.z<.05)gl_Position=vec4(2.,2.,2.,1.);
        vec3 tone=hue5(shift*uVoxHues-uVoxCycle*t),pale=mix(tone,vec3(1.),.75);float solid=max(edge,smoothstep(5.,2.5,half_/px));solid=max(solid,step(.5,uVoxTile));
        vRim=mix(tone,pale,.12+.88*max(edge,spark))*light*2.1*uVoxLight;vFill=mix(tone*.16,mix(tone,pale,max(edge*.9,spark*.7))*1.7,solid)*light*uVoxLight;vLine=vec2(clamp(.10+px/half_,0.,.6),px/half_);
      }`, /* glsl */`
      in vec2 vAt;flat in vec3 vRim,vFill;flat in vec2 vLine;
      void main(){
        vec2 p=abs(vAt);float a=max(p.x,p.y);if(uVoxTile>1.5)a=max(p.x,p.y*2.6);else if(uVoxTile>.5)a=length(p);
        if(a>1.)discard;float rim=smoothstep(1.-vLine.x-vLine.y,1.-vLine.x+vLine.y,a)*step(uVoxTile,.5);gl_FragColor=vec4(mix(vFill,vRim,rim),1.);
      }`, this.own, { blending: THREE.NoBlending, depthTest: true, depthWrite: true, toneMapped: false, side: THREE.DoubleSide }));
  }
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number): THREE.Texture {
    const count = VOXEL_COUNTS[Math.max(0, Math.min(VOXEL_COUNTS.length - 1, Math.round(layer.params.voxCount) - 1))];
    this.own.uTiles.value = count; this.shape.setDrawRange(0, count * 6);
    this.stage.set(layer, localPhase, width, height);
    return this.stage.render(renderer);
  }
  dispose(): void { this.stage.dispose(); }
}

export const voxelsGLSL = lightOutGLSL + /* glsl */`
void main(){outputLight(texture2D(uPatternTexture,vUv).rgb);}`;
