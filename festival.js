// Floating chōchin, light trails and aerial blossoms for the evening regatta.
const tau = 2 * Math.PI;
const player = [
  [0.02, 1, 0.96],
  [0.09, 0.79, 1],
  [0.27, 1, 0.78],
  [0.62, 0.99, 1],
];
const rival = [
  [1, 0.19, 0.42],
  [1, 0.39, 0.31],
  [1, 0.19, 0.64],
  [1, 0.72, 0.81],
];
const show = [
  [1, 0.32, 0.61],
  [0.1, 0.95, 1],
  [1, 0.71, 0.15],
  [0.72, 0.42, 1],
  [0.36, 1, 0.58],
];
const gold = [1, 0.73, 0.31],
  pearl = [1, 0.94, 0.76],
  amber = [1, 0.48, 0.14];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (x) => Math.max(0, Math.min(x, 1));

// Reuse two small streaming buffers for the entire display, regardless of the
// number of simultaneous blossoms. Point sizes are specified in world units.
function lightBatch(T, scene, points, capacity) {
  const geometry = new T.BufferGeometry();
  const data = new T.InterleavedBuffer(new Float32Array(capacity * 8), 8).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', new T.InterleavedBufferAttribute(data, 3, 0));
  geometry.setAttribute('tint', new T.InterleavedBufferAttribute(data, 4, 3));
  geometry.setAttribute('diameter', new T.InterleavedBufferAttribute(data, 1, 7));
  const material = new T.ShaderMaterial({
    uniforms: { focal: { value: 700 } },
    vertexShader: `
      attribute vec4 tint;
      attribute float diameter;
      uniform float focal;
      varying vec4 color;
      void main(){
        vec4 eye = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(diameter * focal / max(-eye.z,1.), 2., 420.);
        color = tint;
      }`,
    fragmentShader: points
      ? `
      varying vec4 color;
      void main(){
        vec2 p = gl_PointCoord * 2. - 1.;
        float q = dot(p,p);
        float core = exp(-q*64.);
        float glow = exp(-q*5.)*(1.-smoothstep(.65,1.,q));
        gl_FragColor = vec4(mix(color.rgb,vec3(1.),core*.91), color.a*(glow*.66+core*.66));
      }`
      : 'varying vec4 color; void main(){gl_FragColor = color;}',
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = points ? new T.Points(geometry, material) : new T.LineSegments(geometry, material);
  const viewport = new T.Vector2();
  if (points)
    mesh.onBeforeRender = (renderer, scene, camera) => {
      material.uniforms.focal.value =
        renderer.getDrawingBufferSize(viewport).y * camera.projectionMatrix.elements[5] * 0.5;
    };
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = points ? 6 : 5;
  scene.add(mesh);
  let count = 0;
  function add(x, y, z, c, alpha, diameter = 1) {
    if (count >= capacity) return;
    const a = data.array;
    let i = count++ * 8;
    a[i++] = x;
    a[i++] = y;
    a[i++] = z;
    a[i++] = c[0];
    a[i++] = c[1];
    a[i++] = c[2];
    a[i++] = alpha;
    a[i] = diameter;
  }
  function flush() {
    mesh.visible = count > 0;
    geometry.setDrawRange(0, count);
    if (count) {
      data.clearUpdateRanges();
      data.addUpdateRange(0, count * 8);
      data.needsUpdate = true;
    }
    count = 0;
  }
  return { add, flush };
}

function lantern(T) {
  const paper = document.createElement('canvas');
  paper.width = 768;
  paper.height = 384;
  const g = paper.getContext('2d');
  const ink = g.createLinearGradient(0, 0, 0, 384);
  for (const [a, c] of [
    [0, '#652337'],
    [0.15, '#ee3924'],
    [0.4, '#ff9b37'],
    [0.5, '#ffbf55'],
    [0.6, '#ff9b37'],
    [0.85, '#ee3924'],
    [1, '#6e2132'],
  ])
    ink.addColorStop(a, c);
  g.fillStyle = ink;
  g.fillRect(0, 0, 768, 384);
  g.fillStyle = '#3b121da8';
  for (let i = 0; i <= 24; i++) g.fillRect(0, i * 16, 768, 1.9);
  // Four hand-drawn flower crests, so a face is always visible at sea.
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(96 + i * 192, 192);
    g.fillStyle = '#fff6c5';
    for (let j = 0; j < 5; j++) {
      g.beginPath();
      g.moveTo(0, -8);
      g.bezierCurveTo(-12, -18, -30, -54, -6, -76);
      g.lineTo(0, -68);
      g.lineTo(6, -76);
      g.bezierCurveTo(30, -54, 12, -18, 0, -8);
      g.fill();
      g.rotate(tau / 5);
    }
    g.beginPath();
    g.arc(0, 0, 6, 0, tau);
    g.fill();
    g.restore();
  }
  for (const y of [20, 364]) {
    g.fillStyle = '#411924';
    g.fillRect(0, y - 10, 768, 20);
    g.fillStyle = '#ffe489';
    g.fillRect(0, y - 3, 768, 6);
  }
  const map = new T.CanvasTexture(paper);
  map.colorSpace = T.SRGBColorSpace;
  const body = new T.Group();
  const lathe = (profile, settings) => {
    const geom = new T.LatheGeometry(
      profile.map((p) => new T.Vector2(...p)),
      28,
    );
    body.add(new T.Mesh(geom, new T.MeshBasicMaterial({ ...settings, toneMapped: false, fog: false })));
  };
  const profile = [];
  for (let j = 0; j <= 48; j++) {
    const n = j / 24 - 1;
    profile.push([4.97 - 2.44 * n ** 4 - (j % 2 ? 0 : 0.07), n * 6.45]);
  }
  lathe(profile, { map });
  lathe(
    [
      [0, -6.56],
      [2.71, -6.56],
      [2.71, -5.63],
      [0, -5.63],
      [0, 5.63],
      [2.71, 5.63],
      [2.71, 6.56],
      [0, 6.56],
    ],
    { color: 0x362027 },
  );
  lathe(
    [
      [0, -10.6],
      [0.63, -10.6],
      [0.22, -8.46],
      [0.58, -8.04],
      [0.22, -7.48],
      [0.2, -6.4],
      [0, -6.4],
    ],
    { color: 0xffb83d },
  );
  const loop = new T.Mesh(
    new T.TorusGeometry(1.61, 0.17, 5, 22),
    new T.MeshBasicMaterial({ color: 0xffd36c, toneMapped: false }),
  );
  loop.position.y = 6.84;
  body.add(loop);
  return body;
}

function marker(T, scene) {
  const root = new T.Group(),
    body = lantern(T);
  const zone = new T.RingGeometry(0.934, 1.032, 144);
  zone.rotateX(-Math.PI / 2);
  const ring = new T.Mesh(
    zone,
    new T.ShaderMaterial({
      uniforms: { clock: { value: 0 } },
      vertexShader: `
      varying vec2 p;
      uniform float clock;
      void main(){
        p = position.xz;
        vec3 a = position;
        a.y = .34*sin(p.x*17.+clock*1.7)+.29*cos(p.y*24.+clock);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(a,1.);
      }`,
      fragmentShader: `
      varying vec2 p;
      uniform float clock;
      void main(){
        float r = length(p);
        float a = atan(p.x,p.y);
        float edge = abs(r-1.);
        float glow = 1.-smoothstep(0.,.032,edge);
        float mainLine = 1.-smoothstep(.005,.016,edge);
        float dots = smoothstep(.84,.96,cos(48.*a-clock*1.68));
        float trace = dots*(1.-smoothstep(.008,.018,abs(r-.958)));
        float gleam = .5+.5*cos(5.*a+clock*1.95);
        vec3 tint = mix(vec3(1.,.43,.08),vec3(1.,.93,.57),mainLine*.84+gleam*.16);
        gl_FragColor = vec4(tint,clamp(.46*glow+mainLine+.86*trace,0.,1.));
      }`,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      toneMapped: false,
    }),
  );
  ring.material.forceSinglePass = true;
  ring.position.y = 1.38;
  root.add(ring, body);
  root.visible = false;
  scene.add(root);
  return { root, ring, body };
}

// A spherical chrysanthemum, a double halo, a trailing willow and a five-petal
// bloom. The open patterns face the viewer at bloom time, then stay in place.
function blossom(effect, camera) {
  const { x, z, shape, palette, scale } = effect;
  const yaw = Math.atan2(camera.position.x - x, camera.position.z - z);
  const right = Math.cos(yaw),
    ahead = Math.sin(yaw);
  const stars = [];
  const count = scale < 1 ? 62 : 104;
  for (let i = 0; i < count; i++) {
    const n = (i + 0.5) / count,
      t = n * tau,
      noise = Math.random();
    let a = shape === 0 ? i * 2.39996 : t;
    let up = 1 - n * 2,
      r = Math.sqrt(1 - up * up);
    let dx = r * Math.cos(a),
      dz = r * Math.sin(a);
    if (shape === 1 || shape === 3) {
      const radius = shape === 1 ? (i % 3 ? 1 : 0.57) : 0.76 + 0.24 * Math.cos(5 * a - 1.57);
      dx = radius * Math.cos(a);
      up = radius * Math.sin(a);
      dz = (noise - 0.5) * 0.37 + 0.21 * Math.sin(2 * a);
    } else if (shape === 2) {
      up = 0.23 + noise * 0.89;
      dx = Math.cos(a) * (0.48 + 0.52 * (1 - noise));
      dz = Math.sin(a) * (0.48 + 0.52 * (1 - noise));
    }
    const speed = scale * (shape === 0 ? 26 + noise * 19 : 38 + noise * 4.2);
    stars.push({
      vx: (dx * right + dz * ahead) * speed,
      vy: up * speed,
      vz: (dz * right - dx * ahead) * speed,
      g: shape === 2 ? 6.74 : 3.43,
      phase: noise * tau,
      life: 1.46 + Math.random() * 0.84 + (shape === 2 ? 0.46 : 0),
      color: i % 11 === 0 ? pearl : pick(palette),
    });
  }
  return stars;
}

export function createFestival(THREE, scene) {
  const dots = lightBatch(THREE, scene, true, 6400);
  const lines = lightBatch(THREE, scene, false, 15500);
  const { root, ring, body } = marker(THREE, scene);
  const effects = [];
  let clock = 0,
    sequence = 0;
  function burst(x, y, z, side = 'show') {
    const palette = side === 'player' ? player : side === 'rival' ? rival : show;
    function add(x, z, scale, delay, shape) {
      if (effects.length >= 8) effects.shift();
      effects.push({
        x,
        y,
        z,
        scale,
        shape,
        palette,
        age: -delay,
        color: pick(palette),
        height: (45 + Math.random() * 8) * scale,
      });
    }
    add(x, z, 1, 0, sequence++ % 4);
    if (side === 'show') {
      const angle = Math.random() * Math.PI;
      add(x + Math.cos(angle) * 25, z + Math.sin(angle) * 25, 0.78, 0.32, (sequence + 1) % 4);
    }
  }

  function setGoal(goal, radius = 75) {
    root.visible = !!goal;
    if (!goal) return;
    const p = goal.sea || goal;
    root.position.set(p.x, 0, p.z);
    ring.scale.set(radius, 1, radius);
    body.position.y = 12.6;
  }

  function lightGoal() {
    const { x, z } = root.position;
    ring.material.uniforms.clock.value = clock;
    body.rotation.set(0.046 * Math.cos(clock * 1.42), clock * 0.23, 0.085 * Math.sin(clock * 1.67));
    const y = (body.position.y = 12.6 + 0.74 * Math.sin(clock * 1.82));
    dots.add(x, y, z, amber, 0.71 + 0.12 * Math.sin(clock * 3), 48);
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4 + 0.48 * clock,
        u = (i / 40 + clock * 0.18) % 1;
      const r = 6 + Math.sin(i * 3.16 + clock) * 2.6;
      dots.add(x + Math.cos(a) * r, 2 + u * 20, z + Math.sin(a) * r, gold, Math.sin(u * Math.PI), 1.36);
    }
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24,
        phase = Math.sin(4 * clock + i);
      const dx = Math.sin(a) * ring.scale.x,
        dz = Math.cos(a) * ring.scale.z;
      dots.add(x + dx, 1.58, z + dz, pearl, 0.76 + 0.2 * phase, 3.85 + phase);
    }
    // A shimmering reflection in the crests beneath the lantern.
    for (let i = 0; i < 20; i++) {
      const a = i * 2.4 + clock * 0.16,
        r = i * 0.46;
      dots.add(
        x + Math.cos(a) * r,
        1.2 + 0.45 * Math.sin(i + clock * 3),
        z + Math.sin(a) * r,
        gold,
        0.52 - i * 0.019,
        4,
      );
    }
  }

  function lightDisplay(f, camera) {
    const { x, y, z, age, height, color, scale } = f;
    const t = age - 0.72;
    for (let i = 0; i < 46; i++) {
      const u = (age - i * 0.012) / 0.72;
      if (u < 0 || u > 1) continue;
      const w = i * 0.045;
      const px = x + Math.sin(tau * u) * 1.15 + w * Math.cos(i * 2.4);
      const pz = z + Math.sin(tau * 2 * u) * 0.62 + w * Math.sin(i * 2.4);
      dots.add(
        px,
        y + height * u * (1.37 - 0.37 * u),
        pz,
        i % 3 ? color : pearl,
        1 - i / 46,
        i === 0 ? 7 : 2.4 - w * 0.71,
      );
    }
    if (t < 0) return;
    const base = y + height;
    f.stars ??= blossom(f, camera);
    if (t < 0.52) {
      dots.add(x, base, z, color, 1 - t / 0.52, 28 + 36 * t);
      dots.add(x, base, z, pearl, 1 - t / 0.52, 13);
    }
    // Short broken reflections stretching across the water toward the viewer.
    const dx = camera.position.x - x,
      dz = camera.position.z - z;
    const distance = Math.max(1, Math.hypot(dx, dz));
    const shimmer = 0.52 * clamp(1 - t * 0.52);
    if (shimmer > 0)
      for (let i = 0; i < 26; i++) {
        const along = (Math.min(distance * 0.36, 52) * i) / 26;
        const phase = clock * 4.4 + i * 2.36;
        const offset = Math.sin(phase) * 3.3;
        const sx = x + (dx * along - dz * offset) / distance;
        const sz = z + (dz * along + dx * offset) / distance;
        const sy = 0.92 + 0.48 * Math.cos(phase);
        const intensity = shimmer * (1 - i / 27);
        dots.add(sx, sy, sz, color, intensity, 6.1);
        lines.add(sx, sy, sz, color, intensity);
        lines.add(sx + (dz * 2) / distance, sy, sz - (dx * 2) / distance, color, intensity * 0.56);
      }
    for (const star of f.stars) {
      const { vx, vy, vz, life, phase, g, color } = star;
      if (t > life) continue;
      const fade = clamp((life - t) * 1.8),
        intensity = fade * (0.86 + 0.14 * Math.sin(phase + 24 * t));
      let px = 0,
        py = 0,
        pz = 0;
      const length = f.shape === 2 ? 0.48 + 0.28 * t : 0.24 + 0.18 * t;
      for (let j = 0; j <= 8; j++) {
        const b = j / 8;
        const a = Math.max(0, t - length * b);
        const travel = (1 - Math.exp(-1.46 * a)) / 1.46;
        const u = x + vx * travel + a * a * 0.52,
          v = base + vy * travel - g * a * a,
          w = z + vz * travel;
        if (j) {
          lines.add(px, py, pz, color, intensity * (1.125 - b));
          lines.add(u, v, w, color, intensity * (1 - b));
        }
        if (j === 0) dots.add(u, v, w, color, intensity, (3.66 + 0.72 * Math.cos(phase)) * scale);
        else if (j % 2) {
          const twinkle = 0.58 + 0.42 * Math.cos(phase + 21 * t + j);
          dots.add(u, v, w, j === 5 ? gold : color, twinkle * intensity * (1 - b), 1.87 * scale);
        }
        if (!a) break;
        px = u;
        py = v;
        pz = w;
      }
    }
  }

  function update(dt, camera) {
    clock += dt;
    if (root.visible) lightGoal();
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i];
      f.age += dt;
      if (f.age > 3.5) effects.splice(i, 1);
      else if (f.age >= 0) lightDisplay(f, camera);
    }
    dots.flush();
    lines.flush();
  }

  function clear() {
    setGoal(null);
    effects.length = sequence = clock = 0;
    dots.flush();
    lines.flush();
  }
  return { burst, update, setGoal, clear };
}
