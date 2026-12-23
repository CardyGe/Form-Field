/** Shared by Solid Light, Cathedral, Fracture, Iris and Event Horizon, which all paint with light on a dark ground. */
export const lightOutGLSL = /* glsl */`
float light3(vec3 c){return max(c.r,max(c.g,c.b));}
// Light keeps its hue as it brightens; only the hottest parts burn towards white. The ground shows wherever there is none.
void outputLight(vec3 l){
 l=max(l,0.);float peak=light3(l);vec3 hue=l/max(peak,1e-5);
 vec3 c=mix(hue,vec3(1.),.8*smoothstep(2.,14.,peak))*(1.-exp(-peak));float cover=light3(c);
 outputField(c/max(cover,1e-4),cover);
}
// The first five palette colours as a closed ring, so whole turns of t loop. The sixth stays the ground.
vec3 hue5(float t){float q=fract(t)*5.,i=min(floor(q),4.);return mix(uPalette[int(i)],uPalette[int(mod(i+1.,5.))],smoothstep(0.,1.,q-i));}
// Value noise that repeats after wrap cells on each axis, so whole wraps of drift close the loop.
float wrapNoise(vec2 p,vec2 wrap){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 c=vec4(mod(i,wrap),mod(i+1.,wrap));
 return mix(mix(hash21(c.xy),hash21(c.zy),f.x),mix(hash21(c.xw),hash21(c.zw),f.x),f.y);
}
`;
