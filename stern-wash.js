// A single foam ribbon is laid down at the screws, retaining the heading of
// each sample. The same waves as the ocean move its vertices in all three axes.
export function createSternWash(T, scene, uniforms, waves, noise) {
  const rows = 64,
    cols = 15;
  const trail = Array.from({ length: rows }, () => ({}));
  const geo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(rows * cols * 3), 3).setUsage(T.DynamicDrawUsage);
  const info = new T.BufferAttribute(new Float32Array(rows * cols * 3), 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('wash', info);
  const indices = [];
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j,
        b = a + cols;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  geo.setIndex(indices);
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      ${waves}
      attribute vec3 wash;
      varying vec3 vWake;
      varying vec2 vSea;
      void main(){
        vWake=wash;
        vec2 p=position.xz;
        vSea=p;
        vec3 d=vec3(0.);
        float dist=distance(p,uCam.xz);
        for (int i=0;i<8;i++) {
          vec4 w=uWaves[i]; float k=6.2831853/w.w;
          float a=w.z*uAmp/k*waveFade(w,dist);
          float f=k*(dot(w.xy,p)-sqrt(9.8/k)*uTime);
          d.xz+=w.xy*a*cos(f);
          d.y+=a*sin(f);
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(position+d,1.);
      }`,
    fragmentShader: `
      ${noise}
      uniform float uLight,uTime;
      varying vec3 vWake;
      varying vec2 vSea;
      void main(){
        float age=vWake.y;
        float islands=vnoise(vSea*.54+uTime*.26);
        float spray=vnoise(vSea*1.83-uTime*.32);
        float churn=islands*.53+spray*.47;
        float x=abs(vWake.x+(islands-.5)*.26);
        float jet=1.-smoothstep(.1,.45,x);
        float seam=1.-smoothstep(.0,.16,abs(x-.70));
        float eddy=1.-smoothstep(.02,.16,abs(x-.34));
        float froth=clamp(jet*.79+seam*.95+eddy*.74+churn-.51,0.,1.);
        float mask=(1.-smoothstep(.76,1.,x))*(1.-smoothstep(.05,1.,age));
        float alpha=mask*vWake.z*(.18+.77*froth)*smoothstep(.16,.60,churn);
        vec3 foam=mix(vec3(.08,.65,.77),vec3(.94,1.,1.),froth);
        gl_FragColor=vec4(foam*(.24+.85*uLight),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'Stern wash';
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  let count = 0,
    head = 0;
  function reset() {
    count = 0;
    mesh.visible = false;
  }
  function update(boat, beam, time) {
    const dir = boat.vF < 0 ? -1 : 1;
    const dx = Math.sin(boat.yaw) * dir,
      dz = Math.cos(boat.yaw) * dir;
    const x = boat.x - dx * 26,
      z = boat.z - dz * 26;
    const last = trail[head];
    const power = Math.min(1, boat.speed / 10);
    const gap = count ? (x - last.x) ** 2 + (z - last.z) ** 2 : 0;
    if (gap > 24 ** 2 || time < last.time) reset();
    if (power > 0.08 && (!count || gap > 7 || time - last.time > 0.32)) {
      head = (head + 1) % rows;
      Object.assign(trail[head], { x, z, dx, dz, time, power });
      count = Math.min(count + 1, rows);
    }
    let used = 0;
    for (let i = 0; i < count; i++) {
      const p = trail[(head - i + rows) % rows];
      const age = (time - p.time) / 10;
      if (age > 1) break;
      const w = beam * 1.3 + age * (13 + p.power * 10);
      const strength = p.power * Math.min(1, (count - i - 1) * 0.4);
      const a = age * 9;
      for (let j = 0; j < cols; j++) {
        const t = (2 * j) / (cols - 1) - 1;
        const at = i * cols + j;
        pos.setXYZ(at, p.x + t * w * p.dz - p.dx * a, 0.22, p.z - t * w * p.dx - p.dz * a);
        info.setXYZ(at, t, age, strength);
      }
      used++;
    }
    count = used;
    mesh.visible = count > 1;
    if (!mesh.visible) return;
    geo.setDrawRange(0, (count - 1) * (cols - 1) * 6);
    pos.needsUpdate = info.needsUpdate = true;
  }
  return { update, reset };
}
