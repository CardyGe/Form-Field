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
 float x=abs(d.x);return length(vec2(x*1.25,d.y+.2-.72*(sqrt(x+.012)-.1095)))*1.1;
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
// The two waves at p, the two colours there, and for Relief which way the drawing rises. melt is how far the flowers are too small to draw.
vec2 roseField(vec2 p,float pixel,out vec3 one,out vec3 two,out vec2 rise,out float melt){
 float px=pixel*.75;
 const vec2 S=vec2(1.,1.7320508);
 int view=int(uRoseView+.5);float N=max(3.,floor(uRoseCount*1.6+.5)),rows=floor(abs(uRoseTravel)+.5);
 vec3 lay=view==0?vec3(p*uRoseCount,px*uRoseCount):tileMap(p,px,N,view,S.y);px=lay.z;
 // Whole numbers to the last bit: a hair off, and a flower meets a stranger where the wall closes.
 vec2 turn=floor(tileTurn(N,view,S.y)/S+.5),g=lay.xy+vec2(0.,S.y*uRoseTravel*roseTime);
 melt=view==0?0.:smoothstep(.12,.4,px);
 vec2 sum=vec2(0.);float all=0.,wash=0.,apart=roseApart();one=vec3(0.);two=vec3(0.);
 // Relief needs every wave a pixel across and a pixel up as well, with the jump where a dome closes taken out again.
 bool raised=uRoseRelief>0.;vec2 gx=vec2(pixel*uRoseCount,0.),gy=gx.yx,sx=vec2(0.),sy=sx;float ax=0.,ay=0.;
 if(raised&&view>0){gx=tileMap(p+vec2(pixel,0.),pixel,N,view,S.y).xy-lay.xy;gy=tileMap(p+vec2(0.,pixel),pixel,N,view,S.y).xy-lay.xy;gx-=turn*S*floor(gx.x/N+.5);gy-=turn*S*floor(gy.x/N+.5);}
 // Giants reach far past their neighbours, so then the search is wider.
 bool sizes=uRoseSizes>0.;int wide=sizes?24:8;
 // Two interleaved grids make the honeycomb; a swollen flower reaches past its neighbour, so look one further each side.
 for(int k=0;k<2;k++){
  vec2 q=g/S-float(k)*.5,base=floor(q);
  for(int j=0;j<wide;j++){
   vec2 id=base+(sizes?vec2(float(j%6-2),float(j/6-1)):vec2(float((j&3)-1),float(j>>2))),c=(id+float(k)*.5)*S,d=g-c;
   // Once round a dome is the same flower again, and so is one that has travelled a whole loop.
   if(view>0)id-=turn*floor(id.x/N);if(rows>0.)id.y=mod(id.y,rows);
   id=id*2.+float(k);
   float big=1.+uRoseSwell*.55*sin(TAU*(uRoseSwells*roseTime-(view==0?length(c-vec2(0.,g.y-lay.y))/max(uRoseCount,1.):length(p))*1.6)),h=hash21(id+91.);
   big*=mix(1.,.8+.5*h,apart);if(sizes)big*=mix(1.,h<.3?1.75:h<.55?.95:.42,uRoseSizes);
   float r2=dot(d,d)/(big*big);if(r2>1.4)continue;
   float w=exp(-r2*13.),dye=exp(-r2*7.);
   sum+=w*roseWave(d/big,id,px/big,apart);all+=w;
   if(raised){vec2 e=(d+gx)/big,f=(d+gy)/big;float u=exp(-dot(e,e)*13.),v=exp(-dot(f,f)*13.);sx+=u*roseWave(e,id,px/big,apart);ax+=u;sy+=v*roseWave(f,id,px/big,apart);ay+=v;}
   // Colours are mixed as light, each flower its own, so two neighbours never meet in a strange third colour.
   float shift=uRoseHues*(h*apart+length(p)*.6)-uRoseCycle*roseTime;one+=dye*hue5(shift);two+=dye*hue5(.2+shift);wash+=dye;
  }
 }
 sum/=max(all,1e-5);one/=max(wash,1e-5);two/=max(wash,1e-5);
 const vec2 K=vec2(.6,.4);rise=raised?(vec2(dot(sx,K)/max(ax,1e-5),dot(sy,K)/max(ay,1e-5))-dot(sum,K))/max(pixel*uRoseCount,1e-6):vec2(0.);return sum;
}
void main(){
 vec2 p=domain();roseTime=uMotion>0.?uPhase/TAU:0.;
 float px=max(length(dFdx(p)),length(dFdy(p))),melt;vec3 one,two;vec2 rise,sum=roseField(p,px,one,two,rise,melt);
 float edge=mix(.9,.06,uRoseCrisp);edge=max(edge,fwidth(sum.x)*.7);
 vec2 ink=smoothstep(-edge,edge,sum+uRoseWeight);
 vec3 l=one*ink.x+two*ink.y;
 // Relief: the drawing swells out of the wall like satin, and a light goes round it once a loop.
 if(uRoseRelief>0.){
  float high=dot(sum,vec2(.6,.4));
  vec3 face=normalize(vec3(-rise*.22,1.)),lamp=normalize(vec3(.75*cos(TAU*roseTime+2.2),.75*sin(TAU*roseTime+2.2),.75));
  float lit=max(dot(face,lamp),0.),shine=pow(max(dot(face,normalize(lamp+vec3(0.,0.,1.))),0.),40.);vec3 deep=mix(two,one,smoothstep(-.7,.7,sum.x));
  l=mix(l,deep*(.1+1.25*lit*lit)*(.35+.65*smoothstep(-1.2,.6,high+uRoseWeight))+(deep*.4+.6)*shine*1.1,uRoseRelief*(1.-melt));
 }
 if(melt>0.)l=mix(l,(one+two)*.4,melt);
 outputLight(l*uRoseLight*1.5);
}`;
