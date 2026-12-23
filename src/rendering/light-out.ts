/** Needs uPalette. */
export const hueGLSL = /* glsl */`
float light3(vec3 c){return max(c.r,max(c.g,c.b));}
// The first five palette colours as a closed ring, so whole turns of t loop. The sixth stays the ground.
// Between two colours the mix keeps their strength, so opposite hues never meet in grey.
float purity(vec3 c){float hi=light3(c);return hi>0.?1.-min(c.r,min(c.g,c.b))/hi:0.;}
vec3 hue5(float t){
 float q=fract(t)*5.,i=min(floor(q),4.),f=smoothstep(0.,1.,q-i);vec3 a=uPalette[int(i)],b=uPalette[int(mod(i+1.,5.))],c=mix(a,b,f);
 float hi=light3(c),low=min(c.r,min(c.g,c.b)),want=mix(purity(a),purity(b),f);
 return mix(light3(a),light3(b),f)*(1.-want*(hi-c)/max(hi-low,.06));
}
`;
/** Shared by Solid Light, Cathedral, Fracture, Iris and Event Horizon, which all paint with light on a dark ground. */
export const lightOutGLSL = hueGLSL + /* glsl */`
// Light keeps its hue as it brightens; the hottest parts burn the way film does, red through orange to white. The ground shows wherever there is none.
void outputLight(vec3 l){
 l=max(l,0.);float peak=light3(l);
 // Shadows deepen in hue, so dim orange falls to ember red and not to brown.
 vec3 hue=pow(l/max(peak,1e-5),vec3(1.+.9*exp(-peak*2.5)));l=hue*peak;
 vec3 c=mix(hue*(1.-exp(-peak)),1.-exp(-l*.8-peak*.04),smoothstep(1.2,7.,peak));float cover=light3(c);
 outputField(c/max(cover,1e-4),cover);
}
// Value noise that repeats after wrap cells on each axis, so whole wraps of drift close the loop.
float wrapNoise(vec2 p,vec2 wrap){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 c=vec4(mod(i,wrap),mod(i+1.,wrap));
 return mix(mix(hash21(c.xy),hash21(c.zy),f.x),mix(hash21(c.xw),hash21(c.zw),f.x),f.y);
}
`;
