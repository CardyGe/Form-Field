/** Bends a flat field of tiles over a dome, round two centres or into a spiral. Every angle is kept, so nothing on a tile is squashed.
 *  Returns the place in tiles and a pixel's width there. N tiles go round; row is one tile's height, so that whole rows meet where a spiral closes. */
export const tileMapGLSL = /* glsl */`
vec2 tileTurn(float N,int kind,float row){return vec2(N,kind==3?max(1.,floor(N*.4/row+.5))*row:0.);}
vec3 tileMap(vec2 q,float px,float N,int kind,float row){
 if(kind==2){vec2 a=q-vec2(.5,0.),b=q+vec2(.5,0.);float A=max(dot(a,a),1e-7),B=max(dot(b,b),1e-7);
  return vec3(vec2(atan(a.y*b.x-a.x*b.y,dot(a,b)),.5*log(A/B))*N/TAU,px*N/TAU/sqrt(A*B));}
 vec2 n=tileTurn(N,kind,row);float r=max(length(q),1e-4),w=atan(q.x,q.y),l=log(r);
 return vec3(vec2(n.x*w-n.y*l,n.y*w+n.x*l)/TAU,px*length(n)/(TAU*r));
}
`;
