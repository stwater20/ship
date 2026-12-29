// Nose +Z, wheels at y = -1.25. The default livery is the sightseeing Sunbird.
const navy = 0x1b2c3b,
  metal = 0x8094a0,
  glass = 0x265c78;
const tau = Math.PI * 2;
const sides = [-1, 1];

// Each painted surface has its own vertex colors. Only the prop turns
// independently, so the entire airframe can share one draw call.
function paintShop(T) {
  const positions = [],
    colors = [],
    indices = [];
  const swatches = new Map();
  function face(tone, points) {
    if (!swatches.has(tone)) swatches.set(tone, new T.Color(tone));
    const c = swatches.get(tone),
      first = positions.length / 3;
    for (const v of points) {
      positions.push(...v);
      colors.push(c.r, c.g, c.b);
    }
    for (let i = 2; i < points.length; i++) indices.push(first, first + i - 1, first + i);
  }
  function connect(a, b, tone) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      face(typeof tone === 'function' ? tone(i) : tone, [a[i], a[j], b[j], b[i]]);
    }
  }
  function oval(z, rx, ry, y = 0, n = 20) {
    return Array.from({ length: n }, (_, i) => [
      rx * Math.cos((tau * i) / n),
      y + ry * Math.sin((tau * i) / n),
      z,
    ]);
  }
  function barrel(sections) {
    let last;
    for (const [z, rx, ry, y, tone] of sections) {
      const ring = oval(z, rx, ry, y);
      if (last) connect(last, ring, tone);
      else face(tone, ring);
      last = ring;
    }
    face(sections[sections.length - 1][4], last);
  }
  function strut(a, b, r, tone) {
    const axis = new T.Vector3().fromArray(a).sub(new T.Vector3().fromArray(b)).normalize();
    const right = new T.Vector3(0, 0, 1).cross(axis).normalize();
    const up = new T.Vector3().crossVectors(axis, right);
    const offsets = Array.from({ length: 8 }, (_, i) =>
      right
        .clone()
        .multiplyScalar(r * Math.cos((tau * i) / 8))
        .addScaledVector(up, r * Math.sin((tau * i) / 8)),
    );
    const end = (p) => offsets.map((v) => [p[0] + v.x, p[1] + v.y, p[2] + v.z]);
    connect(end(a), end(b), tone);
    face(tone, end(b));
  }
  function finish() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mat = new T.MeshPhongMaterial({
      vertexColors: true,
      flatShading: true,
      side: T.DoubleSide,
      specular: 0x33353a,
      shininess: 26,
      emissive: 0x120b07,
    });
    const mesh = new T.Mesh(geometry, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { face, connect, barrel, strut, finish };
}

export function monoplane(T, side) {
  const [red, cherry, cream, yellow] =
    side === 'player'
      ? [0x18bdc8, 0x077697, 0xfff8e4, 0x2e5770]
      : side === 'rival'
        ? [0xf44022, 0x9e1411, 0xffecd7, 0x7c3b46]
        : [0xde3326, 0xac271e, 0xfff4cf, 0xffbc29];
  const { face, connect, barrel, strut, finish } = paintShop(T);
  const livery = (i) => (i === 0 || i === 9 ? red : i >= 10 ? cream : yellow);
  barrel([
    [-3.45, 0.055, 0.085, 0.21, red],
    [-3.16, 0.17, 0.18, 0.18, red],
    [-2.68, 0.22, 0.24, 0.16, red],
    [-2.56, 0.23, 0.25, 0.15, cream],
    [-2.39, 0.25, 0.27, 0.14, red],
    [-2.25, 0.27, 0.28, 0.13, cream],
    [-1.16, 0.39, 0.39, 0.07, livery],
    [0.35, 0.54, 0.53, 0, livery],
    [1.42, 0.58, 0.55, 0, livery],
    [1.59, 0.58, 0.55, 0, cream],
    [1.71, 0.59, 0.56, 0, red],
    [1.84, 0.59, 0.56, 0, cream],
    [1.93, 0.6, 0.57, 0, navy],
    [2.54, 0.61, 0.59, 0, red],
    [2.69, 0.6, 0.58, 0, cream],
    [2.86, 0.49, 0.48, 0, red],
    [2.92, 0.42, 0.41, 0, cherry],
    [2.94, 0.38, 0.37, 0, navy],
  ]);
  const skyGlass = (i) => (i === 3 || i === 6 ? 0x6cafc8 : i < 2 || i >= 8 ? navy : glass);
  barrel([
    [-1.14, 0.18, 0.16, 0.29, cream],
    [-0.78, 0.37, 0.36, 0.38, skyGlass],
    [-0.7, 0.38, 0.36, 0.39, cream],
    [-0.18, 0.43, 0.42, 0.42, skyGlass],
    [-0.11, 0.43, 0.42, 0.42, cream],
    [0.53, 0.44, 0.43, 0.43, skyGlass],
    [0.6, 0.44, 0.43, 0.43, cream],
    [1.01, 0.39, 0.33, 0.41, skyGlass],
    [1.18, 0.33, 0.21, 0.4, cream],
  ]);

  // Span sections include the cambered leading edge and thin trailing edge.
  for (const s of sides) {
    const wing = (x, y, z, chord, thick) => [
      [s * x, y, z + chord * 0.5],
      [s * x, y + 0.73 * thick, z + chord * 0.42],
      [s * x, y + thick, z + chord * 0.27],
      [s * x, y + thick * 0.45, z - chord * 0.3],
      [s * x, y, z - chord * 0.5],
      [s * x, y - thick * 0.32, z - chord * 0.32],
      [s * x, y - thick * 0.49, z + chord * 0.23],
      [s * x, y - thick * 0.34, z + chord * 0.43],
    ];
    let last = wing(0.2, -0.24, 0.46, 2.12, 0.19);
    for (const [x, width, c] of [
      [1, 2.05, yellow],
      [2.37, 1.77, yellow],
      [2.62, 1.72, red],
      [2.87, 1.67, cream],
      [3.05, 1.63, red],
      [3.67, 1.52, yellow],
      [3.81, 1.49, cream],
      [4.19, 1.33, red],
      [4.43, 0.94, red],
      [4.52, 0.4, cherry],
    ]) {
      const next = wing(x, -0.25 + x * 0.068, 0.49 - x * 0.088, width, 0.195 - x * 0.025);
      connect(last, next, (i) => (i === 0 && c === yellow ? 0xf58c1c : c));
      last = next;
    }
    face(red, last);
    strut([s * 4.51, 0.052, 0.15], [s * 4.56, 0.052, 0.15], 0.073, s > 0 ? 0xff382e : 0x34dba8);
    let tail = wing(0.07, 0.17, -2.92, 1.23, 0.095);
    for (const [x, chord, c] of [
      [0.84, 1.01, red],
      [1.02, 0.94, cream],
      [1.43, 0.77, red],
      [1.66, 0.37, red],
    ]) {
      const next = wing(x, 0.17, -2.92 - x * 0.094, chord, 0.087 - x * 0.022);
      connect(tail, next, c);
      tail = next;
    }
    face(cherry, tail);
    // Fairings, wheel hubs and braced landing gear.
    const foot = [s * 0.82, -1.01, 1.04];
    strut([s * 0.43, -0.29, 1.23], foot, 0.081, red);
    strut([s * 0.62, -0.19, 0.11], foot, 0.051, metal);
    strut([s * 0.71, -1.01, 1.04], [s * 0.94, -1.01, 1.04], 0.24, navy);
    strut([s * 0.93, -1.01, 1.04], [s * 0.96, -1.01, 1.04], 0.134, cream);
    strut([s * 0.95, -1.01, 1.04], [s * 0.98, -1.01, 1.04], 0.064, red);
    for (let j = 0; j < 4; j++) {
      const z = 2.05 + j * 0.11;
      face(navy, [
        [s * 0.602, 0.1, z],
        [s * 0.604, 0.1, z + 0.047],
        [s * 0.607, -0.069, z + 0.079],
        [s * 0.607, -0.069, z + 0.035],
      ]);
    }
  }
  // Swept rudder with two narrow racing stripes.
  const chord = (y, z0, z1) => [
    [-0.065, y, z0],
    [0.065, y, z0],
    [0.044, y, z1],
    [-0.044, y, z1],
  ];
  let fin = chord(0.18, -3.4, -2.12);
  for (const [y, z0, z1, c] of [
    [0.66, -3.51, -2.46, red],
    [0.78, -3.51, -2.54, cream],
    [0.89, -3.52, -2.62, yellow],
    [1.01, -3.52, -2.71, cream],
    [1.32, -3.48, -2.95, red],
    [1.44, -3.33, -3.08, red],
  ]) {
    const next = chord(y, z0, z1);
    connect(fin, next, c);
    fin = next;
  }
  face(cream, fin);
  strut([0, -0.06, -2.65], [0, -0.29, -2.94], 0.053, metal);
  strut([-0.057, -0.31, -2.95], [0.057, -0.31, -2.95], 0.127, navy);
  const model = finish();
  const rotor = paintShop(T);
  rotor.barrel([
    [0, 0.22, 0.22, 0, red],
    [0.18, 0.24, 0.24, 0, cream],
    [0.33, 0.16, 0.16, 0, red],
    [0.45, 0.045, 0.045, 0, red],
  ]);
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3;
    const blade = (h, w, x) =>
      [-1, 1].map((s) => [
        (x + s * w) * Math.cos(a) - h * Math.sin(a),
        (x + s * w) * Math.sin(a) + h * Math.cos(a),
        0.064,
      ]);
    let start = blade(0.1, 0.056, 0);
    for (const [h, w, x, c] of [
      [0.67, 0.112, 0.07, navy],
      [0.98, 0.098, 0.084, navy],
      [1.12, 0.086, 0.1, yellow],
      [1.19, 0.032, 0.098, cream],
    ]) {
      const next = blade(h, w, x);
      rotor.face(c, [start[0], start[1], next[1], next[0]]);
      start = next;
    }
  }
  const prop = rotor.finish();
  prop.position.z = 3.01;
  const blur = new T.Mesh(
    new T.RingGeometry(0.18, 1.19, 40),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: T.DoubleSide,
      color: 0xfbf6d9,
    }),
  );
  blur.position.z = 0.06;
  prop.add(blur);
  prop.name = 'propeller';
  model.add(prop);
  return { model, prop, blur };
}

function gateMesh(T) {
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float time;
      void main() {
        float r = length(p);
        float a = atan(p.y,p.x);
        float d = abs(r-30.);
        float rim = 1.-smoothstep(.68,1.18,d);
        float white = 1.-smoothstep(.05,.37,d);
        float accent = smoothstep(.42,.65,cos(12.*a+time*.82))*(1.-smoothstep(.17,.49,abs(r-32.5)));
        float shimmer = .5+.5*cos(4.*a+time*1.82);
        float arrow = step(0.,cos(a*4.)) * (1.-smoothstep(.0,.48,abs(25.+abs(sin(a*4.))*7.-r))) * (1.-smoothstep(27.,28.,r));
        vec3 color = mix(vec3(.04,.98,.85),vec3(.94,1.,.96),white+rim*shimmer*.12);
        color = mix(color,vec3(1.,.83,.33),arrow);
        float glow = (.64+shimmer*.21)*exp(-d*d*.11);
        gl_FragColor = vec4(color,min(1.,rim+glow+accent*.85+arrow));
      }`,
  });
  material.forceSinglePass = true;
  return new T.Mesh(new T.RingGeometry(22, 36, 128), material);
}

function wingTrail(T, group, side) {
  const count = 48;
  const geo = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage);
  const color = new T.BufferAttribute(new Float32Array(count * 8), 4).setUsage(T.DynamicDrawUsage);
  const index = [];
  for (let i = 0; i < count - 1; i++) {
    const j = i * 2;
    index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
  }
  geo.setIndex(index);
  geo.setAttribute('position', points);
  geo.setAttribute('color', color);
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  group.add(mesh);
  const history = Array.from({ length: count }, () => ({
    point: new T.Vector3(),
    up: new T.Vector3(),
    time: -Infinity,
  }));
  let head = 0;
  function record(model, speed, time) {
    head = (head + 1) % count;
    const row = history[head];
    row.point
      .set(side * 4.44, 0.05, -0.08)
      .applyQuaternion(model.quaternion)
      .add(model.position);
    row.up.set(0, 1, 0).applyQuaternion(model.quaternion);
    row.time = time;
    let used = 0;
    for (let i = 0; i < count; i++) {
      const p = history[(head + count - i) % count];
      const age = (time - p.time) / 0.56;
      if (age >= 1) break;
      const a = 0.51 * (1 - age) * Math.min(1, Math.max(0, (speed - 14) / 19));
      for (const s of sides) {
        const j = i * 2 + (s + 1) / 2;
        const width = s * (0.033 + 0.17 * age);
        points.setXYZ(j, p.point.x + width * p.up.x, p.point.y + width * p.up.y, p.point.z + width * p.up.z);
        color.setXYZW(j, 0.79, 0.95, 1, a);
      }
      used++;
    }
    geo.setDrawRange(0, Math.max(0, (used - 1) * 6));
    mesh.visible = speed > 14 && used > 1;
    points.needsUpdate = color.needsUpdate = true;
  }
  return record;
}

export function createFlyer(THREE, scene) {
  const group = new THREE.Group();
  const { model, prop, blur } = monoplane(THREE);
  const ring = gateMesh(THREE);
  const trails = sides.map((side) => wingTrail(THREE, group, side));
  group.add(model, ring);
  group.visible = false;
  scene.add(group);
  let time = 0;
  function update(plane, goal, dt) {
    group.visible = true;
    time += dt;
    model.position.set(plane.x, plane.y, plane.z);
    model.rotation.set(-plane.pitch, plane.yaw, plane.roll, 'YXZ');
    prop.rotation.z -= dt * (7 + plane.speed * 1.25);
    blur.material.opacity = Math.min(0.135, plane.speed * 0.004);
    for (const record of trails) record(model, plane.speed, time);
    ring.visible = !!goal;
    if (goal) {
      ring.position.set(goal.x, goal.y, goal.z);
      ring.lookAt(model.position);
      ring.material.uniforms.time.value = time;
    }
  }
  function clear() {
    scene.remove(group);
    group.traverse((node) => {
      node.geometry?.dispose();
      node.material?.dispose();
    });
  }
  return { update, clear };
}
