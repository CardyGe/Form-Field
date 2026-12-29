import { lightOutGLSL } from './light-out';
import { tileMapGLSL } from './tile-map';

/** Rosettes: ring waves round the centres of a honeycomb, drawn in two inks of light that add up where they meet. */
export const rosettesGLSL = lightOutGLSL + tileMapGLSL + /* glsl */`
float roseTime;
// How far a flower has drifted from its neighbours: 0 all alike, 1 each its own.
float roseApart(){return uRoseMix*mix(1.,.5-.5*cos(TAU*roseTime),uRoseBuild);}
// How far out a point is, measured along the flower's own outline: round, star, square or heart.
float roseReach(vec2 d,float r,float a,float form){
 if(form<.5||form>3.5)return r;
 if(form<1.5)return r*(.78+.62*abs(fract(a*5./TAU)-.5)*2.);
 if(form<2.5){vec2 e=r*abs(vec2(cos(a),sin(a)));return max(e.x,e.y)*1.12;}
 // The heart stays upright.
 float x=abs(d.x);return length(vec2(x*1.25,d.y+.2-.72*sqrt(x)))*1.1;
}
// One flower's two waves at d from its centre. px is a pixel's width in flowers.
vec2 roseWave(vec2 d,vec2 id,float px,float apart){
 float form=floor(uRoseForm+.5);if(form>4.5)form=floor(hash21(id+63.)*4.999);
 float r=length(d),a=atan(d.y,d.x)+TAU*uRoseTurn*roseTime*(hash21(id+5.)<.5?-1.:1.);
 r=roseReach(d,r,a,form);
 float h=hash21(id),h2=hash21(id+17.),h3=hash21(id+41.);
 // Each flower wanders at its own moment between rings, lace and a star.
 float state=.5+.5*sin(TAU*(roseTime*uRoseDrift*(h3<.5?1.:2.)+h2)),star=smoothstep(.72,.95,state)*apart,ringy=smoothstep(.34,.08,state)*apart;
 float rings=uRoseRings*mix(1.,mix(.62,1.75,h),apart),phase=h*apart*1.3,run=TAU*uRoseFlow*roseTime;
 float n=max(3.,floor(uRosePetals+.5)),petal=cos(n*a);
 float out1=smoothstep(.06,.3,r)*uRoseLace*(1.-ringy*.85)*(form>2.5&&form<3.5?.35:1.);
 float fine=1.-smoothstep(.22,.5,rings*px),fineP=1.-smoothstep(.25,.6,n*px/max(r,.02)*.5);
 petal*=fineP;vec2 v;
 // Beads are twice as far apart as rings, so they take whole steps of their own or an odd Flow would jump at the loop.
 float beads=TAU*sign(uRoseFlow)*ceil(abs(uRoseFlow)*.5)*roseTime;
 for(int i=0;i<2;i++){
  float off=float(i)*uRoseSplit*.5,still=TAU*(r*rings-phase+off)+(form>3.5?a*3.*(hash21(id+5.)<.5?-1.:1.):0.),turn=still-run;
  // Scalloped rings near the middle, rings of separate beads further out.
  float ring=cos(turn+petal*out1*1.5),bead=petal*cos(TAU*(r*rings-phase+off)*.5-beads+float(i)*uRoseSplit*2.)*1.25;
  float x=mix(ring,ring*.55+bead,min(out1*smoothstep(.2,.5,r),1.));
  x=mix(x,petal*1.3+.35*cos(turn),star*smoothstep(.05,.2,r));
  v[i]=x*fine;
 }
 return v;
}
void main(){
 vec2 p=domain();roseTime=uMotion>0.?uPhase/TAU:0.;
 const vec2 S=vec2(1.,1.7320508);
 float px=max(length(dFdx(p)),length(dFdy(p)))*.75;int view=int(uRoseView+.5);float N=max(3.,floor(uRoseCount*1.6+.5)),rows=floor(abs(uRoseTravel)+.5);
 vec3 lay=view==0?vec3(p*uRoseCount,px*uRoseCount):tileMap(p,px,N,view,S.y);px=lay.z;
 vec2 turn=tileTurn(N,view,S.y)/S,g=lay.xy+vec2(0.,S.y*uRoseTravel*roseTime);
 float melt=view==0?0.:smoothstep(.12,.4,px);
 vec2 sum=vec2(0.);float all=0.,tone=0.,apart=roseApart();
 // Two interleaved grids make the honeycomb; a swollen flower reaches past its neighbour, so look one further each side.
 for(int k=0;k<2;k++){
  vec2 q=g/S-float(k)*.5,base=floor(q);
  for(int j=0;j<8;j++){
   vec2 id=base+vec2(float((j&3)-1),float(j>>2)),c=(id+float(k)*.5)*S,d=g-c;
   // Once round a dome is the same flower again, and so is one that has travelled a whole loop.
   if(view>0)id-=turn*floor(id.x/N);if(rows>0.)id.y=mod(id.y,rows);
   id=id*2.+float(k);
   float big=1.+uRoseSwell*.55*sin(TAU*(uRoseSwells*roseTime-(view==0?length(c-vec2(0.,g.y-lay.y))/max(uRoseCount,1.):length(p))*1.6)),h=hash21(id+91.);
   big*=mix(1.,.8+.5*h,apart);
   float r2=dot(d,d)/(big*big);if(r2>1.4)continue;
   float w=exp(-r2*13.);
   sum+=w*roseWave(d/big,id,px/big,apart);all+=w;tone+=w*h;
  }
 }
 sum/=max(all,1e-5);tone/=max(all,1e-5);
 float edge=mix(.9,.06,uRoseCrisp);edge=max(edge,px*uRoseRings*2.2);
 vec2 ink=smoothstep(-edge,edge,sum+uRoseWeight);
 float shift=uRoseHues*(tone*apart+length(p)*.6)-uRoseCycle*roseTime;
 vec3 l=hue5(shift)*ink.x+hue5(.2+shift)*ink.y;
 if(melt>0.)l=mix(l,(hue5(shift)+hue5(.2+shift))*.4,melt);
 outputLight(l*uRoseLight*1.5);
}`;
