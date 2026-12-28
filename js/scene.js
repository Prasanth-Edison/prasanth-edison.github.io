// Opening scene: Prasanth on a metal platform in three poses, with real k-means clustering running around him.
import * as THREE from '../vendor/three.min.js';

const host = document.getElementById('stage');
const hero = document.getElementById('top');
const lab = document.getElementById('lab');
const stepText = document.getElementById('step');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 600;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// size in scene units; pictures are 760 x 1480. Feet: x and width as shares of the picture width, for the shadows
const AH = 2.62, AW = AH * 760 / 1480, DEPTH = 0.354, FLOOR = 0.1;
const POSES = [
  { name: 'open', feet: [[-0.199, 0.236, -0.3], [0.111, 0.121, -0.04]] },
  { name: 'pocket', feet: [[-0.203, 0.224, -0.3], [0.119, 0.117, -0.04]] },
  { name: 'crossed', feet: [[-0.186, 0.124, -0.04], [0.164, 0.212, -0.2]] },
];
const load = (url) => new Promise((ok, no) => new THREE.TextureLoader().load(url, (t) => {
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; ok(t);
}, undefined, no));
const loadPose = async (p) => { [p.skin, p.relief] = await Promise.all([load(`img/me/${p.name}.webp`), load(`img/me/${p.name}-relief.webp`)]); };

let swapped = () => {};
async function sharpen(p, renderer) {
  const file = await fetch(`img/me/${p.name}-4k.webp`); if (!file.ok) return;
  const t = new THREE.Texture(await createImageBitmap(await file.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; renderer.initTexture(t);
  const old = p.skin; p.skin = t; swapped(old, t); old.dispose(); t.image.close?.();
}

try {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  await loadPose(POSES[0]);
  start(renderer);
  (async () => { // the other poses arrive once he is on screen, then the 4K pictures replace all three
    if (!still) for (const p of POSES.slice(1)) await loadPose(p);
    if (!small && renderer.capabilities.maxTextureSize >= 4096) for (const p of still ? POSES.slice(0, 1) : POSES) await sharpen(p, renderer);
  })().catch(() => {});
} catch {
  document.documentElement.classList.add('no3d');
}

function start(renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);

  // ---- him ----
  const u = {
    skinA: { value: POSES[0].skin }, skinB: { value: POSES[0].skin }, reliefA: { value: POSES[0].relief }, reliefB: { value: POSES[0].relief },
    blend: { value: 0 }, depth: { value: DEPTH }, breath: { value: 0 }, yaw: { value: 0 }, light: { value: new THREE.Vector3(0, 0.3, 1) },
  };
  const me = new THREE.Mesh(new THREE.PlaneGeometry(AW, AH, small ? 110 : 170, small ? 214 : 330).translate(0, AH / 2, 0), new THREE.ShaderMaterial({
    uniforms: u, transparent: true,
    vertexShader: `
      uniform sampler2D reliefA, reliefB; uniform float blend, depth, breath; varying vec2 vUv;
      void main() {
        vUv = uv; vec3 p = position;
        p.z = mix(texture2D(reliefA, uv).b, texture2D(reliefB, uv).b, blend) * depth - depth * 0.4;
        float chest = smoothstep(0.5, 0.72, uv.y);
        p.y += chest * breath * 0.004; p.z += chest * (1.0 - smoothstep(0.8, 0.86, uv.y)) * breath * 0.012;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D skinA, skinB, reliefA, reliefB; uniform float blend, yaw; uniform vec3 light; varying vec2 vUv;
      void main() {
        vec4 a = texture2D(skinA, vUv), b = texture2D(skinB, vUv);
        float alpha = mix(a.a, b.a, blend); if (alpha < 0.03) discard;
        vec3 c = mix(a.rgb * a.a, b.rgb * b.a, blend) / alpha;
        vec2 xy = mix(texture2D(reliefA, vUv).rg, texture2D(reliefB, vUv).rg, blend) * 2.0 - 1.0;
        vec3 n = vec3(xy, sqrt(max(0.04, 1.0 - dot(xy, xy)))); n.x += yaw * n.z; n = normalize(n);
        c *= 0.9 + 0.2 * dot(n, normalize(light));
        float edge = pow(1.0 - n.z, 1.6);
        c += vec3(1.0, 0.74, 0.36) * edge * max(0.0, n.x) * 0.34 + vec3(0.36, 0.86, 0.8) * edge * max(0.0, -n.x) * 0.26;
        gl_FragColor = vec4(c, alpha);
      }`,
  }));
  me.renderOrder = 3; scene.add(me);
  swapped = (old, t) => { for (const k of ['skinA', 'skinB']) if (u[k].value === old) u[k].value = t; if (still || paused) drawStill(); };

  // ---- the platform: a real turned-metal disc with a studio reflected in it ----
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return new THREE.CanvasTexture(c); };
  const studio = paint(512, 256, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#8b9698'); sky.addColorStop(0.45, '#39474a'); sky.addColorStop(0.55, '#162224'); sky.addColorStop(1, '#081011'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (const [x, y, rw, rh, c] of [[60, 40, 70, 60, '#ffffff'], [250, 20, 90, 46, '#fff3dc'], [400, 60, 46, 60, '#ffd487']]) { g.filter = 'blur(9px)'; g.fillStyle = c; g.fillRect(x, y, rw, rh); }
  });
  studio.mapping = THREE.EquirectangularReflectionMapping; studio.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(studio).texture; pm.dispose(); studio.dispose();
  const brushed = paint(1024, 1024, (g, w) => {
    g.fillStyle = '#4a5355'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2);
    for (let i = 0; i < 2600; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '20,34,36' : '220,235,235'},${Math.random() * 0.11})`; g.lineWidth = Math.random() * 1.6; const a = Math.random() * 6.3; g.beginPath(); g.arc(0, 0, Math.random() * w * 0.5, a, a + 0.3 + Math.random() * 1.4); g.stroke(); }
    g.fillStyle = 'rgba(240,184,75,.95)'; for (let i = 0; i < 60; i++) { g.save(); g.rotate((i / 60) * Math.PI * 2); g.fillRect(w * 0.418, -1.5, i % 5 ? 9 : 22, i % 5 ? 2 : 4); g.restore(); }
  });
  brushed.colorSpace = THREE.SRGBColorSpace; brushed.anisotropy = 8;
  const plate = new THREE.Group(); plate.position.set(-0.05, FLOOR, 0); scene.add(plate);
  const R = 0.74, metal = { metalness: 0.92, envMap: env, envMapIntensity: 1.15 };
  const rim = new THREE.Mesh(new THREE.LatheGeometry([[0.655, -0.006], [0.665, 0.012], [0.725, 0.012], [R, 0], [R, -0.075], [0.725, -0.09], [0, -0.09]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 128), new THREE.MeshStandardMaterial({ ...metal, color: '#8a9496', roughness: 0.24 }));
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.66, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ ...metal, map: brushed, roughness: 0.42 }));
  top.position.y = -0.004; plate.add(rim, top);
  const soft = (inner) => paint(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 63); r.addColorStop(0, inner); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const flat = (map, w, d, y, order) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })); m.scale.set(w, 1, d); m.position.y = y; m.renderOrder = order; scene.add(m); return m; };
  const dark = soft('rgba(0,0,0,.9)');
  flat(dark, 2.5, 1.9, FLOOR - 0.1, 0).position.x = -0.05;
  flat(soft('rgba(0,0,0,.62)'), 1.05, 0.6, FLOOR + 0.002, 1).position.set(-0.05, FLOOR + 0.002, -0.05);
  const shoes = [flat(dark, 0.4, 0.17, FLOOR + 0.004, 2), flat(dark, 0.4, 0.17, FLOOR + 0.004, 2)];

  let pose = 0, next = -1, nextAt = 6.5, from = 0, spin = 0;
  const footing = (k) => shoes.forEach((m, i) => {
    const a = POSES[pose].feet[i], b = POSES[next < 0 ? pose : next].feet[i], at = (n) => a[n] + (b[n] - a[n]) * k;
    m.position.x = at(0) * AW; m.scale.x = at(1) * AW * 1.25 + 0.06; m.position.z = at(2);
  });
  footing(0);
  function act(t, dt) {
    if (next < 0 && t > nextAt) { const n = (pose + 1) % POSES.length; if (POSES[n].relief) { next = n; from = t; u.skinB.value = POSES[n].skin; u.reliefB.value = POSES[n].relief; } }
    let k = 0;
    if (next >= 0) {
      k = clamp((t - from) / 0.55, 0, 1); k = k * k * (3 - 2 * k); footing(k);
      if (k === 1) { pose = next; next = -1; nextAt = t + 6.5; u.skinA.value = POSES[pose].skin; u.reliefA.value = POSES[pose].relief; k = 0; }
    }
    u.blend.value = k; spin += dt * (0.12 + 1.8 * Math.sin(k * Math.PI)); plate.rotation.y = spin; u.breath.value = Math.sin(t * 1.5);
  }

  // ---- k-means, for real ----
  scene.add(new THREE.HemisphereLight('#eafffa', '#0b4446', 2.4));
  const sun = new THREE.DirectionalLight('#fff0d2', 2.6); sun.position.set(-2, 3, 4); scene.add(sun);
  const K = 4, N = small ? 100 : 150;
  const colors = ['#ffb11f', '#8ff5e3', '#ff6a3d', '#123f6b'].map((c) => new THREE.Color(c));
  const grey = new THREE.Color('#bdeee6');
  const cloud = new THREE.Group(); scene.add(cloud);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.027, 16, 12), new THREE.MeshStandardMaterial({ roughness: 0.5 }), N);
  dots.frustumCulled = false; cloud.add(dots);
  const pts = Array.from({ length: N }, () => ({ p: new THREE.Vector3(0, 1.2, -0.6), to: new THREE.Vector3(), c: grey.clone(), k: -1 }));
  const cents = Array.from({ length: K }, (_, i) => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.3, emissive: colors[i], emissiveIntensity: 0.3 }));
    m.position.set(0, 1.2, -0.6); cloud.add(m); return { m, to: new THREE.Vector3() };
  });
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55 }));
  lines.frustumCulled = false; cloud.add(lines);

  let step = 0, done = false, wait = 0;
  const say = () => { stepText.textContent = done ? `Four groups found in ${step} ${step === 1 ? 'step' : 'steps'}` : step ? `Sorting points into groups, step ${step}` : 'New points, no groups yet'; };
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  function deal() {
    const seeds = [[-0.98, 1.95], [-1.02, 0.95], [0.88, 2.0], [1.08, 1.02]].map(([x, y]) => [x + gauss() * 0.1, y + gauss() * 0.14]);
    pts.forEach((d, i) => {
      const s = seeds[i % K], front = i % 9 === 0;
      let x = clamp(s[0] + gauss() * 0.42, -1.42, 1.5);
      if (front && Math.abs(x) < 0.8) x = Math.sign(s[0]) * (0.8 + Math.random() * 0.3); // never across the face
      d.to.set(x, clamp(s[1] + gauss() * 0.46, 0.3, 2.42), front ? 0.35 + Math.random() * 0.4 : -0.75 + Math.random() * 0.6);
      d.k = -1;
    });
    // start from points that are far apart, so two groups rarely share a centre
    const picks = [pts[Math.floor(Math.random() * N)]], gap = (a, b) => Math.hypot(a.to.x - b.to.x, a.to.y - b.to.y);
    while (picks.length < K) {
      const far = [...pts].sort((a, b) => Math.min(...picks.map((q) => gap(b, q))) - Math.min(...picks.map((q) => gap(a, q))));
      picks.push(far[Math.floor(Math.random() * 6)]);
    }
    cents.forEach((c, i) => c.to.set(picks[i].to.x, picks[i].to.y, -0.4));
    step = 0; done = false; wait = 1.4; say();
  }
  function iterate() {
    let moved = 0;
    for (const d of pts) {
      let best = 0, near = Infinity;
      cents.forEach((c, i) => { const q = (d.to.x - c.to.x) ** 2 + (d.to.y - c.to.y) ** 2; if (q < near) { near = q; best = i; } });
      if (best !== d.k) { d.k = best; moved++; }
    }
    if (!moved) { done = true; wait = 8; say(); return; }
    cents.forEach((c, i) => {
      const mine = pts.filter((d) => d.k === i);
      if (mine.length) c.to.set(mine.reduce((s, d) => s + d.to.x, 0) / mine.length, mine.reduce((s, d) => s + d.to.y, 0) / mine.length, -0.4);
    });
    step++; wait = 1.05; say();
  }
  const M = new THREE.Matrix4(), v = new THREE.Vector3();
  function place(f, t) {
    cents.forEach((c, i) => { c.m.position.lerp(c.to, f); c.m.rotation.y = t * 0.5 + i; });
    const lp = lineGeo.attributes.position.array, lc = lineGeo.attributes.color.array;
    pts.forEach((d, i) => {
      d.p.lerp(d.to, f); d.c.lerp(d.k < 0 ? grey : colors[d.k], f);
      v.copy(d.p); v.y += Math.sin(t * 0.7 + i) * 0.012;
      dots.setMatrixAt(i, M.makeTranslation(v.x, v.y, v.z)); dots.setColorAt(i, d.c);
      const e = d.k < 0 ? v : cents[d.k].m.position;
      lp.set([v.x, v.y, v.z, e.x, e.y, e.z], i * 6); lc.set([d.c.r, d.c.g, d.c.b, d.c.r, d.c.g, d.c.b], i * 6);
    });
    dots.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true;
    lineGeo.attributes.position.needsUpdate = lineGeo.attributes.color.needsUpdate = true;
  }

  // ---- framing and motion ----
  const mouse = { x: 0, y: 0 }, look = { x: 0, y: 0 };
  const name = document.getElementById('name');
  const textEnd = document.querySelector('.hero-text').lastElementChild;
  const stacked = matchMedia('(max-width:1100px) and (max-aspect-ratio:1/1),(max-width:640px)'), root = document.documentElement;
  let paused = false, room = 6.8, base = 0.13, aspect = 1, narrow = false, scroll = 0, touched = -9, clock = 0;
  addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect(), centre = narrow ? 0.5 : 0.72;
    mouse.x = clamp((e.clientX / r.width - centre) * 1.8, -1, 1); mouse.y = clamp((e.clientY / innerHeight - 0.35) * 2, -1, 1); touched = performance.now() / 1000;
  }, { passive: true });

  function aim(p, t = clock) {
    // keep his feet near the bottom edge; choose the distance from the space available
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const view = narrow ? Math.max(room, 2.0 / aspect) : Math.max(AH / (host.clientHeight < 500 ? 0.76 : 0.86), 5.0 / aspect);
    const dist = view / 2 / tan, shift = narrow ? 0 : -view * aspect * 0.215, mid = view / 2 - (narrow ? base : 0.085) * view;
    const swing = look.x * -0.02 + p * 0.1;
    camera.position.set(shift + Math.sin(swing) * dist, mid + 0.42 + look.y * -0.05, Math.cos(swing) * dist * (1 - p * 0.08));
    if (!still && t < 2) camera.position.multiplyScalar(1 + 0.16 * 2 ** (-6 * t)); // opens with a short move towards him
    camera.lookAt(shift, mid, 0);
    if (!still) { // the giant name sits behind him and slides the other way
      const h = host.clientHeight, x = narrow ? 0 : -look.x * h * 0.014; name.style.transform = `translate(${x}px,${p * h * 0.3}px)`;
    }
    // the pictures already face a little to the right: turning further that way stretches his cheek and ear, so the range leans left
    me.rotation.y = -0.065 + look.x * 0.085 + Math.sin(t * 0.5) * 0.012; u.yaw.value = me.rotation.y;
    u.light.value.set(-0.35 + look.x * 0.5, 0.4 - look.y * 0.5, 0.95);
    cloud.scale.x = narrow ? 0.72 : 1;
    cloud.rotation.y = Math.sin(t * 0.22) * 0.06 - look.x * 0.07;
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    aspect = w / h; narrow = stacked.matches; renderer.setSize(w, h, false); camera.aspect = aspect; camera.updateProjectionMatrix();
    if (narrow) { // phones and tablets: he gets exactly the space between the buttons and the control below
      const y0 = host.getBoundingClientRect().top, a = textEnd.offsetTop + textEnd.offsetHeight + 18, b = lab.getBoundingClientRect().top - y0 - 8, unit = 2.82 / Math.max(130, b - a);
      room = h * unit; base = (h - b) / h + 0.21 / room;
    }
    if (still || paused) drawStill();
  }
  function drawStill() { place(1, 0); aim(0); renderer.render(scene, camera); }

  lab.hidden = false;
  document.getElementById('deal').addEventListener('click', () => { deal(); if (still || paused) { while (!done) iterate(); drawStill(); } });
  deal(); if (still) while (!done) iterate();
  addEventListener('resize', resize); resize(); document.fonts.ready.then(resize);
  host.classList.add('ready');
  if (still) return;
  hero.addEventListener('click', (e) => { if (!e.target.closest('a,button')) nextAt = clock; });   // tap for the next pose

  let visible = true, last = performance.now(), raf = 0;
  function frame(now) {
    raf = 0; const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
    const idle = now / 1000 - touched > 4; // with no pointer, he glances around on his own
    const gx = idle ? Math.sin(clock * 0.45) * 0.5 : mouse.x, gy = idle ? 0 : mouse.y;
    const g = 1 - Math.exp(-dt * 3), f = 1 - Math.exp(-dt * 4);
    look.x += (gx - look.x) * g; look.y += (gy - look.y) * g;
    scroll += (clamp(scrollY / hero.offsetHeight, 0, 1) - scroll) * f;
    wait -= dt; if (wait <= 0) done ? deal() : iterate();
    place(f, clock); act(clock, dt); aim(scroll); renderer.render(scene, camera);
    if (visible && !paused) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (visible && !paused && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  addEventListener('motionchange', () => { paused = root.hasAttribute('data-paused'); wake(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(hero);
}
