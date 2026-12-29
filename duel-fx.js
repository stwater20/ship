import { aircraftPose, strikeFlash } from './carrier-flight.js';
import { monoplane } from './plane-model.js';

// Purely visual arcade effects. The game supplies all positions and outcomes.
const player = [1, 0.66, 0.06];
const rival = [1, 0.19, 0.31];
const white = [1, 0.97, 0.81];
const mist = [0.86, 0.97, 1];
const foam = [0.48, 0.85, 1];
const orange = [1, 0.32, 0.035];
const smoke = [0.26, 0.27, 0.32];
const gray = [0.68, 0.7, 0.73];
const colorFor = (side) => (side === 'player' ? player : rival);
const clip = (n) => Math.max(0, Math.min(n, 1));

// One instanced layer for glows, clouds, marbles and horizontal ripples.
// Camera-facing quads avoid platform-dependent point-size limits.
function layer(T, scene) {
  const data = new T.InstancedInterleavedBuffer(new Float32Array(2304 * 11), 11).setUsage(T.DynamicDrawUsage);
  const geo = new T.InstancedBufferGeometry();
  const tile = new T.PlaneGeometry(2, 2);
  geo.setAttribute('position', tile.attributes.position);
  geo.setIndex(tile.index);
  for (const [key, size, offset] of [
    ['center', 3, 0],
    ['tint', 4, 3],
    ['shape', 4, 7],
  ]) {
    geo.setAttribute(key, new T.InterleavedBufferAttribute(data, size, offset));
  }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec3 center;
      attribute vec4 tint;
      attribute vec4 shape;
      varying vec2 p;
      varying vec4 color;
      varying float kind;
      void main(){
        p = position.xy;
        color = tint;
        kind = shape.w;
        vec2 size = p * shape.xy;
        float s = sin(shape.z), c = cos(shape.z);
        vec2 offset = mat2(c,s,-s,c) * size;
        vec4 view = modelViewMatrix * vec4(center,1.);
        if (kind == 3.) view += modelViewMatrix * vec4(offset.x,0.,-offset.y,0.);
        else view.xy += offset;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec4 color;
      varying float kind;
      void main() {
        float q = dot(p,p);
        if(q > 1.) discard;
        float r = sqrt(q);
        vec3 rgb = color.rgb;
        float a = color.a;
        if(kind < .5) {
          float core = exp(-q*21.);
          rgb = mix(rgb,vec3(1.,1.,.92),core*.91);
          a *= min(1.,exp(-q*5.)+core*.54)*(1.-smoothstep(.74,1.,r));
        } else if(kind < 1.5) {
          float billow = sin(13.*p.x+sin(p.y*9.))*sin(12.*p.y-sin(p.x*13.));
          float fog = 1.-smoothstep(.29,.95,r+billow*.084);
          rgb *= .93 + p.y*.16 + billow*.058;
          a *= fog;
        } else if(kind < 2.5) {
          float rim = smoothstep(.68,.89,r);
          rgb = mix(rgb,vec3(1.,.95,.76),.78*pow(1.-r,2.));
          rgb = mix(rgb,vec3(.22,.075,.07),rim*.87);
          vec2 glint = p-vec2(-.29,.32);
          rgb = mix(rgb,vec3(1.),exp(-dot(glint,glint)*32.));
          a *= 1.-smoothstep(.92,1.,r);
        } else if(kind < 3.5) {
          float ripple = abs(r-.86+.013*sin(p.x*37.+p.y*21.));
          a *= (1.-smoothstep(.02,.12,ripple))*(.74+.24*sin(p.x*9.+p.y*12.));
        } else {
          float star = .44+.33*pow(abs(cos(atan(p.y,p.x)*5.)),7.);
          a *= 1.-smoothstep(.1,star,r);
          rgb = mix(rgb,vec3(1.,1.,.84),1.-smoothstep(.07,.28,r));
        }
        gl_FragColor = vec4(rgb,a);
      }`,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  let count = 0;
  function put(x, y, z, rgb, alpha, width, height = width, angle = 0, type = 0) {
    if (alpha < 0.004 || count >= data.count) return;
    const a = data.array;
    let i = count++ * 11;
    a[i++] = x;
    a[i++] = y;
    a[i++] = z;
    a[i++] = rgb[0];
    a[i++] = rgb[1];
    a[i++] = rgb[2];
    a[i++] = alpha;
    a[i++] = width;
    a[i++] = height;
    a[i++] = angle;
    a[i] = type;
  }
  function flush() {
    mesh.visible = count > 0;
    geo.instanceCount = count;
    if (count) {
      data.clearUpdateRanges();
      data.addUpdateRange(0, count * 11);
      data.needsUpdate = true;
    }
    count = 0;
  }
  return { put, flush };
}

export function createDuelFX(THREE, scene) {
  const { put, flush } = layer(THREE, scene);
  const light = new THREE.PointLight(0xffaa34, 0, 54, 1.4);
  light.visible = false;
  scene.add(light);
  const pulses = [];
  let time = 0;

  // One shared set of meshes per livery. A deck can have a returning flight
  // and a second one taking off, so only the transforms are independent.
  const hangar = { player: [], rival: [] };
  function planeFor(side, slot) {
    const pool = hangar[side];
    if (!pool[slot]) {
      if (!pool.length) {
        const { model, blur } = monoplane(THREE, side);
        blur.material.opacity = 0.135;
        model.name = 'carrier-' + side;
        pool.push(model);
      } else pool.push(pool[0].clone());
      scene.add(pool[slot]);
    }
    return pool[slot];
  }

  function airWing(sorties, playerDeck, rivalDeck) {
    for (const pool of Object.values(hangar)) for (const model of pool) model.visible = false;
    const next = { player: 0, rival: 0 };
    for (const s of sorties) {
      const mine = s.side === 'player';
      const deck = mine ? playerDeck : rivalDeck;
      const tint = mine ? foam : rival;
      for (let i = 0; i < 3; i++) {
        const model = planeFor(s.side, next[s.side]++);
        const p = aircraftPose(s, i, deck);
        model.visible = true;
        model.position.set(p.x, p.y, p.z);
        model.rotation.set(-p.pitch, p.yaw, p.roll, 'YXZ');
        model.scale.setScalar(p.scale);
        model.getObjectByName('propeller').rotation.z = -time * 67;
        // Short paired streams follow the wingtips through the turn.
        if (p.scale > 1.2) {
          for (let k = 0; k < 13; k++) {
            const q = aircraftPose(s, i, deck, s.age - 0.012 * k);
            const alpha = (1 - k / 13) * (q.scale - 1);
            for (const sign of [-1, 1]) {
              const span = sign * 4.35 * q.scale;
              put(
                q.x + span * Math.cos(q.yaw) * Math.cos(q.roll),
                q.y + span * Math.sin(q.roll),
                q.z - span * Math.sin(q.yaw) * Math.cos(q.roll),
                k ? tint : white,
                alpha * (k ? 0.32 : 0.95),
                k ? 3.2 : 2.1,
              );
            }
          }
        }
        const flash = strikeFlash(s, i);
        if (flash > 0 && flash < 1) {
          const x = p.x + 5 * Math.sin(p.yaw),
            z = p.z + 5 * Math.cos(p.yaw);
          for (let j = 0; j < 19; j++) {
            const t = flash - j * 0.021;
            if (t < 0) break;
            put(
              x + (s.to.x - x) * t,
              p.y + (5 - p.y) * t,
              z + (s.to.z - z) * t,
              j < 4 ? white : colorFor(s.side),
              1 - j / 19,
              2.65,
            );
          }
        }
      }
    }
  }

  function marble(shot, camera) {
    const { from, to, age, duration } = shot;
    const tint = colorFor(shot.side);
    const t = clip(age / duration);
    const dx = to.x - from.x,
      dz = to.z - from.z;
    const length = Math.max(1, Math.hypot(dx, dz));
    // A curling ribbon of light around the game's moving token.
    for (let i = 32; i >= 0; i--) {
      const u = t - i * 0.008;
      if (u < 0) continue;
      const arch = Math.sin(u * Math.PI);
      const bend = arch * 7;
      const x = from.x + dx * u - (bend * dz) / length;
      const z = from.z + dz * u + (bend * dx) / length;
      const y = 11 - 6 * u + arch * 27;
      const c = camera.position;
      const size = Math.min(1.8, 1 + Math.hypot(c.x - x, c.y - y, c.z - z) * 0.0014);
      if (i) {
        const fade = 1 - i / 33,
          spin = time * 16 + i * 0.57;
        put(x, y, z, tint, 0.77 * fade, (1.3 + 3 * fade) * size);
        if (i % 2 === 0) {
          const spiral = (1 + i * 0.082) * Math.sin(spin);
          put(
            x + (spiral * dz) / length,
            y + 2 * Math.cos(spin),
            z - (spiral * dx) / length,
            white,
            fade,
            1.08 * size,
          );
        }
      } else {
        put(x, y, z, tint, 0.83, 12 * size);
        put(x, y, z, tint, 1, 2.4 * size, 2.4 * size, 0.28, 2);
        put(x, y, z, white, 0.8, 5.6 * size, 0.53 * size, 0.28);
        put(x, 1.2, z, tint, 0.36, 10, 1.8);
      }
    }
  }

  function splash(x, z, t, scale) {
    for (const delay of [0, 0.21]) {
      const a = t - delay;
      if (a < 0) continue;
      const radius = (4 + 26 * Math.sqrt(a)) * scale;
      put(x, 1.12, z, mist, 0.84 * clip(1 - a / 1.42), radius, radius, a * 0.24, 3);
    }
    for (let i = 0; i < 53; i++) {
      const a = i * 2.39996;
      const f = t / (0.72 + (i % 7) * 0.082);
      if (f >= 1) continue;
      const r = (2 + 19 * f * (1 - (i % 4) * 0.17)) * scale;
      const y = 1 + scale * (8 + (i % 6) * 4.1) * 4 * f * (1 - f);
      const u = x + Math.sin(a) * r,
        v = z + Math.cos(a) * r;
      put(u, y, v, i % 3 ? mist : foam, 0.91 * (1 - f * f), 0.65 * scale, 1.42 * scale, -0.19 * Math.sin(a));
      if (i < 16) {
        put(
          u,
          y * 0.53,
          v,
          i % 2 ? mist : foam,
          0.69 * (1 - f),
          (1.8 + f) * scale,
          3 + y * 0.54,
          -0.2 * Math.sin(a),
          1,
        );
      }
    }
  }

  function pulse(effect) {
    const { age: t, x, z, side, type } = effect;
    const hit = type === 'hit',
      color = colorFor(side);
    if (type === 'miss') return splash(x, z, t, 1);
    if (hit) splash(x, z, t, 0.62);
    const y = hit ? 7 : 11,
      scale = hit ? 1 : 0.63;
    const flash = clip(1 - t / (hit ? 0.46 : 0.27));
    const intensity = 410 * flash * scale;
    if (intensity > light.intensity) {
      light.position.set(x, y + 7, z);
      light.color.setHex(side === 'player' ? 0xffbd48 : 0xff544a);
      light.intensity = intensity;
    }
    // Hollow wisps drift outwards, leaving the ships visible through the middle.
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        f = t / ((1.9 + 0.38 * Math.sin(a)) * scale);
      if (f >= 1) continue;
      const r = (3 + 11 * Math.sqrt(f)) * scale;
      const size = (4 + 7 * f) * scale;
      put(
        x + Math.sin(a) * r + 7 * f,
        y + (5 + (i % 5) * 3) * f,
        z + Math.cos(a) * r,
        hit && i % 3 ? smoke : gray,
        Math.sin(f * Math.PI) * 0.53,
        size,
        size,
        a + f,
        1,
      );
    }
    if (hit && t < 0.8) {
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4,
          f = t / 0.8;
        const r = 2 + f * 7;
        put(
          x + Math.sin(a) * r,
          y + ((i % 5) * 4 + 4) * f,
          z + Math.cos(a) * r,
          i % 2 ? orange : color,
          0.88 * (1 - f * f),
          4.8 - 3 * f,
          10 - 5 * f,
          -0.2 * Math.sin(a),
          0,
        );
      }
    }
    if (t < 1)
      for (let i = 0; i < 42; i++) {
        const a = i * 2.4,
          f = t / ((0.63 + (i % 6) * 0.068) * scale);
        if (f >= 1) continue;
        const r = scale * (2 + (14 + (i % 8) * 2.3) * f);
        const h = scale * (8 + (i % 5) * 8) * f * (1.98 - 1.7 * f);
        put(
          x + Math.sin(a) * r,
          y + h,
          z + Math.cos(a) * r,
          i % 4 ? color : white,
          1 - f * f,
          0.72 * scale,
          (3.7 - f * 2.6) * scale,
          -Math.sin(a) * (1.47 - 0.64 * Math.cos(a)),
        );
      }
    put(x, y, z, color, flash, 32 * scale);
    put(x, y, z, color, flash, 27 * scale, 25 * scale, 0.24 + t, 4);
  }

  function update(dt, camera, shots = [], events = [], sorties = [], playerDeck, rivalDeck) {
    time += dt;
    light.visible = true;
    light.intensity = 0;
    for (const e of events) {
      if (e.air && e.type === 'fire') continue;
      if (e.type !== 'fire' && e.type !== 'hit' && e.type !== 'miss') continue;
      if (pulses.length >= 10) pulses.shift();
      pulses.push({ type: e.type, side: e.side, x: e.x, z: e.z, age: 0 });
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const f = pulses[i];
      f.age += dt;
      if (f.age >= 2.35) pulses.splice(i, 1);
      else pulse(f);
    }
    for (const shot of shots) if (!shot.air) marble(shot, camera);
    airWing(sorties, playerDeck, rivalDeck);
    flush();
  }

  function clear() {
    for (const pool of Object.values(hangar)) {
      pool[0]?.traverse((node) => {
        node.geometry?.dispose();
        node.material?.dispose();
      });
      for (const model of pool) model.removeFromParent();
      pool.length = 0;
    }
    time = pulses.length = light.intensity = 0;
    light.visible = false;
    flush();
  }
  return { update, clear };
}
