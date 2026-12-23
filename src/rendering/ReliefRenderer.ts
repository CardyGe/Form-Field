import * as THREE from 'three';
import { ConcertinaSheet } from './ConcertinaSheet';
import type { Layer } from '../shared/types';
import { sourceViewMatrix } from './source-view';
import { flowHash, phraseTime, smooth, TAU } from './flow-field';
import { surfaceFieldGLSL,type PreparedSurface } from './surface-fields';
import { delayOrder, stagedTime } from '../core/timing';

const panelVertex=/* glsl */`
attribute vec3 panelInfo;
varying vec3 vPanelLocal,vPanelFace,vPanelInfo,vPanelX,vPanelY,vPanelAt;
`;
/** Palette light for the panels, the pleated sheet and the wall behind them. Colours 1 to 5; the sixth stays the wall. */
const panelLight=/* glsl */`
varying vec3 vPanelLocal,vPanelFace,vPanelInfo,vPanelX,vPanelY,vPanelAt;
uniform vec3 uPanelPalette[6];uniform float uPanelLight,uPanelBands,uPanelTurn,uPanelClock,uPanelGlow,uPanelBevel;
vec3 panelRamp(float t){t=fract(t)*5.;float f=fract(t);int i=int(t);return mix(uPanelPalette[i%5],uPanelPalette[(i+1)%5],f*f*(3.-2.*f));}
vec3 panelBehind(vec2 p){
 float b=.5+.5*sin(4.1*p.x+uPanelClock+2.1*sin(3.3*p.y-uPanelClock)),c=.5+.5*cos(5.3*p.y-2.*uPanelClock+1.7*sin(2.7*p.x+uPanelClock));
 return panelRamp(.5+(p.x*.45+p.y*.3)*uPanelBands+uPanelTurn)*(.14+2.1*b*b*(.3+.7*c));
}
vec3 panelRoom(vec3 n,vec3 view,float place,float rough){
 // Flat panels share a normal, so the room also slides with where they hang: one reflection sweeps the whole wall.
 vec3 r=reflect(-view,n);vec2 at=r.xy+vPanelAt.xy*vec2(.55,.8);
 float wall=.5+.5*sin(4.2*at.y+2.6*at.x+1.2*sin(2.1*at.x-uPanelClock)+uPanelClock);
 vec3 c=panelRamp(place+.16*at.x+.1*at.y)*(.07+.98*wall*wall);
 float strip=exp(-pow((at.y-.35+.5*at.x)/(.05+.3*rough),2.));
 c+=mix(panelRamp(place+.1),vec3(1.),.7)*strip*.85;
 return c+panelRamp(place+.4)*pow(1.-clamp(dot(n,view),0.,1.),2.5)*.9;
}
`;
/** Real hinged solids, lit together in one scene. Artistic references: Limelight
 * Interconnection and Bot & Dolly Box; see the source register in the projection plan.
 * The virtual audience/camera is fixed; this does not calibrate physical projectors.
 */
export class ReliefRenderer {
  private readonly scene=new THREE.Scene();
  private readonly camera=new THREE.PerspectiveCamera(38,1,.1,40);
  private readonly geometry=new THREE.BoxGeometry(1,1,1);
  private readonly material=new THREE.MeshPhysicalMaterial({roughness:.45,metalness:.12,clearcoatRoughness:.18});
  private readonly depthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  private readonly pieces=new THREE.InstancedMesh(this.geometry,this.material,2048);
  private readonly info=new THREE.InstancedBufferAttribute(new Float32Array(2048*3),3);
  private readonly light={uPanelPalette:{value:Array.from({length:6},()=>new THREE.Color())},uPanelLight:{value:0},uPanelBands:{value:.6},uPanelTurn:{value:0},uPanelClock:{value:0},uPanelGlow:{value:0},uPanelBevel:{value:.12}};
  private readonly boardGeometry=new THREE.PlaneGeometry(1,1);
  private readonly boardMaterial=new THREE.MeshStandardMaterial({color:0x101820,roughness:.8});
  private readonly board=new THREE.Mesh(this.boardGeometry,this.boardMaterial);
  private readonly key=new THREE.DirectionalLight(0xffe7ce,3);
  private readonly fill=new THREE.HemisphereLight(0xb4d9ea,0x13152b,.8);
  private readonly inverse={value:new THREE.Matrix3()};
  private readonly surfaceUniforms={uReliefView:{value:new THREE.Matrix3()},uReliefResolution:{value:new THREE.Vector2()},uSurface:{value:null as THREE.Texture|null},uSurfaceRole:{value:0},uSurfaceInfluence:{value:0}};
  private readonly audienceProjection={value:new THREE.Matrix4()};
  private readonly sheetGeometry = new ConcertinaSheet();
  private readonly copper = new THREE.MeshPhysicalMaterial({
    vertexColors: true, side: THREE.DoubleSide, metalness: .32, clearcoatRoughness: .27,
  });
  private readonly sheet = new THREE.Mesh(this.sheetGeometry, this.copper);
  private readonly rim = {value: new THREE.Color()};
  constructor(){
    this.geometry.setAttribute('panelInfo',this.info);this.info.setUsage(THREE.DynamicDrawUsage);
    this.camera.position.set(0,0,7);this.camera.lookAt(0,0,0);
    this.pieces.frustumCulled=false;this.pieces.castShadow=true;this.pieces.receiveShadow=true;
    this.pieces.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pieces.customDepthMaterial=this.depthMaterial;
    this.depthMaterial.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.surfaceUniforms,{uAudienceProjection:this.audienceProjection});
      shader.vertexShader='uniform mat4 uAudienceProjection;varying vec4 vSurfaceProjection;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        vec4 surfaceWorld=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        surfaceWorld=instanceMatrix*surfaceWorld;
        #endif
        vSurfaceProjection=uAudienceProjection*modelMatrix*surfaceWorld;`);
      shader.fragmentShader='varying vec4 vSurfaceProjection;\n'+surfaceFieldGLSL+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`if(surfaceCoverage(vSurfaceProjection.xy/vSurfaceProjection.w*.5+.5)<.5)discard;\n#include <alphatest_fragment>`);
    };
    this.board.position.z=-.12;this.board.receiveShadow=true;this.board.frustumCulled=false;
    this.key.castShadow=true;this.key.shadow.mapSize.set(1024,1024);this.key.shadow.camera.left=-4;this.key.shadow.camera.right=4;this.key.shadow.camera.top=4;this.key.shadow.camera.bottom=-4;
    this.key.shadow.bias=-.0003;this.key.shadow.normalBias=.015;
    for(const mat of [this.material,this.boardMaterial,this.copper]){
      mat.toneMapped=false;mat.transparent=true;mat.premultipliedAlpha=true;mat.onBeforeCompile=shader=>{
        shader.uniforms.uReliefInverse=this.inverse;
        Object.assign(shader.uniforms,this.surfaceUniforms);
        Object.assign(shader.uniforms,this.light);
        shader.vertexShader='uniform mat3 uReliefInverse;\n'+panelVertex+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          vPanelLocal=position;vPanelFace=normal;vPanelInfo=panelInfo;vec4 panelAt=vec4(transformed,1.);
          mat4 panelMatrix=modelMatrix;
          #ifdef USE_INSTANCING
          panelMatrix=modelMatrix*instanceMatrix;
          #endif
          vPanelAt=(panelMatrix*panelAt).xyz;vPanelX=normalize(panelMatrix[0].xyz);vPanelY=normalize(panelMatrix[1].xyz);`);
        shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
          vec2 screen=(uReliefInverse*vec3(gl_Position.xy/gl_Position.w*.5+.5,1.)).xy;
          gl_Position.xy=(screen*2.-1.)*gl_Position.w;`);
        const role=mat===this.boardMaterial?`if(uPanelGlow>0.)outgoingLight=outgoingLight*(1.-.7*uPanelGlow)+panelBehind(vPanelAt.xy)*uPanelGlow;`
          :mat===this.copper?`if(uPanelLight>0.){float shade=clamp(dot(outgoingLight,vec3(.2126,.7152,.0722))*2.6,0.,1.);
            outgoingLight=mix(outgoingLight,panelRoom(normal,normalize(vViewPosition),vFoldUv.x*uPanelBands+uPanelTurn+(gl_FrontFacing?0.:.45),roughnessFactor)*mix(.2,1.,shade),uPanelLight);}`
          :`if(uPanelLight>0.||uPanelGlow>0.){
            vec3 view=normalize(vViewPosition),n=normal;bool flat_=abs(vPanelFace.z)>.5;
            vec2 size=1./max(vec2(1.e-4),vec2(length(vec2(dFdx(vPanelLocal.x),dFdy(vPanelLocal.x))),length(vec2(dFdx(vPanelLocal.y),dFdy(vPanelLocal.y)))));
            float shortest=min(size.x,size.y);vec2 inset=(.5-abs(vPanelLocal.xy))*size/shortest;
            float place=vPanelInfo.x+(vPanelFace.z<-.5?.5:0.)+(flat_?0.:.18);
            if(flat_){vec2 k=1.-smoothstep(vec2(0.),vec2(uPanelBevel*vPanelInfo.z),inset);n=normalize(n+(vPanelX*sign(vPanelLocal.x)*k.x+vPanelY*sign(vPanelLocal.y)*k.y)*1.1);}
            float shade=clamp(dot(outgoingLight,vec3(.2126,.7152,.0722))*2.6,0.,1.);
            vec3 lit=mix(outgoingLight,panelRoom(n,view,place,roughnessFactor)*mix(.16,1.,shade),uPanelLight);
            // Light from behind catches the sides, strongest next to the wall.
            float spill=flat_?0.:1.-smoothstep(-.5,.5,vPanelLocal.z);
            outgoingLight=lit*(1.-.55*uPanelGlow)+panelBehind(vPanelAt.xy)*uPanelGlow*(spill*.9+.12*vPanelInfo.y);}`;
        shader.fragmentShader='uniform mat3 uReliefView;uniform vec2 uReliefResolution;\n'+panelLight+surfaceFieldGLSL+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`diffuseColor.a*=surfaceCoverage((uReliefView*vec3(gl_FragCoord.xy/uReliefResolution,1.)).xy);if(diffuseColor.a<.001)discard;\n${role}\n#include <opaque_fragment>`);
      };
    }
    const sharedCompile = this.copper.onBeforeCompile;
    this.copper.onBeforeCompile = (shader, renderer) => {
      sharedCompile.call(this.copper, shader, renderer);
      shader.uniforms.uCopperRim = this.rim;
      shader.vertexShader = 'varying vec2 vFoldUv;\n' + shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nvFoldUv=uv;');
      shader.fragmentShader = 'varying vec2 vFoldUv; uniform vec3 uCopperRim;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float edge = min(vFoldUv.x, 1.0 - vFoldUv.x);
        float rim = 1.0 - smoothstep(0.0, max(.012, fwidth(edge)), edge);
        float brush = sin(vFoldUv.y*1700.0 + 1.7*sin(vFoldUv.x*5.0));
        diffuseColor.rgb *= 1.0 + brush*.055*(1.0-smoothstep(.001,.003,fwidth(vFoldUv.y)));
        diffuseColor.rgb = mix(diffuseColor.rgb,uCopperRim,.62*rim);
      `).replace('#include <opaque_fragment>', `
        // Reflection of a broad studio strip across the brushed metal.
        vec3 reflected = reflect(-normalize(vViewPosition), normal);
        float band = reflected.x*.68 + reflected.y*.54 + reflected.z*.32;
        float softbox = exp(-14.0 * pow(band-.36, 2.0));
        outgoingLight += uCopperRim * softbox * (.08 + .25 * (1.0 - roughnessFactor));
        #include <opaque_fragment>
      `);
    };
    this.sheet.frustumCulled = false;
    this.sheet.receiveShadow = this.sheet.castShadow = true;
    this.sheet.customDepthMaterial = this.depthMaterial;
    this.scene.add(this.sheet,this.pieces,this.board,this.key,this.key.target,this.fill);
  }
  draw(renderer:THREE.WebGLRenderer,layer:Layer,phase:number,width:number,height:number,target:THREE.WebGLRenderTarget,surface?:PreparedSurface){
    const p=layer.params,aspect=width/height,scale=p.scale,spacing=1/p.columns;
    const view=sourceViewMatrix(layer.transform,aspect);this.inverse.value.copy(view).invert();
    const u=this.surfaceUniforms;u.uReliefView.value.copy(view);u.uReliefResolution.value.set(width,height);u.uSurface.value=surface?.texture??null;u.uSurfaceRole.value=surface?.role??0;u.uSurfaceInfluence.value=surface?.influence??0;
    // Match the source field at z=0. Perspective then supplies consistent depth foreshortening.
    const near=7+(1.15*scale-7)*Math.sqrt(p.panelView??0);this.camera.position.z=near;
    this.camera.aspect=aspect;this.camera.fov=2*Math.atan(scale/(2*near))*180/Math.PI;this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();this.audienceProjection.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
    // Set before the panels are posed: they read this frame's turn.
    const colors = layer.palette.map(c => new THREE.Color(c)),l=this.light,moving=(p.panelMove??0)>0;
    colors.forEach((c,i)=>l.uPanelPalette.value[i].copy(c));
    l.uPanelLight.value=p.panelLight??0;l.uPanelBands.value=p.panelBands??.6;l.uPanelGlow.value=p.panelGlow??0;l.uPanelBevel.value=p.bevel;l.uPanelClock.value=p.motion>0?phase:0;l.uPanelTurn.value=l.uPanelClock.value/TAU*(p.panelCycle??1);
    this.sheet.visible = p.reliefMode === 2;
    this.pieces.visible = !this.sheet.visible;
    if (this.sheet.visible) {
      this.sheetGeometry.pose(layer, phase);
      this.copper.roughness = p.roughness;
      this.copper.clearcoat = p.clearcoat;
      this.rim.value.set(layer.palette[4]);
    } else {
      this.posePanels(layer, phase, aspect, scale, spacing, view);
    }
    // A panel that turns over needs room behind it.
    this.board.position.z=moving?-.12-.75*spacing:-.12;
    // Lit walls get a sharper shadow fitted to the view; older ones keep the shadow they were made with.
    const lit=moving||p.panelLight>0||p.panelWave>0,reach=lit?Math.max(1.4,Math.hypot(aspect,1)*scale*.5/Math.min(1,layer.transform.scale)+.4):4,sun=this.key.shadow.camera,texels=lit?2048:1024;
    if(this.key.shadow.mapSize.x!==texels){this.key.shadow.mapSize.set(texels,texels);this.key.shadow.map?.dispose();this.key.shadow.map=null;}
    if(sun.right!==reach){Object.assign(sun,{left:-reach,right:reach,top:reach,bottom:-reach});sun.updateProjectionMatrix();}
    this.material.roughness=p.roughness;this.material.clearcoat=p.clearcoat;
    this.board.visible=p.backgroundOpacity>0;this.boardMaterial.opacity=p.backgroundOpacity;this.boardMaterial.color.copy(colors[5]);this.board.scale.set(100,100,1);
    this.key.position.set(Math.cos(p.lightAngle)*4,Math.sin(p.lightAngle)*4,2+p.lightHeight*3);this.key.intensity=3;this.key.castShadow=p.shadow>0;this.key.shadow.intensity=p.shadow;this.fill.intensity=.2+p.fillLight*2;
    const clear=renderer.autoClear;renderer.autoClear=false;
    try{renderer.setRenderTarget(target);renderer.render(this.scene,this.camera);}finally{renderer.autoClear=clear;}
  }
  private posePanels(layer: Layer, phase: number, aspect: number, scale: number, spacing: number, view: THREE.Matrix3) {
    const p = layer.params;
    const bounds=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>new THREE.Vector3(x,y,1).applyMatrix3(view));
    const x0=Math.floor(Math.min(...bounds.map(v=>(v.x-.5)*aspect*scale))/spacing)-2,x1=Math.ceil(Math.max(...bounds.map(v=>(v.x-.5)*aspect*scale))/spacing)+2;
    const y0=Math.floor(Math.min(...bounds.map(v=>(v.y-.5)*scale))/spacing)-2,y1=Math.ceil(Math.max(...bounds.map(v=>(v.y-.5)*scale))/spacing)+2;
    const stride=Math.max(1,Math.ceil(Math.sqrt((x1-x0+1)*(y1-y0+1)/2048)));
    const time=phraseTime(phase/TAU*p.cycles+p.phaseOffset,p.motion,p.phrase)*TAU;
    const matrix=new THREE.Matrix4(),position=new THREE.Vector3(),rotation=new THREE.Quaternion(),size=new THREE.Vector3(),axis=new THREE.Vector3();
    const color=new THREE.Color(),colors=layer.palette.map(c=>new THREE.Color(c));let count=0;
    // Mixed panel sizes: a seeded 4×4 block becomes one large panel, or splits
    // into 2×2 panels, each of which may split into single cells.
    const mix=stride===1?(p.panelMix??0):0;
    const panelAt=(ix:number,iy:number)=>{
      if(mix<=0)return {ox:ix,oy:iy,n:1};
      const bx=Math.floor(ix/4)*4,by=Math.floor(iy/4)*4;
      if(flowHash(bx,by,p.seed+77)<mix*.35)return {ox:bx,oy:by,n:4};
      const mx=Math.floor(ix/2)*2,my=Math.floor(iy/2)*2;
      if(flowHash(mx,my,p.seed+131)<mix*.6)return {ox:mx,oy:my,n:2};
      return {ox:ix,oy:iy,n:1};
    };
    const timed=(p.delaySpread??0)>0||(p.pause??0)>0;
    outer:for(let iy=Math.floor(y0/stride)*stride;iy<=y1;iy+=stride)for(let ix=Math.floor(x0/stride)*stride;ix<=x1;ix+=stride){
      if(count>=2048)break outer;
      const panel=panelAt(ix,iy);if(panel.ox!==ix||panel.oy!==iy)continue;
      const n=panel.n,cx=ix+n/2,cy=iy+n/2;
      const id=flowHash(ix,iy,p.seed),group=flowHash(Math.floor(ix/3),Math.floor(iy/3),p.seed+41);
      const clock=timed?stagedTime(time,delayOrder(cx*spacing/scale,cy*spacing/scale,aspect,p.delayShape),p.delaySpread,p.pause):time;
      const wave=clock-((cx-.5)*.17+(cy-.5)*.11)*p.waveCount+group*p.phaseSpread*2;
      const opening=p.opening*(.08+.92*smooth(.5+.5*Math.sin(wave)))*p.motion;
      if(p.panelMove||p.panelWave||p.panelLight){
        this.poseMoving(p,count,clock,(cx+(n===1?(Math.abs(iy)%2)*p.stagger*.5:0))*spacing,cy*spacing,n,id,spacing,scale,opening,matrix,position,rotation,size,axis);
        color.copy(colors[0]).lerp(colors[2],.15+id*.32);this.pieces.setColorAt(count,color);count++;continue;
      }
      const angle=opening*1.55,orientation=p.axis===0?0:p.axis===1?Math.PI/2:Math.PI/4;
      axis.set(-Math.sin(orientation),Math.cos(orientation),0);rotation.setFromAxisAngle(axis,angle);
      const piece=n===1?spacing*stride*(1-p.gap):spacing*stride*(n-p.gap),hinge=piece*(.5+p.hingeBias*.25);
      const center=new THREE.Vector3(hinge*Math.cos(orientation),hinge*Math.sin(orientation),0).applyQuaternion(rotation);
      position.set((cx+(n===1?(Math.abs(iy)%2)*p.stagger*.5:0))*spacing+center.x-hinge*Math.cos(orientation),cy*spacing+center.y-hinge*Math.sin(orientation),center.z);
      size.set(piece,piece*(1-p.organic*.18*id),spacing*(.08+p.depth*.22));matrix.compose(position,rotation,size);this.pieces.setMatrixAt(count,matrix);
      color.copy(colors[0]).lerp(colors[2],.15+id*.32).multiplyScalar(.85+group*.2);this.pieces.setColorAt(count,color);count++;
    }
    this.pieces.count=count;this.info.needsUpdate=true;this.pieces.instanceMatrix.needsUpdate=true;if(this.pieces.instanceColor)this.pieces.instanceColor.needsUpdate=true;
  }
  /** One panel in a wave: hinged open, turned over, or pushed out. x and y are field coordinates, the frame's height being `scale`. */
  private poseMoving(p:Layer['params'],index:number,clock:number,x:number,y:number,n:number,id:number,spacing:number,scale:number,sweep:number,matrix:THREE.Matrix4,position:THREE.Vector3,rotation:THREE.Quaternion,size:THREE.Vector3,axis:THREE.Vector3){
    const u=x/scale,v=y/scale,r=Math.hypot(u,v),a=Math.atan2(v,u);
    const order=[u*.6+v*.35,r,Math.abs(u)+Math.abs(v),.32*Math.sin(5.1*u+2*Math.sin(3.7*v))+.3*Math.cos(4.3*v-1.6*u),r*.8-a/TAU/Math.max(1,p.waveCount)*Math.max(1,Math.round(p.waveCount/2))][p.panelWave??0]!;
    const turn=clock/TAU-order*p.waveCount*.62-id*p.phaseSpread*.35,f=turn-Math.floor(turn),wave=.5-.5*Math.cos(f*TAU);
    const lift=p.panelWave?p.opening*(wave*wave*(3-2*wave))*p.motion:sweep;
    const side=spacing*(n-p.gap),deep=spacing*(.08+p.depth*.22),orientation=p.axis===0?0:p.axis===1?Math.PI/2:Math.PI/4,c=Math.cos(orientation),s=Math.sin(orientation);
    axis.set(-s,c,0);position.set(x,y,0);
    if(p.panelMove===1){
      // Half a turn, a hold, the other half, a hold: the loop closes on a whole turn.
      const half=f*2,k=Math.floor(half),g=smooth(Math.min(1,(half-k)/.55)),angle=Math.PI*(k+g)*(p.motion>0?1:0);
      rotation.setFromAxisAngle(axis,angle);position.z=Math.abs(Math.sin(angle))*side*.32*p.opening;
      size.set(side,side,deep);
    }else if(p.panelMove===2){
      rotation.identity();const rise=lift*Math.min(.42*scale,spacing*4)*(.35+p.depth*.65);
      // Each piston is a block that reaches back into the wall, so its sides show all the way down.
      size.set(side,side,deep+rise+spacing*.5);position.z=rise-(deep+rise+spacing*.5)/2;
    }else{
      rotation.setFromAxisAngle(axis,lift*1.45);const hinge=side*(.5+p.hingeBias*.25);
      const at=new THREE.Vector3(hinge*c,hinge*s,0).applyQuaternion(rotation);
      position.set(x+at.x-hinge*c,y+at.y-hinge*s,-at.z);rotation.setFromAxisAngle(axis,lift*1.45);
      position.z=Math.abs(at.z);if(at.z<0)rotation.setFromAxisAngle(axis,-lift*1.45),at.set(hinge*c,hinge*s,0).applyQuaternion(rotation),position.set(x+at.x-hinge*c,y+at.y-hinge*s,at.z);
      size.set(side,side,deep);
    }
    size.y*=1-p.organic*.18*id;matrix.compose(position,rotation,size);this.pieces.setMatrixAt(index,matrix);
    this.info.setXYZ(index,(u*.55+v*.4)*(p.panelBands??.6)+id*.09+this.light.uPanelTurn.value,lift,1/n);
  }
  dispose(){this.copper.dispose();this.sheetGeometry.dispose();this.geometry.dispose();this.boardGeometry.dispose();this.material.dispose();this.depthMaterial.dispose();this.boardMaterial.dispose();this.key.shadow.dispose();this.pieces.dispose();}
}
