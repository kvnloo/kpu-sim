import * as T from 'three';
// Keep radiance linear until the lens pass. Highlights from intersecting signals
// then roll off with the metal highlights, instead of clipping after compositing.
export function lens(renderer, camera, world) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return () => renderer.render(world, camera);
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: true, samples: 2 });
  const shader = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { image: { value: target.texture }, stepUV: { value: new T.Vector2() }, iris: { value: 1 } },
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 v; uniform sampler2D image; uniform vec2 stepUV; uniform float iris;
 void main(){
 vec3 c=texture2D(image,v).rgb;
 // A tilt-shift focus band, kept out of the plan view.
 float blur=iris*smoothstep(.16,.51,abs(v.y-.5));
 if(blur>.055){vec3 sum=c;vec2 d=vec2(.8,.6);mat2 rot=mat2(-.737,.675,-.675,-.737);
 for(int i=1;i<=13;i++){d=rot*d;vec2 uv=clamp(v+d*stepUV*sqrt(float(i))*blur,vec2(.001),vec2(.999));sum+=texture2D(image,uv).rgb;}c=sum/14.;}
 // Compress specular highlights smoothly before the primary display transform.
 float peak=max(max(c.r,c.g),c.b); if(peak>1.25)c*=(1.25+1.9*(1.-exp(-(peak-1.25)/1.9)))/peak;
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), shader),
    post = new T.Scene(),
    orth = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  sheet.frustumCulled = false;
  post.add(sheet);
  return (k) => {
    const w = renderer.domElement.width,
      h = renderer.domElement.height;
    if (target.width !== w || target.height !== h) {
      target.setSize(w, h);
      shader.uniforms.stepUV.value.set(1 / w, 1 / h);
    }
    shader.uniforms.iris.value = { plan: 0, die: 0.5, mesh: 1.05, macro: 1.45, loom: 0.79 }[k];
    renderer.setRenderTarget(target);
    renderer.render(world, camera);
    renderer.setRenderTarget(null);
    renderer.render(post, orth);
  };
}
