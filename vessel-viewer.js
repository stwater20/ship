import * as THREE from 'three';
import { buildVessel } from './fleet-models.js';

// The survey rings and contact shadow share one transparent floor texture.
function chartFloor(renderer) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1536;
  const g = sheet.getContext('2d');
  g.translate(768,768);
  g.scale(20,20);
  for (const r of [10,20,30,32,32.55]) {
    g.beginPath();
    g.arc(0,0,r,0,Math.PI*2);
    g.lineWidth = .065;
    g.strokeStyle = r === 32 ? '#c2e4f386' : '#92c9ef47';
    g.stroke();
  }
  for (let i = 0; i < 180; i++) {
    g.fillStyle = i % 15 ? '#8ecbf49a' : '#efcd89';
    g.fillRect(-.048,32,.096,i % 15 === 0 ? 1.5 : i % 5 === 0 ? 1 : .47);
    g.rotate(Math.PI/90);
  }
  g.fillStyle = '#b7dff55c';
  g.fillRect(-32,-.034,64,.068);
  g.fillRect(-.034,-32,.068,64);
  g.scale(1,3.6);
  const shadow = g.createRadialGradient(0,0,0,0,0,9.6);
  shadow.addColorStop(0,'#030815f0');
  shadow.addColorStop(.59,'#02091ac4');
  shadow.addColorStop(1,'#01081b00');
  g.fillStyle = shadow;
  g.fillRect(-10,-10,20,20);

  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(),8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(76.8,76.8),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -2.84;
  return floor;
}

const clamp = THREE.MathUtils.clamp;
export function openViewer(container, ship, livery) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({alpha:true,antialias:true});
  } catch {
    const note = document.createElement('p');
    note.textContent = '無法啟動 3D 模型。請在支援 WebGL 的瀏覽器開啟硬體加速後重試。';
    note.setAttribute('role','status');
    container.append(note);
    return () => note.remove();
  }

  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', (ship.name || ship.id) + ' 3D 模型。拖曳或按方向鍵旋轉，捲動、雙指或按加減鍵縮放，雙擊或按 0 復位。');
  const line = '#92c9ef0c 1px, transparent 1px';
  Object.assign(canvas.style,{
    display:'block',width:'100%',height:'100%',touchAction:'none',cursor:'grab',
    background:'linear-gradient(' + line + ') center/28px 28px,linear-gradient(90deg,' + line +
      ') center/28px 28px,radial-gradient(ellipse at 47% 44%,#20425c,#0b2035 70%,#071627)',
  });
  container.append(canvas);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-32,32,16,-16,.1,240);
  const vessel = buildVessel(ship.id,ship.type,ship.index,false,livery);
  const floor = chartFloor(renderer);
  scene.add(vessel,floor,new THREE.HemisphereLight(0xe8f1ff,0x8e98b0,1.79));
  const sun = new THREE.DirectionalLight(0xffedd1,2.57);
  sun.position.set(32,50,24);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera,{left:-34,right:34,top:34,bottom:-34,near:1,far:120});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1536,1536);
  // The small two-sided details have both windings. Bias in light-space
  // depth only, so the reverse faces don't cast stripes on the decks.
  sun.shadow.bias = -.00082;
  const fill = new THREE.DirectionalLight(0xaad6ff,1.75);
  fill.position.set(-32,16,-14);
  scene.add(sun,fill);

  let azimuth, elevation, zoom, aspect = 1, frame;
  function home() {
    azimuth = 1.09;
    elevation = ship.type === 'CV' ? .43 : .31;
    zoom = 1;
    schedule();
  }

  // Project the silhouette to keep the whole ship in view while rotating,
  // even on narrow screens. The player's zoom is applied after this fit.
  const point = new THREE.Vector3();
  function draw() {
    frame = 0;
    const r = 108*Math.cos(elevation);
    camera.position.set(r*Math.sin(azimuth),108*Math.sin(elevation),r*Math.cos(azimuth));
    camera.lookAt(0,0,0);
    camera.updateMatrixWorld();
    const position = vessel.children[0].geometry.attributes.position;
    let bottom = Infinity, top = -Infinity;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position,i).applyMatrix4(camera.matrixWorldInverse);
      top = Math.max(top,point.y);
      bottom = Math.min(bottom,point.y);
    }
    const center = (bottom+top)*.5;
    const height = Math.max(64/aspect,(top-bottom)*1.25,23);
    camera.left = -height*aspect*.5;
    camera.right = -camera.left;
    camera.top = center+height*.5;
    camera.bottom = center-height*.5;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    floor.material.opacity = clamp(elevation*7,0,1);
    renderer.render(scene,camera);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const {clientWidth:w,clientHeight:h} = container;
    if (!w || !h) return;
    aspect = w/h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));
    renderer.setSize(w,h,false);
    schedule();
  }
  home();
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(container);

  const pointers = new Map();
  const events = new AbortController();
  function listen(type,handler) {
    canvas.addEventListener(type,handler,{signal:events.signal,passive:false});
  }
  function change(dx,dy,scale) {
    azimuth -= dx;
    elevation = clamp(elevation+dy,-1.5,1.5);
    zoom = clamp(zoom*scale,.65,3.6);
    schedule();
  }
  function span() {
    const [a,b] = pointers.values();
    return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
  }
  listen('pointerdown',e => {
    if (e.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
    pointers.set(e.pointerId,e);
  });
  listen('pointermove',e => {
    const prior = pointers.get(e.pointerId);
    if (!prior) return;
    const distance = pointers.size === 2 ? span() : 0;
    pointers.set(e.pointerId,e);
    if (distance) change(0,0,span()/distance);
    else change((e.clientX-prior.clientX)*.009,(e.clientY-prior.clientY)*.008,1);
  });
  listen('lostpointercapture',e => {
    pointers.delete(e.pointerId);
    if (!pointers.size) canvas.style.cursor = 'grab';
  });
  listen('wheel',e => {
    e.preventDefault();
    change(0,0,Math.exp(-e.deltaY*(e.deltaMode ? .042 : .0015)));
  });
  listen('dblclick',home);
  listen('keydown',e => {
    const keys = {
      ArrowLeft:[-.15,0,1], ArrowRight:[.15,0,1], ArrowUp:[0,.13,1], ArrowDown:[0,-.13,1],
      '+':[0,0,1.12], '=':[0,0,1.12], '-':[0,0,1/1.12],
    };
    if (e.key === '0' || e.key === 'Home') home();
    else if (Object.hasOwn(keys,e.key)) change(...keys[e.key]);
    else return;
    e.stopPropagation();
    e.preventDefault();
  });
  // Keep the existing disposer API for small embeds. The full viewer also
  // exposes the same camera controls to touch and keyboard users.
  function dispose() {
    observer.disconnect();
    events.abort();
    cancelAnimationFrame(frame);
    scene.traverse(node => {
      if (!node.isMesh) return;
      node.geometry.dispose();
      node.material.map?.dispose();
      node.material.dispose();
    });
    sun.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  dispose.view = (angle) => {
    if (angle === 'in' || angle === 'out') return change(0,0,angle === 'in' ? 1.2 : 1/1.2);
    home();
    if (angle === 'deck') { azimuth = Math.PI/2; elevation = Math.PI/2-.001; }
    if (angle === 'side') { azimuth = Math.PI/2; elevation = .045; }
    if (angle === 'bow') { azimuth = 0; elevation = .14; zoom = Math.min(1.7,1/aspect+.7); }
  };
  return dispose;
}
