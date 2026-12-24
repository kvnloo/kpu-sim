import * as T from 'three';
// Projective appearance for measured faces ONLY. The fixed first-hit map is
// computed once from the mesh. Newly revealed geometry uses the studio BRDF.
export const vertexShader = `attribute vec2 coat;
varying vec3 P,N; varying vec2 st,mat;
void main(){P=position; N=normal; st=uv;mat=coat;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const fragmentShader = `
varying vec3 P,N;varying vec2 st,mat;
uniform sampler2D source,plate,depthRef,shadowAtlas;uniform mat4 keyProjection;
float keyLight(vec3 p,vec3 n){
 vec3 q=(keyProjection*vec4(p+n*1.5,1.)).xyz*.5+.5;
 if(min(min(q.x,q.y),min(1.-q.x,1.-q.y))<.002)return 1.;
 float vis=0.;
 for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
  float d=texture2D(shadowAtlas,q.xy+vec2(float(i),float(j))*.00088).x;
  vis+=smoothstep(-.00034,.00034,d+.00035-q.z);
 }
 return .34+.66*vis/25.;
}
uniform float clock,registration,scaleF;
uniform mat4 projector;uniform vec3 eye,center;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float lin(float a,float b){return 1.-smoothstep(.0,b,abs(a));}
void main(){
 vec3 n=normalize(N);float nv=max(0.,dot(n,eye));vec3 r=reflect(-eye,n);
 float fres=pow(1.-nv,3.);float cold=clamp(.5+.5*r.y,0.,1.);
 vec3 ice=vec3(.22,.84,1.12), brass=vec3(1.,.43,.094);
 vec3 soft=mix(vec3(.09,.12,.17),vec3(.78,.9,1.),cold);
 float strip=lin(r.x+.45*r.z-.32,.11)+.68*lin(r.z-.54,.09);
 vec3 spec=strip*vec3(.77,.92,1.)+lin(r.x+.04,.035)*vec3(.95,.56,.32);
 float l=.22+.65*max(0.,dot(normalize(vec3(-.35,.9,.26)),n))+.13*max(0.,n.y);
 float noise=hash(floor(P.xz*1.8)+P.y*.025);
 float brushed=sin(P.y*11.+P.z*1.2+P.x*1.2)*.025;
 int k=int(mat.x+.5);vec3 c=vec3(.03);float a=1.;
 if(k==0){
  vec2 xy=(P.xz-center.xz)/scaleF;xy=mat2(.707,-.707,.707,.707)*xy;
  vec2 cell=abs(fract(xy/108.+.5)-.5);float rim=max(cell.x,cell.y);
  vec3 board=texture2D(plate,xy/1380.+.5).rgb;
  float edge=max(abs(xy.x),abs(xy.y));
  c=vec3(.042,.073,.111)+.71*board+.04*spec;
  if(P.y> -5.){c*=.68+.3*smoothstep(.25,.5,rim);c+=ice*.075*lin(rim-.463,.013);c+=brass*.19*lin(rim-.486,.006);}
  else{c*=smoothstep(312.,500.,edge)*.84+.12;c+=ice*exp(-abs(edge-435.)*.027)*.55;}
 }else if(k==1){c=soft*(.36+brushed+.042*noise)*l+spec*.55+fres*ice*.35;}
 else if(k==2){c=vec3(.038,.06,.091)*l+soft*(.081+.025*noise)+spec*.125+ice*fres*.14;}
 else if(k==3){
  vec2 uv=mat2(.707,-.707,.707,.707)*(P.xz-center.xz)/scaleF;
  vec2 f=abs(fract(uv/4.5)-.5);vec2 m=abs(fract(uv/22.)-.5);
  float g=max(f.x,f.y),line=lin(max(m.x,m.y)-.48,.055);
  c=vec3(.067,.104,.125)+vec3(.08,.107,.125)*(1.-smoothstep(.28,.49,g))+.049*noise+.24*spec;
  c+=line*ice*.07+vec3(1.,.54,.11)*smoothstep(.36,.94,mat.y)*(.18+line*.16);
 }else if(k==4){c=vec3(.034,.19,.36)*l+.43*spec+ice*(.09+.48*fres);}
 else if(k==5){c=brass*vec3(1.21,1.02,.9)+.13*soft+.21*spec;}
 else if(k==6){c=soft*(.45+.37*fres)+ice*.13+spec*.76;}
 else if(k==7){
  float x=fract(st.x*6.-clock*1.95+mat.y);float cap=smoothstep(.08,.14,x)*(1.-smoothstep(.55,.61,x));
  c=vec3(.23,.06,.011)+brass*(.15+.36*nv+cap*.77)+cap*vec3(.65,.49,.18)*pow(nv,3.)+.26*spec;
 }else if(k==8){
  vec3 p=P/scaleF;float spark=step(.968,hash(floor((p.xy+vec2(.5*p.z,0.))*.56)));
  c=mix(vec3(.22,.44,.66),vec3(.99,.71,.41),.55+.38*sin(p.y*.043+p.x*.017));
  c+=.42*spec+.54*fres*ice+spark*.59;
 }else if(k==9){c=soft*(.56+brushed+.09*noise)*l+spec*.48+brass*.094;}
 else if(k==10){c=vec3(.083,.82,1.26)+.15*spec;}
 else {c=vec3(.23,.43,.59)+fres*ice*.64+spec*.97; a=.14+.67*fres+.13*strip;}
 if(k<=4 || k==9){
  float vis=keyLight(P,n);
  c=c*(.1+.9*vis)+vec3(.016,.029,.045)*(1.-vis);
  c+=vec3(.039,.018,.008)*max(0.,n.y)*smoothstep(0.,.6,vis);
 }
 // Orthographic UVs are attached to world space, never the moving camera.
 vec3 p=(projector*vec4(P,1.)).xyz*.5+.5;vec2 q=p.xy;
 float d=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
 float blocked=smoothstep(.001,.005,p.z-texture2D(depthRef,q).x);
 float lock=pow(registration,k==0?5.:1.)*smoothstep(-.001,.002,d)*(1.-blocked*(1.-pow(registration,18.)));
 vec3 donor=texture2D(source,q).rgb;
 if(k==11){a=mix(a,.94,lock);} 
 float moving=sin(38.*st.x-clock*12.+mat.y*7.);
 if(k==7||k==11){donor+=brass*(.025+.055*moving)*max(donor.r-donor.b,0.);}
 c=mix(c,max(vec3(0.),donor),.992*lock);
 gl_FragColor=vec4(c,a);
}`;
export function optics(renderer) {
  const half = renderer.extensions.has('EXT_color_buffer_float');
  const target = new T.WebGLRenderTarget(1, 1, {
    type: half ? T.HalfFloatType : T.UnsignedByteType,
    samples: half ? 2 : 0,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const m = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { capture: { value: target.texture }, reg: { value: 1 } },
    vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 u;uniform sampler2D capture; uniform float reg;
 void main(){vec3 c=texture2D(capture,u).rgb;
 vec3 haze=textureLod(capture,u,2.5).rgb*.36+textureLod(capture,u,4.2).rgb*.4+textureLod(capture,u,5.3).rgb*.24;
 c+=(1.-reg)*max(haze-.24,vec3(0.))*.39;
 float pk=max(c.r,max(c.g,c.b));if(pk> .84)c*=mix(.84+.24*(1.-exp(-4.167*(pk-.84))),min(pk,1.),reg)/pk;
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
  });
  scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), m));
  return (world, view, reg) => {
    const { width: w, height: h } = renderer.domElement;
    if (w !== target.width || h !== target.height) target.setSize(w, h);
    renderer.setRenderTarget(target);
    renderer.render(world, view);
    renderer.setRenderTarget(null);
    m.uniforms.reg.value = reg;
    renderer.render(scene, cam);
  };
}
