precision highp float;
uniform float uT; uniform vec2 uRes;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*vn(p);p=p*2.0+vec2(17.1,9.7);a*=.42;}return s;}
// stateless marble: iterated domain warp, every term a function of time only
float field(vec2 p,float t){
  p.y+=t*.10;
  vec2 q=vec2(fbm(p+vec2(0.,t*.07)),fbm(p+vec2(5.2,1.3)-vec2(t*.05,0.)));
  vec2 r=vec2(fbm(p+2.2*q+vec2(1.7,9.2)+t*.08),fbm(p+2.2*q+vec2(8.3,2.8)-t*.06));
  return fbm(p+2.2*r);
}
vec3 ramp(float x){ // cyclic gradient map; the layer palette in the real build
  x=fract(x)*7.;
  vec3 c0=vec3(.04,.05,.02),c1=vec3(.80,.22,.05),c2=vec3(1.,.42,.08),c3=vec3(.95,.38,.55),c4=vec3(.62,.44,.88),c5=vec3(.57,.56,.68),c6=vec3(.60,.64,.10);
  float f=fract(x);f=f*f*(3.-2.*f);int i=int(floor(x));
  if(i==0)return mix(c0,c1,f);if(i==1)return mix(c1,c2,f);if(i==2)return mix(c2,c3,f);if(i==3)return mix(c3,c4,f);if(i==4)return mix(c4,c5,f);if(i==5)return mix(c5,c6,f);return mix(c6,c0,f);
}
vec3 shade(vec2 xs,float y,float t,float cyc){
  vec2 p=vec2((xs.x-.5)*.5625,y-.5)*1.9;
  float s=field(p,t);
  float x=(s-.5)*3.1; return ramp(x*.62+.45+cyc);
}
void main(){
  vec2 uv=vec2(gl_FragCoord.x/uRes.x,1.-gl_FragCoord.y/uRes.y);
  float t=uT;
  float w=mix(.70,1.,smoothstep(0.,1.6,t));            // window growth
  float x0=.5-w*.5;
  vec3 col=vec3(.02,.04,.02);
  if(uv.x>=x0&&uv.x<=x0+w){
    float xl=(uv.x-x0)/w;
    float P=mix(.034,.045,smoothstep(0.,5.,t));         // flute pitch growth
    float cyc=.06*t+.0;                                 // colour drift (palette rotation)
    // panes: jagged seam per flute
    float pane=0.;
    float gi=floor(xl/P);
    float jag=(h21(vec2(gi,3.7))-.5)*.02;
    if(uv.y>.50+jag)pane=1.; 
    float jag2=(h21(vec2(gi,9.1))-.5)*.016;
    if(uv.y>.86+jag2)pane=2.;
    float ph=pane*.37+.0;
    float u=xl/P+ph;float i=floor(u);float f=fract(u);
    float tOff=0.; // measured: panes are the same field at the same time (luminance correlation 0.70 at lag 0, under 0.11 at any other lag), so no time offset between panes
    float hj=h21(vec2(i,pane+1.3));
    float mag=.42;
    float xs=(i+.5-ph)*P+(f-.5)*P*mag+(hj-.5)*.012;
    float ys=uv.y+(h21(vec2(i,pane+5.))-.5)*.015;
    vec3 body=shade(vec2(xs,ys),ys+pane*.31,t+tOff,cyc+pane*.11);
    // rib: flute edge catches a far, bright sample
    float rib=smoothstep(.0,.04,f)*(1.-smoothstep(.26,.31,f));
    vec3 far=shade(vec2(xs+.35,ys),ys+pane*.31,t+tOff,cyc+pane*.11+.18);
    vec3 ribc=mix(vec3(1.,.38,.04),far*1.25,.35);
    col=mix(body,ribc,rib);
    col*= .92+.08*smoothstep(0.,.5,f); // slight flute shading
  }
  col+=(h21(gl_FragCoord.xy+t*37.)-.5)*.07;            // grain (a Finish effect in the real build)
  gl_FragColor=vec4(col,1.);
}
