// Offline asset task. Use a local Playwright + Chromium installation, or
// point PLAYWRIGHT_MODULE at playwright/index.mjs and use MODEL_BROWSER=chrome.
// Run node scripts/render-models.mjs [ship IDs] after changing fleet-models.js.
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { ROSTER } from '../fleet.js';

const root = new URL('../', import.meta.url);
const output = new URL('art/models/', root);
const ships = process.argv.length > 2 ? process.argv.slice(2) : ROSTER.map((s) => s.id);
for (const id of ships) {
  if (!ROSTER.some((s) => s.id === id)) throw Error('Unknown ship ID ' + id);
}

// Bundle only the model generator and its local Three.js dependency. No
// server, remote sources, or game save are involved in a production render.
const code = await build({
  stdin: {
    contents:
      "export * as THREE from './vendor/three.module.js'; export {buildVessel} from './fleet-models.js';",
    resolveDir: fileURLToPath(root),
  },
  platform: 'browser',
  format: 'iife',
  globalName: 'studio',
  bundle: true,
  write: false,
});

function setup() {
  const { THREE, buildVessel } = window.studio;
  const width = 780,
    height = 260,
    ss = 3;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  const renderer = new THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(ss * width, ss * height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffe2b6, 3.45);
  sun.position.set(-9, 45, 32);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 20, far: 108 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(3072, 3072);
  sun.shadow.bias = -0.00062;
  const rim = new THREE.DirectionalLight(0xb6e9ff, 1.75);
  rim.position.set(-50, 10, -22);
  const fill = new THREE.HemisphereLight(0xe1efff, 0x94a2ac, 0.94);
  const bounce = new THREE.DirectionalLight(0xc6dfff, 1.88);
  bounce.position.set(48, 4, -15);
  scene.add(sun, fill, rim, bounce);
  const camera = new THREE.OrthographicCamera(-32, 32, 16, -16, 60, 150);
  // Soft contact occlusion between the deck, boats, guns and rigging.
  // Recover local view-space normals from the orthographic depth buffer.
  const image = new THREE.WebGLRenderTarget(ss * width, ss * height, {
    type: THREE.HalfFloatType,
    samples: 4,
    depthTexture: new THREE.DepthTexture(ss * width, ss * height),
  });
  const pass = new THREE.Scene();
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: {
        source: { value: image.texture },
        depths: { value: image.depthTexture },
        extent: { value: new THREE.Vector3() },
      },
      vertexShader: `
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
      uniform sampler2D source,depths;
      uniform vec3 extent;
      varying vec2 st;
      void main(){
        vec4 paint=texture2D(source,st);
        vec3 here=vec3(st,texture2D(depths,st).x)*extent;
        vec3 normal=normalize(cross(dFdx(here),dFdy(here)));
        if(paint.a==0.)discard;
        vec2 spin=vec2(1.,0.);
        float ao=0.;
        for(int i=0;i<26;i++){
          spin=mat2(-.737369,.67549,-.67549,-.737369)*spin;
          vec2 delta=spin*(.045+float(i)*.034);
          vec2 at=st+delta/extent.xy;
          vec3 d=vec3(delta,texture2D(depths,at).x*extent.z-here.z);
          float len=length(d);
          ao+=max(0.,dot(normal,d/len)-.03)*(1.-smoothstep(.38,2.,len));
        }
        gl_FragColor=vec4(paint.rgb/paint.a*clamp(1.-ao*.12,.31,1.),paint.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb*=paint.a;
      }`,
    }),
  );
  quad.frustumCulled = false;
  pass.add(quad);
  const point = new THREE.Vector3();

  // Elevate the orthographic view to show the full deck. Fit projected
  // vertices, excluding empty space above the bow and stern.
  function frame(mesh, type) {
    const elevation = type === 'BB' ? 0.53 : 0.435;
    const azimuth = type === 'BB' ? 1.345 : type === 'DD' ? 1.205 : type === 'CV' ? 1.295 : 1.263;
    camera.position
      .set(
        Math.sin(azimuth) * Math.cos(elevation),
        Math.sin(elevation),
        Math.cos(azimuth) * Math.cos(elevation),
      )
      .multiplyScalar(105);
    camera.lookAt(0, 0, 0);
    if (type === 'BB') camera.rotateZ(0.014);
    camera.updateMatrixWorld();
    const bounds = new THREE.Box3();
    const vertices = mesh.geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++)
      bounds.expandByPoint(point.fromBufferAttribute(vertices, i).applyMatrix4(camera.matrixWorldInverse));
    const size = bounds.getSize(new THREE.Vector3());
    const mid = bounds.getCenter(new THREE.Vector3());
    const span = Math.max(size.y / 0.91, size.x / ((width / height) * 0.958));
    const w = (span * width) / height;
    camera.left = mid.x - w * 0.5;
    camera.right = mid.x + w * 0.5;
    camera.top = mid.y + span * 0.49;
    camera.bottom = mid.y - span * 0.51;
    camera.updateProjectionMatrix();
    quad.material.uniforms.extent.value.set(w, span, camera.near - camera.far);
  }

  // Project the footprint just below the keel for a soft contact shadow.
  function footprint(beam) {
    ctx.save();
    for (const [length, spread, blur, alpha] of [
      [23.5, 0.87, 3.3, 0.32],
      [22, 0.74, 1.6, 0.47],
    ]) {
      ctx.filter = 'blur(' + blur + 'px)';
      ctx.fillStyle = 'rgba(14,33,48,' + alpha + ')';
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const angle = (2 * Math.PI * i) / 64;
        point.set(Math.sin(angle) * beam * spread, -2.61, Math.cos(angle) * length).project(camera);
        ctx.lineTo(((1 + point.x) * width) / 2, ((1 - point.y) * height) / 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  window.renderShip = ({ id, type, index }) => {
    const vessel = buildVessel(id, type, index);
    const mesh = vessel.children[0];
    scene.add(vessel);
    frame(mesh, type);
    renderer.setRenderTarget(image);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(pass, camera);
    ctx.clearRect(0, 0, width, height);
    footprint(vessel.userData.halfBeam);
    ctx.drawImage(renderer.domElement, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    let minX = width,
      maxX = 0,
      minY = height,
      maxY = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const alpha = pixels[(y * width + x) * 4 + 3];
        if ((!x || !y || x === width - 1 || y === height - 1) && alpha > 3)
          throw Error('Clipped shadow on ' + id + ' (' + alpha + ')');
        if (alpha < 96) continue;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    if (minX < 2 || minY < 2 || maxX >= width - 2 || maxY >= height - 2 || maxX - minX < 0.75 * width)
      throw Error('Invalid framing for ' + id);
    const url = canvas.toDataURL('image/webp', 0.93);
    if (!url.startsWith('data:image/webp;')) throw Error('WebP encoding unavailable');
    scene.remove(vessel);
    mesh.material.dispose();
    mesh.geometry.dispose();
    return { data: url.split(',')[1], frame: [minX, minY, maxX, maxY] };
  };
}

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  headless: true,
  channel: process.env.MODEL_BROWSER,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  await mkdir(output, { recursive: true });
  const page = await browser.newPage();
  await page.addScriptTag({ content: code.outputFiles[0].text });
  await page.evaluate(setup);
  for (const id of ships) {
    const { data, frame } = await page.evaluate(
      (s) => window.renderShip(s),
      ROSTER.find((s) => s.id === id),
    );
    const bytes = Buffer.from(data, 'base64');
    await writeFile(new URL(id + '.webp', output), bytes);
    console.log(id, frame.join(','), bytes.length);
  }
} finally {
  await browser.close();
}
