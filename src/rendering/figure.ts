/** A dancer made of fourteen bones, from time alone: one high, feet at -.5. Whole turns of `beat` close the dance. Needs TAU. */
export const FIGURE_BONES = 14;
export const figureGLSL = /* glsl */`
struct Bone{vec3 a;vec3 b;float ra;float rb;};
Bone boneOf(int i,float beat,float move,float who){
 float a=TAU*(beat+who*.37),s=sin(a),c=cos(a),s2=sin(2.*a+.6+who),lift=move*.10;
 vec3 hip=vec3(.055*s*move,-.03+.022*cos(2.*a)*move,.02*c*move),chest=hip+vec3(.045*sin(a+.7)*move,.225,.03*sin(2.*a)*move),neck=chest+vec3(.012*s*move,.085,0.),head=neck+vec3(.03*sin(a+1.1)*move,.075,.01);
 float side=i<7?1.:-1.;
 if(i==0)return Bone(hip,chest,.062,.070);
 if(i==1)return Bone(chest,neck,.060,.030);
 if(i==7)return Bone(head,head+vec3(.004*side,.028,0.),.052,.046);
 if(i==8)return Bone(hip-vec3(.045,.0,0.),hip+vec3(.045,0.,0.),.058,.058);
 // Arms swing up over the head and out, one after the other.
 vec3 shoulder=chest+vec3(side*.088,.050,0.);float own=side>0.?s:sin(a+2.2),up=mix(-.9,mix(-.55,1.25,.5+.5*own),min(move,1.)),bend=mix(.25,.55+.75*(side>0.?s2:sin(2.*a+2.9)),min(move,1.));
 vec3 elbow=shoulder+vec3(side*cos(up)*.150,sin(up)*.150,.05*c*side*move),hand=elbow+vec3(side*cos(up+bend)*.150,sin(up+bend)*.150,.06*s*side*move);
 if(i==2||i==9)return Bone(chest+vec3(0.,.035,0.),shoulder,.045,.034);
 if(i==3||i==10)return Bone(shoulder,elbow,.031,.024);
 if(i==4||i==11)return Bone(elbow,hand,.024,.019);
 vec3 top=hip+vec3(side*.048,-.01,0.),foot=vec3(side*(.105+.035*c*move),-.475+lift*max(side*s,0.),.05*side*c*move),knee=mix(top,foot,.5)+vec3(side*(.022+.05*max(side*s,0.)*move),.012+.03*max(side*s,0.)*move,.05*max(side*s,0.)*move);
 if(i==5||i==12)return Bone(top,knee,.050,.034);
 return Bone(knee,foot,.034,.022);
}
/** Distance to the dancer's outline as seen from the front, negative inside. Joints melt together. */
float figureEdge(vec2 p,float beat,float move,float who){
 float d=1e3;
 for(int i=0;i<${FIGURE_BONES};i++){Bone b=boneOf(i,beat,move,who);vec2 v=b.b.xy-b.a.xy,w=p-b.a.xy;float h=clamp(dot(w,v)/max(dot(v,v),1e-6),0.,1.),e=length(w-v*h)-mix(b.ra,b.rb,h),k=.022,m=max(k-abs(d-e),0.)/k;d=min(d,e)-m*m*k*.25;}
 return d;
}`;
