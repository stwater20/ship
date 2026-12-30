import { aircraftPose, strikeFlash } from './carrier-flight.js';
import { monoplane } from './plane-model.js';
import { batteryLayout } from './fleet-models.js';

// Every streak, splash and aircraft samples the duel's clock. Only duel.js
// resolves a hit, even when several turrets bear on the same target.
const player = [1, 0.63, 0.09];
const rival = [1, 0.21, 0.16];
const white = [1, 0.98, 0.83];
const mist = [0.92, 0.98, 1];
const foam = [0.48, 0.82, 0.93];
const orange = [1, 0.32, 0.035];
const smoke = [0.21, 0.22, 0.26];
const gray = [0.67, 0.69, 0.71];
const soot = [0.105, 0.12, 0.15];
const copper = [1, 0.42, 0.085];
const colorFor = (side) => (side === 'player' ? player : rival);
const clip = (n) => Math.max(0, Math.min(n, 1));
const mix = (a, b, t) => a + (b - a) * t;

// One small, periodic noise tile. Cloud edges, breaking water and fire
// share it, without a particle texture download or per-frame noise passes.
function turbulence(T) {
  const n = 128;
  let seed = 17;
  const texels = new Uint8Array(n * n);
  for (let cells = 4; cells <= 64; cells *= 2) {
    const noise = Float32Array.from({ length: cells * cells }, () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    });
    const at = (x, y) => noise[(y % cells) * cells + (x % cells)];
    const smooth = (t) => t * t * (3 - 2 * t);
    for (let i = 0; i < texels.length; i++) {
      const x = ((i % n) * cells) / n,
        y = (Math.floor(i / n) * cells) / n;
      const u = Math.floor(x),
        v = Math.floor(y),
        f = smooth(x - u);
      const a = mix(at(u, v), at(u + 1, v), f);
      const b = mix(at(u, v + 1), at(u + 1, v + 1), f);
      texels[i] += (mix(a, b, smooth(y - v)) * 512) / cells;
    }
  }
  const map = new T.DataTexture(texels, n, n, T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// One dynamic draw for billboards, tapered segments and surface rings.
// Emissive cores use premultiplied colour with reduced occlusion, so light
// adds across the darker smoke while retaining its colour in daylight.
export function createDuelLayer(T, scene, capacity = 2304) {
  const stride = 14;
  const data = new T.InstancedInterleavedBuffer(new Float32Array(capacity * stride), stride).setUsage(
    T.DynamicDrawUsage,
  );
  const geo = new T.InstancedBufferGeometry();
  const tile = new T.PlaneGeometry(2, 2);
  geo.setAttribute('position', tile.attributes.position);
  geo.setIndex(tile.index);
  for (const [key, size, offset] of [
    ['center', 3, 0],
    ['tint', 4, 3],
    ['shape', 4, 7],
    ['tip', 3, 11],
  ]) {
    geo.setAttribute(key, new T.InterleavedBufferAttribute(data, size, offset));
  }
  const material = new T.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { noiseMap: { value: turbulence(T) } },
    vertexShader: `
      attribute vec3 center;
      attribute vec3 tip;
      attribute vec4 tint;
      attribute vec4 shape;
      varying vec2 p;
      varying vec4 color;
      varying float kind;
      varying vec2 uvNoise;
      void main(){
        p = position.xy;
        color = tint;
        kind = shape.w;
        uvNoise = p*.46 + vec2(shape.z*.19,shape.z*.36);
        vec4 view = modelViewMatrix * vec4(center,1.);
        if(kind == 2. || kind == 5.){
          // Extrude perpendicular to the projected segment, keeping width
          // in world units even when the camera swings behind a tracer.
          vec4 endView = modelViewMatrix * vec4(tip,1.);
          vec2 d = endView.xy * (-view.z) + view.xy * endView.z;
          vec2 normal2D = vec2(-d.y,d.x)*inversesqrt(max(.00001,dot(d,d)));
          float t = p.x*.5+.5;
          view = mix(view,endView,t);
          view.xy += normal2D*(p.y*mix(shape.x,shape.y,t));
        } else {
          float s = sin(shape.z), c = cos(shape.z);
          if (kind == 7.) {
            // A broken path of reflected fire extends towards the observer.
            vec2 ray = cameraPosition.xz - center.xz;
            ray *= inversesqrt(max(.0001,dot(ray,ray)));
            c = ray.y;
            s = ray.x;
            uvNoise = p*vec2(.28,2.15)+vec2(shape.z*.09,shape.z*.42);
          }
          vec2 offset = mat2(c,s,-s,c) * (p * shape.xy);
          if (kind == 3. || kind >= 6.) view += modelViewMatrix * vec4(offset.x,0.,-offset.y,0.);
          else {
            color.a *= smoothstep(0.,max(.5,shape.x*1.4),-view.z);
            view.xy += offset;
          }
        }
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform sampler2D noiseMap;
      varying vec2 p;
      varying vec4 color;
      varying float kind;
      varying vec2 uvNoise;
      void main() {
        vec3 rgb = color.rgb;
        float a = color.a, cover = 1.;
        if(kind > 1.5 && kind < 2.5){
          a *= (1.-smoothstep(.09,1.,abs(p.y))) * (.76+.24*p.x);
          cover = .8;
        } else if(kind > 4.5 && kind < 5.5) {
          float f = texture2D(noiseMap,uvNoise).r;
          a *= (1.-smoothstep(.06,.95,abs(p.y)+.28-f*.58)) * (1.-smoothstep(.59,1.,p.x));
          rgb *= .77+.42*f+.06*p.x;
        } else {
          float r = length(p);
          if(r > 1.) discard;
          if(kind < .5){
            float core = exp(-r*r*24.);
            rgb = mix(rgb,vec3(1.,1.,.91),core*.91);
            a *= min(1.,exp(-r*r*5.)+core*.54)*(1.-smoothstep(.74,1.,r));
            cover = .55+.35*core;
          } else {
            float f = texture2D(noiseMap,uvNoise).r;
            float edge = r+(.5-f)*.52;
            if(kind < 1.5) {
              rgb *= .78+.17*p.y+.41*f;
              a *= 1.-smoothstep(.21,.95,edge);
            } else if(kind < 3.5) {
              float fleck = texture2D(noiseMap,uvNoise*3.5).r;
              float crest = abs(r-.84+(.5-f)*.28+(.5-fleck)*.072);
              a *= (1.-smoothstep(.01,.127,crest))*smoothstep(.28,.66,.7*f+.3*fleck);
            } else if(kind > 6.5) {
              // Keep the sea visible between short, warm wave glints.
              float glint = smoothstep(.36,.69,f);
              rgb = mix(rgb,vec3(1.,.89,.43),glint*.65);
              a *= (.17+.83*glint)*(1.-smoothstep(.07,.97,edge));
              cover = .38;
            } else if(kind > 5.5) {
              // Flecks in an expanding patch of propeller wash.
              a *= (1.-smoothstep(.18,.98,edge))*smoothstep(.29,.64,f);
            } else {
              float tongue = texture2D(noiseMap,uvNoise*vec2(3.8,2.1)).r;
              edge += (.5-tongue)*.38;
              rgb = mix(vec3(.88,.105,.012),rgb,smoothstep(.24,.69,f));
              rgb = mix(rgb,vec3(1.,.93,.61),1.-smoothstep(.05,.60,edge));
              a *= 1.-smoothstep(.36,.88,edge);
              cover = .85;
            }
          }
        }
        gl_FragColor = vec4(rgb*a,a*cover);
      }`,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  let count = 0;
  function put(x, y, z, rgb, alpha, width, height = width, angle = 0, type = 0, tx = 0, ty = 0, tz = 0) {
    if (alpha < 0.004 || count >= data.count) return;
    const a = data.array;
    let i = count++ * stride;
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
    a[i++] = type;
    a[i++] = tx;
    a[i++] = ty;
    a[i] = tz;
  }
  function streak(x, y, z, tx, ty, tz, rgb, alpha, width, endWidth = width) {
    put(x, y, z, rgb, alpha, width, endWidth, 0, 2, tx, ty, tz);
  }
  function flush() {
    mesh.visible = count > 0;
    geo.instanceCount = count;
    if (count) {
      data.clearUpdateRanges();
      data.addUpdateRange(0, count * stride);
      data.needsUpdate = true;
    }
    count = 0;
  }
  function dispose() {
    mesh.removeFromParent();
    geo.dispose();
    material.uniforms.noiseMap.value.dispose();
    material.dispose();
  }
  return { put, streak, flush, dispose };
}

// Resolve bearing separately at each mounting. The aft pair trains about the
// stern, so crossing the ±π seam never makes it turn through the bridge.
function train(model, boat, target, dt, time) {
  if (!model || !boat || !target) return;
  const dx = target.x - boat.x,
    dz = target.z - boat.z;
  const right = dx * Math.cos(boat.yaw) - dz * Math.sin(boat.yaw);
  const forward = dx * Math.sin(boat.yaw) + dz * Math.cos(boat.yaw);
  for (const mount of model.children) {
    if (mount.name !== 'main-gun') continue;
    const state = mount.userData;
    const sign = Math.sign(state.station);
    const bearing = Math.atan2(right * sign, (forward - state.station) * sign);
    // Keep idle guns clear of the superstructure. Slew through the centre
    // of the allowed sector if the target changes sides.
    const limit = 2.27;
    const aim = Math.max(-limit, Math.min(limit, bearing));
    const previous = state.angle ?? aim;
    state.angle = previous + Math.max(-dt * 3, Math.min(dt * 3, aim - previous));
    mount.rotation.y = (sign < 0 ? Math.PI : 0) + state.angle;
    const t = time - state.fired;
    const kick = t > 0 && t < 0.32 ? 0.56 * clip(t / 0.044) * (1 - t / 0.32) ** 2 : 0;
    mount.position.x = -Math.sin(mount.rotation.y) * kick;
    mount.position.z = state.station - Math.cos(mount.rotation.y) * kick;
  }
}

// Sample the actual muzzle transforms once. A hard turn cannot drag rounds
// in flight or the lingering powder smoke back onto the deck.
function battery(shot, spec, boat, level, model, time) {
  const { from, to } = shot;
  const kind = shot.kind ?? spec?.type ?? 'CL',
    id = spec?.id;
  const heading = Math.atan2(to.x - from.x, to.z - from.z);
  const bow = shot.yaw ?? boat?.yaw ?? heading;
  const dx = Math.sin(heading),
    dz = Math.cos(heading);
  const { scale, barrels, stations } = batteryLayout(id, kind);
  const size = scale * (shot.special === 'heavy' ? 1.35 : shot.special === 'rapid' ? 0.87 : 1);
  const alignment = Math.cos(heading - bow);
  const guns = [];
  for (const [station, lift] of stations) {
    if (!shot.broadside && id !== 'tone' && Math.sign(station) * alignment < -0.56) continue;
    const delay = guns.length * 0.043;
    const mount = model?.children.find((m) => m.name === 'main-gun' && m.userData.station === station);
    if (mount) {
      const tip = mount.position.clone().set(0, 0.18 + scale * 1.62, 7.4 * scale);
      const { x, y, z } = mount.localToWorld(tip);
      const yaw = bow + mount.rotation.y;
      guns.push({ x, y, z, delay, dx: Math.sin(yaw), dz: Math.cos(yaw) });
      mount.userData.fired = time + delay;
    } else {
      // Also support previews that supply a shot without a rendered ship.
      const x = from.x + Math.sin(bow) * station + dx * 7.4 * scale;
      const y = level + 3.5 + (1.62 + lift) * scale;
      const z = from.z + Math.cos(bow) * station + dz * 7.4 * scale;
      guns.push({ x, y, z, delay, dx, dz });
    }
  }
  return { dx, dz, guns, barrels, size, kind, scale };
}

export function createDuelFX(THREE, scene, sea = () => 0) {
  const layer = createDuelLayer(THREE, scene);
  const { put, streak, flush } = layer;
  const light = new THREE.PointLight(0xffaa34, 0, 54, 1.4);
  light.visible = false;
  scene.add(light);
  const pulses = [];
  let launches = new WeakMap();
  let airBursts = new WeakMap();
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  let disposed = false;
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

  // Cosmetic return fire. Store both ends when the tracer leaves the deck.
  // A changing target or moving plane must not drag a burst across the sky.
  function flak(s, deck, target, hp, deckHeight) {
    const pass = s.age - s.duration;
    if (!target || !s.to || pass < -1.48 || pass >= 0.97 || reduced) return;
    let volley = airBursts.get(s);
    if (!volley) airBursts.set(s, (volley = []));
    for (let i = 0; i < 5; i++) {
      const t = pass + 1.18 - i * 0.31;
      if (t < -0.3 || t >= 0.9) continue;
      const sign = i % 2 ? 1 : -1;
      if (!volley[i]) {
        if (!hp) continue;
        const p = aircraftPose(s, (i + 1) % 3, deck, s.age - t);
        const dx = Math.sin(target.yaw),
          dz = Math.cos(target.yaw);
        const station = i % 3 === 1 ? -12 : 11;
        volley[i] = {
          sx: target.x + station * dx + sign * dz * 3.6,
          sy: (target.y || 0) + deckHeight,
          sz: target.z + station * dz - sign * dx * 3.6,
          x: p.x + sign * 10 * Math.cos(p.yaw),
          y: p.y + 4 - (i % 3) * 6,
          z: p.z - sign * 10 * Math.sin(p.yaw),
        };
      }
      const { sx, sy, sz, x, y, z } = volley[i];
      if (t < 0) {
        const u = 1 + t / 0.3;
        const v = Math.max(0, u - 0.22);
        streak(
          mix(sx, x, v),
          mix(sy, y, v),
          mix(sz, z, v),
          mix(sx, x, u),
          mix(sy, y, u),
          mix(sz, z, u),
          player,
          0.95,
          0.13,
          0.48,
        );
        put(sx, sy, sz, copper, clip(1 - u * 3.2), 3.6);
        continue;
      }
      const fade = 1 - t / 0.9;
      const hot = clip(1 - t * 5);
      for (let k = 0; k < 6; k++) {
        const a = k * 2.4 + i * 0.65;
        const cos = Math.cos(a),
          sin = Math.sin(a);
        const r = (2 + k * 0.55) * Math.sqrt(t);
        const size = 2.45 + 3 * t;
        put(
          x + r * cos + t * 3,
          y + r * sin + t * 3,
          z + r * sin * cos,
          k % 3 ? soot : smoke,
          fade * 0.84,
          size,
          size,
          a + t,
          1,
        );
        if (hot) {
          const distance = 3 + t * 32;
          streak(
            x + r * cos,
            y + r * sin,
            z,
            x + cos * distance,
            y + sin * distance,
            z + sin * cos * distance,
            white,
            hot,
            0.55,
            0.09,
          );
        }
      }
      put(x, y, z, copper, hot, 8);
    }
  }

  function airWing(sorties, playerDeck, rivalDeck, match, boat, fleet) {
    for (const pool of Object.values(hangar)) for (const model of pool) model.visible = false;
    const next = { player: 0, rival: 0 };
    for (const s of sorties) {
      const mine = s.side === 'player';
      const deck = mine ? playerDeck : rivalDeck;
      const tint = mine ? foam : rival;
      const receiver = fleet?.[s.targetId];
      const target = receiver?.boat ?? (mine ? match?.rival : boat);
      const hp = receiver?.hp ?? (mine ? match?.rivalHP : match?.playerHP);
      const type = receiver?.spec.type ?? (mine ? match?.opponentSpec : match?.playerSpec)?.type;
      const deckHeight = type === 'CV' ? 8.8 : 4.5;
      flak(s, deck, target, hp, deckHeight);
      for (let i = 0; i < 3; i++) {
        const model = planeFor(s.side, next[s.side]++);
        const p = aircraftPose(s, i, deck);
        model.visible = true;
        model.position.set(p.x, p.y, p.z);
        model.rotation.set(-p.pitch, p.yaw, p.roll, 'YXZ');
        model.scale.setScalar(p.scale);
        model.getObjectByName('propeller').rotation.z = -time * 67;
        // Contrails peel away from both wingtips as the aircraft bank.
        const boosted = s.special === 'wing';
        if (p.scale > 1.2) {
          const steps = boosted ? 9 : 5;
          let prev = p;
          for (let k = 1; k <= steps; k++) {
            const q = aircraftPose(s, i, deck, s.age - 0.032 * k);
            for (const sign of [-1, 1]) {
              const a = sign * 4.35 * prev.scale,
                b = sign * 4.35 * q.scale;
              streak(
                q.x + b * Math.cos(q.yaw) * Math.cos(q.roll),
                q.y + b * Math.sin(q.roll),
                q.z - b * Math.sin(q.yaw) * Math.cos(q.roll),
                prev.x + a * Math.cos(prev.yaw) * Math.cos(prev.roll),
                prev.y + a * Math.sin(prev.roll),
                prev.z - a * Math.sin(prev.yaw) * Math.cos(prev.roll),
                boosted ? white : tint,
                (q.scale - 1) * (1 - k / (steps + 1)) * 0.72,
                0.3 + 0.09 * k,
                0.29 + 0.09 * k,
              );
            }
            prev = q;
          }
        }
        const flash = strikeFlash(s, i);
        if (flash > 0 && flash < 1) {
          const dx = Math.sin(p.yaw),
            dz = Math.cos(p.yaw);
          const heading = target?.yaw ?? p.yaw;
          const count = boosted ? 4 : 2;
          for (let j = 0; j < count; j++) {
            const f = flash * (1 + j * 0.22) - j * 0.22;
            if (f <= 0) continue;
            const side = j % 2 ? 1 : -1;
            const x = p.x + 3 * dx + side * 3.8 * dz,
              y = p.y + 3 * Math.sin(p.pitch) + side * 3.8 * Math.sin(p.roll),
              z = p.z + 3 * dz - side * 3.8 * dx;
            const across = side * 1.7,
              along = (i - 1) * 9 + (j - (count - 1) / 2) * 3;
            const tx = s.to.x + along * Math.sin(heading) + across * Math.cos(heading),
              ty = (target?.y || 0) + deckHeight,
              tz = s.to.z + along * Math.cos(heading) - across * Math.sin(heading);
            const tail = Math.max(0, f - 0.32);
            const u = mix(x, tx, f),
              v = mix(y, ty, f),
              w = mix(z, tz, f);
            streak(
              mix(x, tx, tail),
              mix(y, ty, tail),
              mix(z, tz, tail),
              u,
              v,
              w,
              colorFor(s.side),
              1,
              0.12,
              0.54,
            );
            put(u, v, w, white, 0.96, 2.25);
            put(x, y, z, orange, 0.86 * (1 - f), 3.9, 2.6);
          }
        }
      }
    }
  }

  // Prioritize the strongest local flash. A single point light also catches
  // the turrets, bridge and rolling hull without changing scene exposure.
  function illuminate(x, y, z, side, intensity) {
    if (intensity <= light.intensity) return;
    light.position.set(x, y + 3, z);
    light.color.setHex(side === 'player' ? 0xffb454 : 0xff6642);
    light.intensity = intensity;
  }

  function reflection(x, level, z, t, alpha, size) {
    if (alpha <= 0 || reduced) return;
    put(x, level + 0.54, z, orange, alpha, size * 0.75, size * 1.8, t, 7);
  }

  function powder({ guns, barrels, size, scale, kind }, side, age) {
    for (const g of guns) {
      const t = age - g.delay;
      if (t < 0 || t > 2.2) continue;
      const f = clip(1 - t / (kind === 'BB' ? 0.32 : 0.26));
      const { x, y, z, dx, dz } = g;
      illuminate(x, y, z, side, 520 * f * f * size);
      for (let i = 0; i < 10; i++) {
        const a = i * 2.4;
        const life = t / (1.78 + 0.38 * Math.cos(a));
        if (life >= 1) continue;
        const u = Math.sqrt(life);
        const push = (4 + 8 * u + Math.cos(a) * 5 * u) * size;
        const lateral = (2 + 12 * u) * Math.sin(a) * size;
        const r = size * (3 + 7 * u);
        put(
          x + dx * push + dz * lateral + 8 * life,
          y + u * (2 + (i % 5) * 1.2),
          z + dz * push - dx * lateral,
          i % 3 ? gray : smoke,
          0.45 * (1 - life) * clip(12 * t),
          r,
          r * 0.84,
          a + life,
          1,
        );
      }
      // A battleship's blast pushes a low fan of white water out from
      // beneath the muzzles. It stays in place after the hull steams on.
      if (kind === 'BB' && t < 0.83 && !reduced) {
        const u = t / 0.83;
        const push = (5 + 15 * Math.sqrt(u)) * size;
        const px = x + dx * push,
          pz = z + dz * push;
        const r = (4 + 11 * Math.sqrt(u)) * size;
        const level = sea(px, pz);
        put(px, level + 0.45, pz, mist, 0.8 * (1 - u), r, 0.36 * r, Math.atan2(dx, dz), 6);
        put(px, level + 0.8, pz, foam, 0.46 * (1 - u), r, 1.25 * size, 0, 1);
      }
      if (f > 0) {
        const length = (9 + 11 * (1 - f)) * size;
        const tx = x + dx * length,
          tz = z + dz * length;
        if (!reduced) reflection(tx, sea(tx, tz), tz, t, 0.87 * f, 15 * size);
        streak(x, y, z, tx, y + length * 0.23, tz, orange, f, 4.9 * size, 0.2);
        // Individual white-hot bore jets inside the wider orange flash.
        for (const offset of barrels) {
          const sx = x + dz * offset * scale,
            sz = z - dx * offset * scale;
          streak(
            sx,
            y,
            sz,
            tx + dz * offset * size * 1.9,
            y + length * 0.17,
            tz - dx * offset * size * 1.9,
            white,
            f,
            size * 0.96,
            0.08,
          );
        }
        put(x, y, z, orange, f, 19 * size);
        put(x + dx * 3, y + 1, z + dz * 3, orange, f, 8 * size, 6 * size, 5 * t, 4);
        if (!reduced) {
          // The gas jet billows sideways after the shells leave the barrels.
          for (const sign of [-1, 1]) {
            const spread = sign * (2.1 + 4.6 * (1 - f)) * size;
            const reach = length * 0.55;
            put(x + dx * reach + dz * spread, y + 1, z + dz * reach - dx * spread,
              copper, f * 0.93, 5.6 * size, 4.1 * size, sign * t * 4, 4);
          }
          put(x, y, z, white, f * f, 14 * size, 1.15 * size);
        }
      }
    }
  }

  function salvo(shot, launch, camera) {
    const { to, from, age, duration } = shot;
    const { dx, dz, barrels, guns, size, kind } = launch;
    const tint = shot.counter || shot.sourceId === 'ally' ? foam : colorFor(shot.side);
    const distance = Math.hypot(to.x - from.x, to.z - from.z);
    const count = guns.length * barrels.length;
    const arc = Math.min(0.21 * distance, kind === 'DD' ? 17 : kind === 'BB' ? 29 : 22);
    // Stagger each turret but synchronize contacts with the single shot.
    for (let j = 0; j < count; j++) {
      const g = guns[Math.floor(j / barrels.length)];
      const delay = g.delay + (j % barrels.length) * 0.011;
      if (age < delay) continue;
      const t = clip((age - delay) / (duration - delay));
      const lateral = barrels[j % barrels.length] * launch.scale;
      const sx = g.x + g.dz * lateral,
        sz = g.z - g.dx * lateral;
      const spread = count > 1 ? (j / (count - 1) - 0.5) * 2 : 0;
      const height = arc * (1 + 0.12 * spread + 0.035 * Math.cos(j * 2.4));
      const tx = to.x + dz * spread * 3.5,
        tz = to.z - dx * spread * 3.5;
      const bow = spread * Math.min(5.8, distance * 0.035);
      const curve = 4 * t * (1 - t);
      let x = mix(sx, tx, t) + dz * bow * curve,
        y = mix(g.y, 3, t) + height * curve,
        z = mix(sz, tz, t) - dx * bow * curve;
      const c = camera.position;
      const width = size * Math.min(1.64, 1 + Math.hypot(c.x - x, c.y - y, c.z - z) * 0.0016);
      // The hot streak burns out first. Heavy shells leave a longer, curved
      // vapour trace, sampled directly from the arc instead of frame history.
      if (shot.special === 'heavy' && !reduced && j % barrels.length === 0) {
        for (let k = 0; k < 9; k++) {
          const u = t - 0.09 - 0.044 * k;
          if (u < 0) break;
          const bend = 4 * u * (1 - u);
          const r = size * (0.82 + 0.31 * k);
          put(
            mix(sx, tx, u) + dz * bow * bend + k * 0.27,
            mix(g.y, 3, u) + height * bend,
            mix(sz, tz, u) - dx * bow * bend,
            mist,
            0.55 * (1 - k / 9),
            r,
            r,
            2.4 * k + t,
            1,
          );
        }
      }
      put(x, y, z, tint, 0.86, 3.85 * width);
      put(x, y, z, white, 0.97, 1.4 * width);
      for (let k = 1; k <= 6; k++) {
        const u = Math.max(0, t - 0.032 * k);
        const bend = 4 * u * (1 - u);
        const px = mix(sx, tx, u) + dz * bow * bend,
          py = mix(g.y, 3, u) + height * bend,
          pz = mix(sz, tz, u) - dx * bow * bend;
        const f = 1 - (k - 1) / 6;
        streak(px, py, pz, x, y, z, tint, 0.92 * f, width * (f - 0.14), width * f);
        if (k <= 3) streak(px, py, pz, x, y, z, white, f, 0.24 * width * f, 0.32 * width * f);
        x = px;
        y = py;
        z = pz;
        if (!u) break;
      }
    }
  }

  // Five independent patches of bow foam with V-shaped, wave-following
  // wakes. The centre track shares the duel's actual point of contact.
  function torpedoes({ from, to, age, duration, side }) {
    const heading = Math.atan2(to.x - from.x, to.z - from.z);
    const dx = Math.sin(heading),
      dz = Math.cos(heading);
    const range = Math.hypot(to.x - from.x, to.z - from.z);
    const t = clip(age / duration);
    for (let i = -2; i <= 2; i++) {
      const spread = i * Math.min(8, 0.05 * range);
      const sx = from.x + dx * Math.min(21, 0.19 * range) + dz * i * 2;
      const sz = from.z + dz * Math.min(21, 0.19 * range) - dx * i * 2;
      const ex = to.x + dz * spread,
        ez = to.z - dx * spread;
      let x = mix(sx, ex, t),
        z = mix(sz, ez, t),
        y = sea(x, z) + 0.66;
      // Long, narrow bubble wash identifies a surface run at low angles.
      if (!reduced) {
        const yaw = Math.atan2(ex - sx, ez - sz);
        const run = Math.min(8, range * t * 0.5);
        put(x - dx * run, y - 0.1, z - dz * run, mist, 0.8, 1.34, run, yaw, 6);
        put(x + 1.2 * dx, y, z + 1.2 * dz, mist, 0.9, 1.35, 2.2, yaw, 3);
      }
      put(x, y, z, mist, 0.95, 2.2, 2.7, i + time, 1);
      put(x, y + 0.42, z, side === 'player' ? foam : rival, 0.96, 3.8);
      for (let k = 1; k <= 9; k++) {
        const u = Math.max(0, t - 0.027 * k);
        const px = mix(sx, ex, u),
          pz = mix(sz, ez, u),
          py = sea(px, pz) + 0.52;
        const fade = 1 - k / 10;
        for (const s of [-1, 1]) {
          const l = s * k * 0.34;
          streak(
            px + dz * l,
            py,
            pz - dx * l,
            x + dz * (l - s * 0.34),
            y,
            z - dx * (l - s * 0.34),
            mist,
            0.95 * fade,
            0.8,
          );
        }
        put(px, py, pz, foam, 0.83 * fade, 1.32 + k * 0.23, 0.9, k * 1.8 + time, 1);
        x = px;
        y = py;
        z = pz;
        if (!u) break;
      }
    }
  }

  function ripples(x, z, t, scale) {
    if (t > 2.2) return;
    const level = sea(x, z) + 0.71;
    const froth = t / 2.2;
    const radius = scale * (4 + 21 * Math.sqrt(froth));
    put(x, level - 0.22, z, mist, 0.9 * (1 - froth), radius, radius * 0.9, t * 0.52, 6);
    for (let i = 0; i < 3; i++) {
      const u = (t - i * 0.17) / 1.84;
      if (u < 0 || u >= 1) continue;
      const r = (3 + 35 * Math.sqrt(u)) * scale;
      put(x, level, z, i ? foam : mist, 0.9 * (1 - u), r, r, u * 0.26 + i, 3);
    }
  }

  function plume(x, z, t, scale) {
    if (t < 0 || t >= 1.75) return;
    const y = sea(x, z);
    const f = t / 1.75;
    const rise = (1 - Math.exp(-10 * t)) * (1 - f * f);
    // A dense centre column and oblique outriders break into drifting spray.
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const height = scale * rise * (i ? 15 + 11 * Math.cos(a) : 35);
      const spread = i ? (4 + 9 * f) * rise * scale : 0;
      const u = x + Math.cos(a) * spread + f * 4,
        v = z + Math.sin(a) * spread;
      const r = (i ? 2.2 : 4.3) * scale;
      put(
        x,
        y - 0.4,
        z,
        i % 2 ? mist : foam,
        0.92 * (1 - f * f),
        r,
        r * (0.55 + f),
        a + t * 0.58,
        5,
        u,
        y + height,
        v,
      );
      put(u, y + height * 0.86, v, mist, 0.75 * (1 - f), r * (1 + f), r * 1.27, a + t, 1);
    }
    // Falling spray rejoins the surface in a thin widening skirt.
    if (!reduced && f > 0.26) {
      const u = (f - 0.26) / 0.74;
      const r = (5 + 19 * Math.sqrt(u)) * scale;
      put(x + f * 3, y + 0.62, z, mist, 0.73 * (1 - u), r, r, 0.1 * t, 3);
      put(x + f * 3, y + 0.48, z, mist, 0.8 * (1 - u), r * 0.92, r * 0.78, 0.2 * t, 6);
    }
    const droplets = reduced ? 8 : scale < 0.7 ? 18 : 36;
    for (let i = 0; i < droplets; i++) {
      const a = i * 2.4;
      const u = t / (0.66 + (i % 7) * 0.15);
      if (u >= 1) continue;
      const r = scale * (3 + (8 + (i % 5) * 3) * u);
      const h = y + scale * (9 + (i % 5) * 6.6) * 4 * u * (1 - u);
      const px = x + r * Math.cos(a),
        pz = z + r * Math.sin(a);
      streak(
        px - 0.42 * Math.cos(a),
        h + (u - 0.5) * 4,
        pz - 0.42 * Math.sin(a),
        px,
        h,
        pz,
        mist,
        1 - u * u,
        0.13 * scale,
        0.49 * scale,
      );
    }
    put(x, y + 2, z, mist, 0.64 * (1 - f), scale * (9 + 10 * f), scale * (3 + 4 * f), 0, 1);
  }

  function explosion(x, y, z, t, size, side) {
    if (t < 0 || t > 2.8) return;
    const flash = clip(1 - t / 0.47);
    illuminate(x, y, z, side, 720 * flash * size);
    if (!reduced && t < 1.05) reflection(x, sea(x, z), z, t, clip(1 - t / 1.05), 23 * size);
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4,
        u = t / (2.2 + 0.5 * Math.cos(a));
      if (u >= 1) continue;
      const r = (2 + 10 * Math.sqrt(u)) * size;
      const h = size * (3 + (9 + (i % 6) * 4) * u);
      const width = (4.4 + 7.2 * Math.sqrt(u)) * size;
      put(
        x + r * Math.cos(a) + 9 * u,
        y + h,
        z + r * Math.sin(a),
        i % 4 ? (i % 2 ? smoke : soot) : gray,
        clip(6 * u) * (1 - u) * 0.79,
        width,
        width * 0.96,
        a + u,
        1,
      );
    }
    if (t > 1.4) return;
    const burn = clip(1 - t / 0.92);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        f = Math.sqrt(1 - burn);
      const r = size * (2 + 8 * f) * Math.cos(a * 0.45);
      const width = size * (3.1 + 4.1 * burn);
      put(
        x + Math.cos(a) * r,
        y + f * size * (5 + (i % 5) * 3.1),
        z + Math.sin(a) * r,
        i % 2 ? orange : player,
        burn,
        width,
        width * 1.3,
        a + t * 1.4,
        4,
      );
    }
    const fragments = reduced ? 8 : size < 0.8 ? 16 : 32;
    for (let i = 0; i < fragments; i++) {
      const a = i * 2.4,
        f = t / (0.62 + (i % 6) * 0.15);
      if (f >= 1) continue;
      const speed = size * (10 + (i % 7) * 3.6);
      const dx = Math.cos(a) * speed,
        dz = Math.sin(a) * speed;
      const lift = size * (16 + (i % 5) * 11);
      const h = (u) => y + u * (lift - u * 39 * size);
      const tail = Math.max(0, f - 0.096 * (1 - f));
      const px = x + dx * f,
        pz = z + dz * f;
      streak(x + dx * tail, h(tail), z + dz * tail, px, h(f), pz, orange, 1 - f, 0.16, 0.44 * size);
      put(px, h(f), pz, i % 4 ? player : white, 1 - f * f, size * (1.9 - f));
    }
    // Lift heat through the darker column after the first white flash.
    if (!reduced && t > 0.12) {
      const glow = clip((1.32 - t) * 0.91);
      put(x + 3 * t, y + 7 * size + t * 5, z, copper, glow * 0.73, 17 * size, 21 * size);
    }
    put(x, y + 3, z, orange, flash, 32 * size);
    if (!reduced) put(x, y + 3, z, white, flash * flash, 22 * size, 1.6 * size);
  }

  function impact(e) {
    const { age: t, x, z, heading, size } = e;
    const fx = Math.sin(heading),
      fz = Math.cos(heading);
    ripples(x, z, t, size);
    if (e.type === 'miss') {
      plume(x, z, t, e.cover ? 0.75 : size);
      if (e.cover) return;
      for (const s of [-1, 1]) plume(x + fz * s * 12, z - fx * s * 12, t - 0.21 - 0.08 * s, size * 0.66);
      return;
    }
    const level = sea(x, z);
    const torpedo = e.special === 'torpedo';
    const y = level + (torpedo ? 2 : e.carrier ? 8.8 : 5);
    if (e.air && !e.fatal) {
      // The three attack lines rake the deck from stern to bow. The
      // water beyond the rails catches the overshoot, never extra hits.
      const boosted = e.special === 'wing';
      for (let i = -1; i <= 1; i++) {
        const age = t - (i + 1) * 0.105;
        const u = x + fx * i * 11,
          v = z + fz * i * 11;
        explosion(u, y, v, age, size * (i === 0 ? 0.81 : 0.56), e.side);
        if (i && !reduced) plume(u + fz * i * 13, v - fx * i * 13, age - 0.03, boosted ? 0.73 : 0.43);
      }
      return;
    }
    for (const s of [-1, 1]) {
      plume(x + fz * s * 8, z - fx * s * 8, t - 0.12, torpedo ? 0.91 : 0.56);
      if (e.special === 'heavy' || torpedo || e.fatal) {
        explosion(x + fx * s * 14, y, z + fz * s * 14, t - 0.28 - s * 0.12, size * 0.68, e.side);
      }
    }
    explosion(x, y, z, t, size, e.side);
    if (e.fatal && !reduced && t > 0.62) {
      // The delayed secondary failure kicks a final pulse of foam out
      // along the waterline while the hull begins to roll.
      const age = t - 0.62;
      const r = Math.sqrt(age);
      put(x, level + 0.64, z, mist, 0.98 * clip(1 - age / 2.4), 8 + 26 * r, 27 + 24 * r, heading, 3);
      put(x, level + 0.41, z, foam, 0.9 * clip(1 - age / 2), 10 + 14 * r, 26 + 20 * r, heading, 6);
      for (const sign of [-1, 1]) plume(x + sign * fz * 7, z - sign * fx * 7, age, 0.82);
    }
  }

  function damage(boat, hp, carrier, hull) {
    if (!boat || !(hp < 60) || hull?.visible === false) return;
    const severity = clip(1 - hp / 60);
    const x = boat.x - 10 * Math.sin(boat.yaw),
      y = (hp === 0 && hull ? hull.position.y : sea(boat.x, boat.z)) + (carrier ? 7.8 : 4.7),
      z = boat.z - 10 * Math.cos(boat.yaw);
    for (let i = 0; i < 16; i++) {
      const u = (time * 0.51 + i / 16) % 1;
      const r = (2 + 7 * u) * (0.62 + severity * 0.48);
      put(
        x + u * (10 - (boat.vx || 0) * 1.6) + Math.sin(i * 2.4),
        y + u * 23,
        z - u * (boat.vz || 0) * 1.6,
        smoke,
        0.72 * severity * (1 - u),
        r,
        r,
        2.4 * i + u,
        1,
      );
    }
    if (hp < 33)
      for (let i = 0; i < 6; i++) {
        const u = (time * 1.45 + i / 6) % 1;
        put(
          x + Math.cos(i * 2.4) * 1.9,
          y + u * 6,
          z + Math.sin(i * 2.4) * 2.5,
          orange,
          (1 - u) * 0.89,
          2.2,
          4.8,
          -u,
          4,
        );
      }
  }

  function update(
    dt,
    camera,
    shots = [],
    events = [],
    sorties = [],
    playerDeck,
    rivalDeck,
    match,
    boat,
    model,
    rivalModel,
    escorts,
  ) {
    if (disposed) return;
    time += dt;
    light.visible = true;
    light.intensity = 0;
    // The selected opponent is a camera/helm choice. Each gun mount,
    // launch and impact still belongs to its own persistent hull.
    const fleet = match?.escort
      ? { ally: match.ally, enemy0: match.enemies[0], enemy1: match.enemies[1] }
      : null;
    damage(boat, match?.playerHP, match?.playerSpec?.type === 'CV', model?.parent);
    if (fleet) {
      // Rapid salvos already ordered stay on their original target through
      // the entire burst, even if the captain changes focus between shots.
      const aim = (id, fallback) => {
        const burst = shots.find((s) => s.sourceId === id && s.special === 'rapid' && s.age < 0.37);
        const target = burst?.targetId ?? fallback;
        return target === 'player' ? boat : fleet[target]?.boat;
      };
      train(model, boat, aim('player', 'enemy' + match.targetIndex), dt, time);
      for (const id in fleet) {
        const actor = fleet[id],
          hull = escorts?.[id];
        const target = aim(id, actor.targetId) ?? (id === 'ally' ? match.rival : boat);
        if (actor.hp > 0) train(hull, actor.boat, target, dt, time);
        damage(actor.boat, (100 * actor.hp) / actor.maxHP, false, hull);
      }
    } else {
      train(model, boat, match?.rival, dt, time);
      train(rivalModel, match?.rival, boat, dt, time);
      damage(match?.rival, match?.rivalHP, match?.opponentSpec?.type === 'CV', rivalModel);
    }
    const add = (e) => {
      if (pulses.length >= 16) pulses.shift();
      pulses.push(e);
    };
    for (const shot of shots) {
      if (shot.air || shot.special === 'torpedo' || launches.has(shot)) continue;
      const actor = fleet?.[shot.sourceId];
      const mine = shot.side === 'player';
      const spec = actor?.spec ?? (mine ? match?.playerSpec : match?.opponentSpec);
      const hull = actor?.boat ?? (mine ? boat : match?.rival);
      const source = actor ? escorts?.[shot.sourceId] : mine ? model : rivalModel;
      const launch = battery(shot, spec, hull, sea(shot.from.x, shot.from.z), source, time);
      launches.set(shot, launch);
      add({ type: 'fire', side: shot.side, age: shot.age, launch });
    }
    for (const e of events) {
      if (e.type !== 'hit' && e.type !== 'miss') continue;
      const mine = e.side === 'player';
      const actor = fleet?.[e.targetId];
      const target = actor?.boat ?? (mine ? match?.rival : boat);
      const heading = target?.yaw ?? 0;
      const hp = actor?.hp ?? (mine ? match?.rivalHP : match?.playerHP);
      const fatal = e.type === 'hit' && (e.sunk ?? hp === 0);
      const size = fatal ? 1.5 : e.special === 'rapid' ? 0.72 : e.special ? 1.17 : 0.93;
      let { x, z } = e;
      // A stationary ship can still dodge. Send the water column clear of
      // its hull even when the stored contact point is directly amidships.
      if (e.type === 'miss' && !e.cover && !e.lost && target) {
        const dx = Math.cos(heading),
          dz = -Math.sin(heading);
        const gap = (x - target.x) * dx + (z - target.z) * dz;
        if (Math.abs(gap) < 9) {
          const shift = (gap < 0 ? -21 : 21) - gap;
          x += dx * shift;
          z += dz * shift;
        }
      }
      const carrier = (actor?.spec ?? (mine ? match?.opponentSpec : match?.playerSpec))?.type === 'CV';
      add({ ...e, x, z, age: 0, heading, size, fatal, carrier });
    }
    for (let i = 0; i < pulses.length; ) {
      const e = pulses[i];
      if (e.age >= (e.type === 'fire' ? 2.4 : 3.2)) {
        pulses.splice(i, 1);
        continue;
      }
      if (e.type === 'fire') powder(e.launch, e.side, e.age);
      else impact(e);
      e.age += dt;
      i++;
    }
    for (const shot of shots) {
      if (shot.air) continue;
      if (shot.special === 'torpedo') torpedoes(shot);
      else salvo(shot, launches.get(shot), camera);
    }
    airWing(sorties, playerDeck, rivalDeck, match, boat, fleet);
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
    launches = new WeakMap();
    airBursts = new WeakMap();
    time = pulses.length = light.intensity = 0;
    light.visible = false;
    flush();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    clear();
    layer.dispose();
    light.removeFromParent();
    light.dispose();
  }
  return { update, clear, dispose, light };
}
