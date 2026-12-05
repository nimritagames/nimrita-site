// Nimrita ki Haveli: a chalk-drawn house you walk through.
// The rule, borrowed from ITom and turned to fire: everything is chalk on a
// blackboard, and only what you choose catches colour. Colour = attention.
// No 3D models: every wall, door and sign is a flat plane with a picture
// drawn in code by Rough.js.

import * as THREE from "three";
import rough from "roughjs";
import { startReap } from "./reap.js";

const CHALK = "#efe6d6", CHALK2 = "#b9ad9c", INK = "#120f16", FLAME = "#ffb347", OM = "#ff6b4a";
const small = matchMedia("(max-width: 40rem)").matches;
const touch = matchMedia("(hover: none)").matches;
const WALK_HINT = touch ? "Swipe to walk. <b>Tap a door</b> to enter its world." : "Scroll to walk. <b>Click a door</b> to enter its world.";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
const ease = (t) => t * t * (3 - 2 * t);

// ===================== the burn: our loader and our cut between worlds =====================
// A dark sheet that burns open (or closes) along a noisy front with an ember edge.
const burnCanvas = document.getElementById("burn");
const bctx = burnCanvas.getContext("2d");
const BW = small ? 180 : 320, BH = Math.round(BW * 9 / 16);
const low = document.createElement("canvas"); low.width = BW; low.height = BH;
const lctx = low.getContext("2d");
const field = new Float32Array(BW * BH);
function valueNoise(x, y, seed) {
  const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return h(xi, yi) * (1 - u) * (1 - v) + h(xi + 1, yi) * u * (1 - v) + h(xi, yi + 1) * (1 - u) * v + h(xi + 1, yi + 1) * u * v;
}
function makeField(cx = 0.5, cy = 0.5) {
  const seed = Math.random() * 100;
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    const nx = x / BW, ny = y / BH;
    const d = Math.hypot((nx - cx) * 1.6, ny - cy);
    const n = valueNoise(nx * 6, ny * 6, seed) * 0.55 + valueNoise(nx * 18, ny * 18, seed + 3) * 0.2;
    field[y * BW + x] = d * 0.9 + n * 0.45;   // low values burn first
  }
}
function drawBurn(t) {           // t: 0 = fully dark, 1 = fully burnt open
  const img = lctx.createImageData(BW, BH), a = img.data;
  const front = t * 1.45;
  for (let i = 0; i < BW * BH; i++) {
    const f = field[i] - front, o = i * 4;
    if (f < -0.02) { a[o + 3] = 0; continue; }                 // burnt away
    if (f < 0.06) {                                             // ember edge
      const k = (f + 0.02) / 0.08;
      a[o] = 255; a[o + 1] = 120 + 120 * (1 - k); a[o + 2] = 40 * (1 - k); a[o + 3] = 255;
    } else if (f < 0.12) {                                      // scorched rim
      a[o] = 40; a[o + 1] = 18; a[o + 2] = 12; a[o + 3] = 255;
    } else { a[o] = 18; a[o + 1] = 15; a[o + 2] = 22; a[o + 3] = 255; }
  }
  lctx.putImageData(img, 0, 0);
  bctx.clearRect(0, 0, burnCanvas.width, burnCanvas.height);
  bctx.imageSmoothingEnabled = true;
  bctx.filter = "blur(1.5px)";
  bctx.drawImage(low, 0, 0, burnCanvas.width, burnCanvas.height);
  bctx.filter = "none";
}
function sizeBurn() { burnCanvas.width = innerWidth; burnCanvas.height = innerHeight; }
sizeBurn(); addEventListener("resize", sizeBurn);
function burn(open, ms = 1300, cx, cy) {
  makeField(cx ?? 0.5, cy ?? 0.5);
  burnCanvas.style.display = "block";
  return new Promise((res) => {
    const t0 = performance.now();
    (function step(now) {
      const p = reduce ? 1 : Math.min(1, (now - t0) / ms);
      drawBurn(open ? ease(p) : 1 - ease(p));
      if (p < 1) requestAnimationFrame(step);
      else { if (open) burnCanvas.style.display = "none"; res(); }
    })(t0);
  });
}
drawBurn(0);
// Through a doorway: the screen fills with the doorway's light, then clears onto the other side.
const DOORWAY_LIGHT = "#ffe9c4";
function veil(open, ms) {
  burnCanvas.style.display = "block";
  return new Promise((res) => {
    const t0 = performance.now();
    (function step(now) {
      const p = reduce ? 1 : Math.min(1, (now - t0) / ms);
      bctx.clearRect(0, 0, burnCanvas.width, burnCanvas.height);
      bctx.globalAlpha = open ? 1 - ease(p) : ease(p); bctx.fillStyle = DOORWAY_LIGHT; bctx.fillRect(0, 0, burnCanvas.width, burnCanvas.height); bctx.globalAlpha = 1;
      if (p < 1) requestAnimationFrame(step);
      else { if (open) burnCanvas.style.display = "none"; res(); }
    })(t0);
  });
}

// ===================== loader progress: the wick grows with real work done =====================
const loadingEl = document.getElementById("loading"), loadingText = document.getElementById("loading-text");
async function progress(fraction, label) {
  loadingEl.style.setProperty("--p", fraction.toFixed(2));
  if (label) loadingText.textContent = label;
  await new Promise(requestAnimationFrame);   // let the page paint before the next chunk of work
}

// ===================== drawing helpers =====================
await progress(0.1, "fetching the chalk…");
await Promise.all([document.fonts.load('700 64px "Kalam"'), document.fonts.load('400 32px "Kalam"')]);
await progress(0.25, "drawing the haveli…");

function sheet(w, h, ground = INK) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d");
  if (ground) {
    g.fillStyle = ground; g.fillRect(0, 0, w, h);
    for (let i = 0; i < (w * h) / 900; i++) { g.fillStyle = `rgba(239,230,214,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
  }
  return { c, g, rc: rough.canvas(c) };
}
const line = (o = {}) => ({ stroke: CHALK, strokeWidth: 2.2, roughness: 1.6, bowing: 1.2, ...o });
function text(g, s, x, y, size, color = CHALK, align = "center", weight = 700) {
  g.font = `${weight} ${size}px "Kalam"`; g.fillStyle = color; g.textAlign = align; g.textBaseline = "middle"; g.fillText(s, x, y);
}
const textureOf = new WeakMap();   // one GPU texture per canvas, shared by everyone who draws it
function tex(canvas) {
  let t = textureOf.get(canvas);
  if (!t) { t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; textureOf.set(canvas, t); }
  return t;
}
// A see-through picture drops its clear pixels outright: drawn, they would still write depth
// and hide whatever stands behind them (a kite's margin blanking the tree, a window's opening hiding the lamp inside).
const CLEAR_ALPHA = 0.02;
function plane(canvas, w, h, opts = {}) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex(canvas), transparent: !!opts.transparent, alphaTest: opts.transparent ? CLEAR_ALPHA : 0, side: opts.double ? THREE.DoubleSide : THREE.FrontSide }));
}
function sprite(canvas, w, h) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(canvas), transparent: true, depthWrite: false }));
  s.scale.set(w, h, 1); return s;
}
// Bricks tile seamlessly: a whole number of bricks per row, and whether a brick is
// drawn depends on its column modulo that number, so the left and right edges agree.
const BRICK_ASPECT = 2.3, BRICK_SKIP = 0.35;
function bricks(rc, w, h, top = 0, rows = 14) {
  const bh = (h - top) / rows, cols = Math.max(1, Math.round(w / (bh * BRICK_ASPECT))), bw = w / cols;
  const keep = (r, col) => { const s = Math.sin(r * 91.3 + (((col % cols) + cols) % cols) * 47.1) * 43758.5; return s - Math.floor(s) >= BRICK_SKIP; };
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw / 2;
    for (let col = -1; col <= cols; col++) {
      if (!keep(r, col)) continue;
      rc.rectangle(col * bw + off + 3, top + r * bh + 3, bw - 6, bh - 6, line({ stroke: "rgba(239,230,214,0.28)", strokeWidth: 1.4, roughness: 2.2 }));
    }
  }
}
function om(g, x, y, size, color = OM) {
  g.font = `700 ${size}px "Kalam", serif`; g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = color; g.shadowBlur = size * 0.35; g.fillText("ॐ", x, y); g.shadowBlur = 0;
}
function diya(rc, g, x, y, s) {
  rc.arc(x, y, s * 1.6, s * 0.9, 0, Math.PI, true, line({ fill: "#8a4a2a", fillStyle: "hachure", hachureGap: 5, stroke: CHALK }));
  g.save(); g.shadowColor = FLAME; g.shadowBlur = s * 1.2;
  rc.ellipse(x, y - s * 0.55, s * 0.5, s * 0.9, line({ fill: FLAME, fillStyle: "solid", stroke: FLAME, roughness: 0.8 }));
  g.restore();
}
function glowTexture(color) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"); const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, color); grd.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const glowLook = (map) => ({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
function glowSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial(glowLook(glowTexture(color))));
  s.scale.setScalar(size); return s;
}
// light falling on a wall: flat on it, so the wall never cuts it (a sprite this big would cross into the wall)
function wallGlow(color, size) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(glowLook(glowTexture(color))));
  m.scale.setScalar(size); return m;
}

// ===================== the paint: chalk catches fire-colour from the bottom up =====================
// A doorway of light: drawn before its door, it marks the opening in the stencil buffer
// with a value of its own, so a door shows only inside its own doorway.
const ORDER_LIGHT = 1, ORDER_DOOR = 2, ORDER_WELCOME = 3;   // doors ignore depth, so the title, always nearer, draws after them
let nextPortalRef = 1;
let doorLightTex;
// The light covers the whole door (so the door's outline is never clipped) and stays
// invisible, while still marking the stencil, until the door starts to open.
const DOOR_PX = { w: 512, h: 900 };
function doorLight(w, h, portalRef) {
  if (!doorLightTex) {
    const c = document.createElement("canvas"); c.width = 128; c.height = 256;
    const g = c.getContext("2d"), grd = g.createRadialGradient(64, 200, 10, 64, 150, 200);
    grd.addColorStop(0, "#fffaf0"); grd.addColorStop(0.45, "#ffe2b0"); grd.addColorStop(1, "#ff9a3c");
    g.fillStyle = grd; g.fillRect(0, 0, 128, 256); doorLightTex = tex(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    map: doorLightTex, transparent: true, opacity: 0, depthWrite: false, fog: false,
    stencilWrite: true, stencilRef: portalRef, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
  m.renderOrder = ORDER_LIGHT; return m;
}
// makes the door a portal door and returns its light
function portalDoor(mesh, doorWidth, doorHeight) {
  const portalRef = nextPortalRef++;
  Object.assign(mesh.material, { stencilWrite: true, stencilRef: portalRef, stencilFunc: THREE.EqualStencilFunc, depthTest: false });
  mesh.renderOrder = ORDER_DOOR;
  return (mesh.userData.light = doorLight(doorWidth, doorHeight, portalRef));
}
// an invisible, larger target so a door is easy to hit (door + its sign + a margin)
function hitTarget(w, h, door) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  m.userData.door = door; return m;
}

function paintMaterial(chalkCanvas, paintedCanvas) {
  const mat = new THREE.MeshBasicMaterial({ map: tex(chalkCanvas), side: THREE.DoubleSide, transparent: true });
  const uniforms = { uPaint: { value: 0 }, uPainted: { value: tex(paintedCanvas) } };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uPaint; uniform sampler2D uPainted;
        float pr(vec2 n){ return fract(sin(dot(n, vec2(12.9898,4.1414))) * 43758.5453); }
        float pn(vec2 p){ vec2 i=floor(p), u=fract(p); u=u*u*(3.0-2.0*u);
          return mix(mix(pr(i),pr(i+vec2(1,0)),u.x), mix(pr(i+vec2(0,1)),pr(i+vec2(1,1)),u.x), u.y); }`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        if (uPaint > 0.001) {
          float n = pn(vMapUv * 14.0) * 0.18 + pn(vMapUv * 40.0) * 0.06;
          float m = vMapUv.y - n;                       // bottom paints first
          float front = uPaint * 1.3 - 0.15;
          if (m < front) {
            vec4 p = texture2D(uPainted, vMapUv);
            diffuseColor = vec4(p.rgb, max(p.a, diffuseColor.a));
          }
          float edge = smoothstep(0.06, 0.0, abs(m - front));
          diffuseColor.rgb += vec3(1.0, 0.55, 0.15) * edge * 0.9 * step(uPaint, 0.98);
        }`);
  };
  mat.customProgramCacheKey = () => "haveliPaint";
  return mat;
}

// ===================== pictures =====================
// The haveli's front, wide and tall enough to fill the screen from where you stand: a brick wall
// with plaster patches, a parapet of jali blocks and two chhatris against the sky, a stone door
// frame under a cusped arch, lamp niches, and an iron rod the sign hangs from. Above the parapet
// the canvas stays clear, so the night sky shows through.
const FACADE = { W: 3584, H: 1280, cornice: 300, plinth: 60, door: { w: 380, h: 560 }, rodY: 332 };
function wallBand(W, patches) {
  const { H, cornice, plinth } = FACADE;
  const { c, g, rc } = sheet(W, H, null);
  g.fillStyle = INK; g.fillRect(0, cornice, W, H - cornice);
  bricks(rc, W, H - plinth, cornice, 18);
  // plaster patches where the bricks are covered, with a crack or two
  patches.forEach(([x, y, w, h], k) => {
    rc.polygon([[x, y + 20], [x + w * 0.4, y], [x + w, y + 14], [x + w - 10, y + h], [x + w * 0.3, y + h - 8], [x + 8, y + h * 0.7]], line({ fill: INK, fillStyle: "solid", stroke: "rgba(239,230,214,.35)", strokeWidth: 1.6 }));
    rc.linearPath([[x + w * 0.3, y + 30], [x + w * 0.38, y + 70], [x + w * 0.33, y + 110]], line({ stroke: "rgba(239,230,214,.3)", strokeWidth: 1.2, seed: k + 1 }));
  });
  // stone plinth and cornice
  rc.rectangle(-10, H - plinth, W + 20, plinth + 10, line({ fill: "#1a141d", fillStyle: "solid", strokeWidth: 2.6 }));
  for (let x = 120; x < W; x += 240) rc.line(x, H - plinth, x, H, line({ stroke: "rgba(239,230,214,.3)", strokeWidth: 1.4 }));
  rc.rectangle(-10, cornice - 14, W + 20, 28, line({ fill: "#221a26", fillStyle: "solid", strokeWidth: 2.6 }));
  // parapet: jali blocks against the sky, and two chhatris
  for (let x = 20; x < W; x += 150) {
    rc.rectangle(x, cornice - 96, 116, 82, line({ fill: INK, fillStyle: "solid", strokeWidth: 2.2 }));
    rc.rectangle(x + 14, cornice - 84, 88, 58, line({ fill: "rgba(239,230,214,.35)", fillStyle: "cross-hatch", hachureGap: 11, strokeWidth: 1.2, stroke: "rgba(239,230,214,.4)" }));
  }
  return { c, g, rc };
}
// the wall either side of the front, so it runs past the screen's edges on any width
const WING_W = 1536;
const wingPicture = (patches) => wallBand(WING_W, patches).c;
function facadePicture() {
  const { W, H, cornice, plinth } = FACADE, { w: dw, h: dh } = FACADE.door, dx = W / 2;
  const { c, g, rc } = wallBand(W, [[300, 520, 260, 180], [1050, 300, 200, 140], [2500, 640, 300, 210], [3150, 330, 220, 160], [620, 900, 180, 110]]);
  [-1, 1].forEach((side) => {
    const cx = dx + side * 1150;
    rc.rectangle(cx - 120, cornice - 120, 240, 40, line({ fill: "#221a26", fillStyle: "solid", strokeWidth: 2.4 }));
    for (let k = 0; k < 4; k++) rc.line(cx - 96 + k * 64, cornice - 120, cx - 96 + k * 64, cornice - 190, line({ strokeWidth: 3 }));
    rc.rectangle(cx - 130, cornice - 204, 260, 16, line({ fill: "#221a26", fillStyle: "solid", strokeWidth: 2.2 }));
    rc.arc(cx, cornice - 204, 210, 150, Math.PI, Math.PI * 2, false, line({ fill: INK, fillStyle: "solid", strokeWidth: 2.6 }));
    rc.line(cx, cornice - 279, cx, cornice - 292, line({ strokeWidth: 2.4 })); rc.circle(cx, cornice - 294, 10, line({ fill: CHALK2, fillStyle: "solid" }));
  });
  // the door frame: pilasters, a carved stone surround and a cusped arch
  const holeTop = H - dh;
  rc.arc(dx, holeTop, dw + 220, 300, Math.PI, Math.PI * 2, false, line({ fill: "#1a141d", fillStyle: "solid", strokeWidth: 3 }));
  for (let k = 0; k < 7; k++) { const a = Math.PI + (k + 0.5) * Math.PI / 7; rc.circle(dx + Math.cos(a) * (dw + 120) / 2, holeTop + Math.sin(a) * 120, 34, line({ stroke: CHALK2, strokeWidth: 1.8 })); }
  rc.rectangle(dx - dw / 2 - 46, holeTop - 10, dw + 92, dh + 10, line({ fill: "#1a141d", fillStyle: "solid", strokeWidth: 3 }));
  [-1, 1].forEach((side) => {
    const px0 = dx + side * (dw / 2 + 80);
    rc.rectangle(px0 - 22, holeTop + 30, 44, dh - 30 - plinth, line({ strokeWidth: 2.4 }));
    rc.rectangle(px0 - 34, holeTop + 10, 68, 24, line({ fill: "#221a26", fillStyle: "solid", strokeWidth: 2.2 }));
    for (let y = holeTop + 70; y < H - plinth - 20; y += 60) rc.line(px0 - 14, y, px0 + 14, y, line({ stroke: "rgba(239,230,214,.4)", strokeWidth: 1.4 }));
    // a lamp niche each side, with its diya
    const nx = dx + side * 430, ny = H - 380;
    rc.arc(nx, ny, 110, 110, Math.PI, Math.PI * 2, false, line({ fill: "#0c090e", fillStyle: "solid", strokeWidth: 2.4 }));
    rc.rectangle(nx - 55, ny, 110, 90, line({ fill: "#0c090e", fillStyle: "solid", strokeWidth: 2.4 }));
    diya(rc, g, nx, ny + 70, 26);
  });
  om(g, dx, holeTop - 60, 110);
  // the iron rod the sign hangs from, on two wall brackets
  rc.line(dx - 520, FACADE.rodY, dx + 520, FACADE.rodY, line({ strokeWidth: 5, stroke: CHALK2 }));
  [-1, 1].forEach((side) => rc.linearPath([[dx + side * 480, FACADE.rodY], [dx + side * 540, FACADE.rodY + 60], [dx + side * 540, FACADE.rodY - 20]], line({ strokeWidth: 3.4, stroke: CHALK2 })));
  // a real hole where the door stands, so the corridor shows through once the door is open
  g.save(); g.globalCompositeOperation = "destination-out"; g.fillRect(dx - dw / 2, holeTop, dw, dh); g.restore();
  return { canvas: c, door: { x: dx, w: dw, h: dh, W, H } };
}
// The front door: a carved double door with brass studs, ring knockers and the studio's stickers.
// Chalk until you touch it; painted, the wood is teak, the brass shines and the stickers get colour.
function havelidoorPair() {
  const W = 600, H = Math.round(W * FACADE.door.h / FACADE.door.w);
  const draw = (painted) => {
    const { c, g, rc } = sheet(W, H, null);
    const brass = painted ? "#e0a93c" : CHALK2, carve = painted ? "#f0c06a" : CHALK2;
    rc.rectangle(6, 6, W - 12, H - 12, line({ fill: painted ? "#5b2a14" : "#1c161c", fillStyle: "solid", strokeWidth: 3, stroke: painted ? "#2a140a" : CHALK }));
    if (painted) for (let x = 20; x < W - 20; x += 22) rc.line(x, 14, x + 5, H - 14, line({ stroke: "rgba(0,0,0,.2)", strokeWidth: 1.4 }));
    rc.line(W / 2, 8, W / 2, H - 8, line({ strokeWidth: 3, stroke: painted ? "#2a140a" : CHALK }));
    const rails = [56, 330, 590, H - 50];
    [0, W / 2].forEach((x0) => {
      for (let r = 0; r < 3; r++) rc.rectangle(x0 + 34, rails[r] + 18, W / 2 - 68, rails[r + 1] - rails[r] - 36, line({ stroke: carve, strokeWidth: 2.6 }));
      // a carved rosette in the top panel
      const rx = x0 + W / 4, ry = 190;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; rc.ellipse(rx + Math.cos(a) * 34, ry + Math.sin(a) * 34, 40, 18, line({ stroke: carve, strokeWidth: 1.8 })); }
      rc.circle(rx, ry, 26, line({ fill: brass, fillStyle: "solid", stroke: carve }));
      // brass studs along the rails
      g.save(); if (painted) { g.shadowColor = "#ffcf6a"; g.shadowBlur = 8; }
      rails.slice(1, 3).forEach((y) => { for (let x = x0 + 40; x < x0 + W / 2 - 30; x += 38) { g.fillStyle = brass; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); } });
      g.restore();
    });
    // ring knockers either side of the seam
    [-1, 1].forEach((side) => { rc.circle(W / 2 + side * 40, 470, 20, line({ fill: brass, fillStyle: "solid", stroke: carve })); rc.circle(W / 2 + side * 40, 500, 56, line({ stroke: brass, strokeWidth: 4 })); });
    // stickers: Soul Hunter, a controller, C#, a pixel heart, v1.0
    const sticker = (x, y, angle, drawIt) => { g.save(); g.translate(x, y); g.rotate(angle); drawIt(); g.restore(); };
    const ink = painted ? "#ffffff" : CHALK;
    sticker(150, 440, -0.12, () => {
      rc.circle(0, 0, 112, line({ fill: painted ? "#2a0f0f" : "#120e14", fillStyle: "solid", stroke: painted ? "#ff5a3c" : CHALK, strokeWidth: 3 }));
      rc.arc(6, -6, 70, 70, Math.PI * 1.05, Math.PI * 1.75, false, line({ stroke: painted ? "#d8d8e0" : CHALK, strokeWidth: 4 }));
      rc.line(14, -36, -18, 36, line({ stroke: painted ? "#c08a5a" : CHALK, strokeWidth: 4 }));
    });
    sticker(140, 700, 0.1, () => {
      rc.rectangle(-58, -40, 116, 80, line({ fill: painted ? "#68217a" : "#120e14", fillStyle: "solid", stroke: painted ? "#c792ea" : CHALK, strokeWidth: 3 }));
      text(g, "C#", 0, 2, 54, ink);
    });
    sticker(452, 430, 0.14, () => {
      rc.rectangle(-70, -38, 140, 76, line({ fill: painted ? "#1f6f8b" : "#120e14", fillStyle: "solid", stroke: painted ? "#7fe0ff" : CHALK, strokeWidth: 3 }));
      rc.line(-44, 0, -20, 0, line({ stroke: ink, strokeWidth: 5 })); rc.line(-32, -12, -32, 12, line({ stroke: ink, strokeWidth: 5 }));
      [[28, -10, "#ffd54a"], [44, 6, "#ff5a3c"]].forEach(([bx, by, col]) => rc.circle(bx, by, 16, line({ fill: painted ? col : CHALK2, fillStyle: "solid", stroke: ink })));
    });
    sticker(440, 680, -0.08, () => {
      g.fillStyle = painted ? "#ff3b5c" : CHALK2;
      ["01100110", "11111111", "11111111", "01111110", "00111100", "00011000"].forEach((row, ry) => [...row].forEach((bit, bx) => { if (bit === "1") g.fillRect(-48 + bx * 12, -36 + ry * 12, 11, 11); }));
    });
    sticker(470, 790, 0.18, () => {
      rc.rectangle(-46, -22, 92, 44, line({ fill: painted ? "#ffd54a" : "#120e14", fillStyle: "solid", stroke: painted ? "#8a6a10" : CHALK, strokeWidth: 2.4 }));
      text(g, "v1.0", 0, 2, 34, painted ? "#1a1208" : CHALK);
    });
    return c;
  };
  return { chalk: draw(false), painted: draw(true) };
}
function crescentPicture() {
  const { c, g, rc } = sheet(512, 512, null);
  g.save(); g.shadowColor = CHALK; g.shadowBlur = 40; rc.circle(256, 256, 360, line({ fill: CHALK, fillStyle: "solid", stroke: CHALK })); g.restore();
  g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(340, 200, 170, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = "source-over";
  return c;
}
// the sign, hung on two chains from the rod: the top edge of the picture is the rod
function haveliSignPicture() {
  const W = 900, H = 330; const { c, g, rc } = sheet(W, H, null);
  [200, 700].forEach((x) => { for (let y = 6; y < 112; y += 22) rc.ellipse(x, y + 10, (y / 22) % 2 ? 8 : 16, 22, line({ stroke: CHALK2, strokeWidth: 2.4 })); });
  rc.rectangle(40, 110, W - 80, 200, line({ fill: "#2a2028", fillStyle: "solid", strokeWidth: 3.4 }));
  rc.rectangle(62, 130, W - 124, 160, line({ stroke: CHALK2, strokeWidth: 1.8 }));
  text(g, "NIMRITA GAMES", W / 2, 214, 104, CHALK);
  return c;
}

// a door in two versions: chalk (default) and painted (when chosen)
function doorPair(theme) {
  const W = DOOR_PX.w, H = DOOR_PX.h;
  const draw = (painted) => {
    const { c, g, rc } = sheet(W, H, null);
    const wood = painted ? theme.wood : "#1c161c";
    rc.rectangle(18, 18, W - 36, H - 36, line({ fill: wood, fillStyle: "solid", strokeWidth: 3, stroke: painted ? "#2a1a12" : CHALK }));
    if (painted) for (let x = 40; x < W - 40; x += 26) rc.line(x, 30, x + 6, H - 30, line({ stroke: "rgba(0,0,0,.18)", strokeWidth: 1.5 }));
    const st = painted ? theme.trim : CHALK2;
    rc.rectangle(60, 70, W - 120, 330, line({ stroke: st, strokeWidth: 3 }));
    rc.rectangle(60, 450, W - 120, 380, line({ stroke: st, strokeWidth: 3 }));
    rc.circle(W - 95, 440, 34, line({ fill: painted ? "#e0a93c" : CHALK2, fillStyle: "solid", stroke: painted ? "#5a3a10" : CHALK }));
    theme.deco(g, rc, W, H, painted);
    return c;
  };
  return { chalk: draw(false), painted: draw(true) };
}
function signPicture(s) {
  const W = 760, H = 220; const { c, g, rc } = sheet(W, H, null);
  rc.rectangle(12, 30, W - 24, H - 50, line({ fill: "#2a2028", fillStyle: "solid", strokeWidth: 3 }));
  rc.line(140, 0, 170, 32, line()); rc.line(W - 140, 0, W - 170, 32, line());
  text(g, s, W / 2, H / 2 + 12, 78, CHALK); return c;
}
function wallPicture() {
  const W = 1024, H = 512; const { c, rc } = sheet(W, H);
  bricks(rc, W, H, 0, 9);
  return c;
}
function posterPicture(kind) {
  const W = 300, H = 260; const { c, rc, g } = sheet(W, H, null);
  if (kind === "soul") { rc.rectangle(20, 30, 260, 200, line({ strokeWidth: 3 })); text(g, "every soul", 150, 105, 40); text(g, "counts", 150, 165, 40, CHALK2); }
  if (kind === "nights") { rc.rectangle(60, 20, 180, 220, line({ strokeWidth: 2.5 })); for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) rc.line(85 + k * 38, 80 + r * 38, 110 + k * 38, 100 + r * 38, line({ stroke: CHALK2, strokeWidth: 2 })); text(g, "nights", 150, 50, 30, CHALK2, "center", 400); }
  return c;
}
function floorPicture() {
  const W = 512, H = 2048; const { c, rc } = sheet(W, H, "#1a141d");
  for (let x = 0; x < W; x += 64) rc.line(x, 0, x + (Math.random() * 6 - 3), H, line({ stroke: "rgba(239,230,214,.22)", strokeWidth: 1.6 }));
  for (let i = 0; i < 70; i++) { const x = Math.floor(Math.random() * 8) * 64, y = Math.random() * H; rc.line(x, y, x + 64, y, line({ stroke: "rgba(239,230,214,.18)" })); }
  return c;
}

// ===================== renderer, the corridor world =====================
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
const corridor = new THREE.Scene();
corridor.background = new THREE.Color(INK);
corridor.fog = new THREE.Fog(INK, 8, 34);
// Field of view: keep the sideways view of a wide screen; a tall phone widens its vertical view to get it, up to a limit
const FOV = { base: 58, max: 88, wideAspect: 16 / 9 };
const camera = new THREE.PerspectiveCamera(FOV.base, 1, 0.05, 120);

const fac = facadePicture();
const FW = 28, FH = FW * fac.canvas.height / fac.canvas.width, px = FW / fac.door.W;
const facade = plane(fac.canvas, FW, FH, { transparent: true }); facade.position.set(0, FH / 2, 0); corridor.add(facade);
[[-1, [[200, 420, 240, 170], [900, 760, 200, 130]]], [1, [[400, 600, 260, 180], [1100, 320, 200, 150]]]].forEach(([side, patches]) => {
  const wing = plane(wingPicture(patches), WING_W * px, FH, { transparent: true });
  wing.position.set(side * (FW + WING_W * px) / 2, FH / 2, 0); corridor.add(wing);
});
const doorW = fac.door.w * px, doorH = fac.door.h * px;
let outsideSky;   // the night sky behind the facade; it stands across the corridor, so it goes once you are inside

// the front door: two leaves sharing one material (so they paint together and share the portal);
// the left leaf is the door everything else drives, and the right leaf mirrors its swing
const fp = havelidoorPair(), frontMaterial = paintMaterial(fp.chalk, fp.painted);
const leaf = (side) => {   // side -1 is the left leaf, hinged on the left jamb
  const geo = new THREE.PlaneGeometry(doorW / 2, doorH), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (side < 0 ? 0 : 0.5) + uv.getX(i) * 0.5);
  const hinge = new THREE.Group(); hinge.position.set(side * doorW / 2, 0, 0.02);
  const mesh = new THREE.Mesh(geo, frontMaterial); mesh.position.set(-side * doorW / 4, doorH / 2, 0); hinge.add(mesh); corridor.add(hinge);
  return { hinge, mesh };
};
const { hinge: frontHinge, mesh: frontDoor } = leaf(-1), { hinge: frontTwin, mesh: frontTwinLeaf } = leaf(1);
frontDoor.userData.id = "enter"; frontDoor.userData.hinge = frontHinge;
const frontLight = portalDoor(frontDoor, doorW, doorH);
frontTwinLeaf.renderOrder = frontDoor.renderOrder;
frontLight.position.set(0, doorH / 2, 0.01); corridor.add(frontLight);
// the sign sways a little on its chains
const SIGN = { w: 4.2, swing: 0.018, speed: 0.9 };
const signPivot = new THREE.Group(); signPivot.position.set(0, (FACADE.H - FACADE.rodY) * px, 0.12); corridor.add(signPivot);
{ const pic = haveliSignPicture(), sign = plane(pic, SIGN.w, SIGN.w * pic.height / pic.width, { transparent: true }); sign.position.y = -SIGN.w * pic.height / pic.width / 2; signPivot.add(sign); }
const frontHit = hitTarget(doorW * 1.5, doorH * 1.35, frontDoor); frontHit.position.set(0, doorH * 0.6, 0.05); corridor.add(frontHit);

// ===================== outside the haveli: things that wake up when you point at them =====================
// Each prop has a hit mesh in `outsideProps` whose userData carries onHover(on) and onPick();
// they are pickable only until you go in. `outsideUpdates` run every frame while you are outside.
const outsideProps = [], outsideUpdates = [];
const propHit = (w, h, x, y, z, handlers) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ visible: false }));
  m.position.set(x, y, z); Object.assign(m.userData, handlers); corridor.add(m); outsideProps.push(m); return m;
};
const easeTo = (from, to, rate, dt) => from + (to - from) * (reduce ? 1 : 1 - Math.exp(-rate * dt));

// --- the neem tree, a kite caught in it, and a swing on its low branch ---
const TREE = { x: -8.6, w: 6.4, h: 8, z: 1.6 };
function neemPicture() {
  const W = 800, H = 1000; const { c, rc } = sheet(W, H, null);
  rc.polygon([[360, 1000], [380, 640], [350, 470], [420, 470], [440, 640], [470, 1000]], line({ fill: "#1a1418", fillStyle: "solid", strokeWidth: 3 }));
  for (let k = 0; k < 6; k++) rc.line(385 + k * 12, 980, 380 + k * 10, 660, line({ stroke: "rgba(239,230,214,.3)", strokeWidth: 1.3 }));
  [[[400, 520], [250, 380], [150, 300]], [[410, 500], [560, 400], [700, 380]], [[400, 470], [330, 300], [300, 160]], [[415, 470], [500, 280], [560, 150]]]
    .forEach((pts) => rc.curve(pts, line({ strokeWidth: 5 })));
  // leaf clusters: many small leaves, sketched, a faint green
  const clusters = [[150, 290, 150], [300, 170, 170], [560, 150, 170], [690, 360, 140], [430, 250, 190], [240, 400, 130], [560, 380, 130]];
  clusters.forEach(([cx, cy, r], k) => {
    rc.ellipse(cx, cy, r * 2, r * 1.5, line({ fill: "#141c16", fillStyle: "solid", stroke: "rgba(239,230,214,.55)", strokeWidth: 2, seed: 40 + k }));
    for (let i = 0; i < 26; i++) { const a = i * 2.4, d = r * 0.8 * ((i * 37) % 10) / 10; const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.7;
      rc.ellipse(x, y, 22, 9, line({ stroke: "rgba(127,179,106,.55)", strokeWidth: 1.4, seed: 100 + k * 30 + i })); }
  });
  return c;
}
{
  const tree = plane(neemPicture(), TREE.w, TREE.h, { transparent: true }); tree.position.set(TREE.x, TREE.h / 2, TREE.z); corridor.add(tree);
  const at = (u, v) => new THREE.Vector3(TREE.x + (u - 0.5) * TREE.w, (1 - v) * TREE.h, TREE.z + 0.05);   // a point on the tree picture (0..1)
  // the kite: chalk, and in colour while you point at it, fluttering harder
  const KITE = { w: 0.9, h: 1.35, flutter: 0.08, hoverFlutter: 0.22 };
  const kiteChalk = tex(kitePicture(false)), kitePainted = tex(kitePicture(true));
  const kite = new THREE.Mesh(new THREE.PlaneGeometry(KITE.w, KITE.h), new THREE.MeshBasicMaterial({ map: kiteChalk, transparent: true, alphaTest: CLEAR_ALPHA }));
  kite.position.copy(at(0.2, 0.25)); kite.position.z += 0.05; corridor.add(kite);
  let kiteOn = false;
  propHit(1.3, 1.6, kite.position.x, kite.position.y, kite.position.z + 0.05, {
    onHover(on) { kiteOn = on; kite.material.map = on ? kitePainted : kiteChalk; },
    onPick() { sfx("whoosh"); },
  });
  // the swing: two ropes and a plank, hung from the right branch; pointing at it gives it a push
  const SWING = { w: 1.2, h: 3.4, push: 0.32, damping: 0.45, speed: 2.1 };
  const swingPic = (() => { const { c, rc } = sheet(240, 680, null);
    rc.line(40, 0, 40, 640, line({ stroke: CHALK2, strokeWidth: 2.4 })); rc.line(200, 0, 200, 640, line({ stroke: CHALK2, strokeWidth: 2.4 }));
    rc.rectangle(14, 636, 212, 24, line({ fill: "#2a2028", fillStyle: "solid", strokeWidth: 2.6 })); return c; })();
  const swingPivot = new THREE.Group(); swingPivot.position.copy(at(0.86, 0.39)); corridor.add(swingPivot);
  const swing = plane(swingPic, SWING.w, SWING.h, { transparent: true }); swing.position.y = -SWING.h / 2; swingPivot.add(swing);
  let swingAmp = 0.04;
  propHit(SWING.w + 0.4, SWING.h, swingPivot.position.x, swingPivot.position.y - SWING.h / 2, swingPivot.position.z + 0.1, {
    onHover(on) { if (on) swingAmp = Math.max(swingAmp, SWING.push); }, onPick() { swingAmp = SWING.push * 1.6; },
  });
  outsideUpdates.push((t, dt) => {
    kite.rotation.z = Math.sin(t * (kiteOn ? 9 : 3)) * (kiteOn ? KITE.hoverFlutter : KITE.flutter);
    swingAmp = Math.max(0.04, swingAmp * Math.exp(-SWING.damping * dt));
    swingPivot.rotation.z = reduce ? 0 : Math.sin(t * SWING.speed) * swingAmp;
  });
}

// --- the jharokha, and Diyu: a little clay lamp who lives behind it and comes up to wave ---
const JHAROKHA = { x: 6.8, y: 4.15, w: 2.6, h: 3.9, px: 600, sill: 470, z: 0.1 };
const jy = (canvasY) => JHAROKHA.y + (JHAROKHA.px * JHAROKHA.h / JHAROKHA.w / 2 - canvasY) * JHAROKHA.w / JHAROKHA.px;   // canvas y -> world y
function jharokhaPicture(backing) {
  const W = JHAROKHA.px, H = Math.round(W * JHAROKHA.h / JHAROKHA.w); const { c, g, rc } = sheet(W, H, null);
  const opening = (ctx) => { ctx.beginPath(); ctx.moveTo(140, JHAROKHA.sill); ctx.lineTo(140, 290); ctx.quadraticCurveTo(140, 210, 300, 200); ctx.quadraticCurveTo(460, 210, 460, 290); ctx.lineTo(460, JHAROKHA.sill); ctx.closePath(); };
  if (backing) {   // the room inside: dark, with a warm glow low down
    const grd = g.createRadialGradient(300, 440, 10, 300, 400, 260); grd.addColorStop(0, "rgba(255,170,80,.35)"); grd.addColorStop(1, "#0b080d");
    opening(g); g.fillStyle = grd; g.fill(); return c;
  }
  rc.arc(300, 170, 600, 280, Math.PI, Math.PI * 2, false, line({ fill: "#1a141d", fillStyle: "solid", strokeWidth: 3 }));
  rc.line(0, 170, W, 170, line({ strokeWidth: 3 })); rc.line(300, 30, 300, 2, line({ strokeWidth: 2.4 }));
  rc.rectangle(80, 170, 440, JHAROKHA.sill - 160, line({ fill: "#1a141d", fillStyle: "solid", strokeWidth: 2.6 }));
  [110, 490].forEach((x) => { rc.line(x, 190, x, JHAROKHA.sill, line({ strokeWidth: 3 })); rc.rectangle(x - 18, 180, 36, 18, line({ strokeWidth: 2 })); });
  rc.rectangle(60, JHAROKHA.sill, 480, 22, line({ fill: "#221a26", fillStyle: "solid", strokeWidth: 2.6 }));
  rc.rectangle(80, JHAROKHA.sill + 22, 440, 300, line({ fill: "#1a141d", fillStyle: "solid", strokeWidth: 2.6 }));
  rc.rectangle(110, JHAROKHA.sill + 50, 380, 240, line({ fill: "rgba(239,230,214,.35)", fillStyle: "cross-hatch", hachureGap: 14, strokeWidth: 1.4, stroke: "rgba(239,230,214,.45)" }));
  [130, 470].forEach((x) => rc.polygon([[x - 40, JHAROKHA.sill + 322], [x + 40, JHAROKHA.sill + 322], [x, H - 6]], line({ fill: "#1a141d", fillStyle: "solid", strokeWidth: 2.4 })));
  g.save(); g.globalCompositeOperation = "destination-out"; opening(g); g.fill(); g.restore();
  g.save(); opening(g); g.strokeStyle = CHALK; g.lineWidth = 3; g.stroke(); g.restore();
  return c;
}
const DIYU = { size: 1.1, shownY: 0.42, hiddenY: -0.72, rise: 6, sinkDelay: 1400, wave: 0.45, look: 0.03, sayMs: 2400 };
function diyuPicture() {
  const { c, g, rc } = sheet(400, 400, null);
  rc.path("M50 160 Q60 330 200 336 Q340 330 350 160 L396 128 L338 178 Z", line({ fill: "#8a4a2a", fillStyle: "solid", strokeWidth: 3.2 }));
  rc.ellipse(200, 160, 300, 56, line({ fill: "#a85a32", fillStyle: "solid", strokeWidth: 3 }));
  rc.line(200, 150, 200, 126, line({ strokeWidth: 3, stroke: "#3a2a20" }));
  [160, 240].forEach((x) => rc.circle(x, 222, 54, line({ fill: CHALK, fillStyle: "solid", stroke: "#2a1a12", strokeWidth: 2 })));
  rc.arc(200, 262, 70, 44, 0.15, Math.PI - 0.15, false, line({ stroke: "#2a1a12", strokeWidth: 3.4 }));
  g.fillStyle = "rgba(255,120,90,.45)"; [[120, 258], [280, 258]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 18, 10, 0, 0, Math.PI * 2); g.fill(); });
  return c;
}
function flamePicture() {
  const { c, g } = sheet(200, 300, null);
  const grd = g.createRadialGradient(100, 210, 6, 100, 180, 120); grd.addColorStop(0, "#fff6d8"); grd.addColorStop(0.35, FLAME); grd.addColorStop(1, "rgba(255,80,20,0)");
  g.fillStyle = grd; g.beginPath(); g.moveTo(100, 10); g.bezierCurveTo(170, 120, 175, 230, 100, 280); g.bezierCurveTo(25, 230, 30, 120, 100, 10); g.fill();
  return c;
}
function bubblePicture(words) {
  const { c, g, rc } = sheet(520, 260, null);
  rc.ellipse(260, 110, 480, 190, line({ fill: "#1c161f", fillStyle: "solid", strokeWidth: 3 }));
  rc.polygon([[360, 190], [430, 250], [320, 200]], line({ fill: "#1c161f", fillStyle: "solid", strokeWidth: 3 }));
  text(g, words, 260, 112, 64, CHALK); return c;
}
{
  const backing = plane(jharokhaPicture(true), JHAROKHA.w, JHAROKHA.h, { transparent: true }); backing.position.set(JHAROKHA.x, JHAROKHA.y, 0.04); corridor.add(backing);
  const frame = plane(jharokhaPicture(false), JHAROKHA.w, JHAROKHA.h, { transparent: true }); frame.position.set(JHAROKHA.x, JHAROKHA.y, JHAROKHA.z); corridor.add(frame);
  const sill = jy(JHAROKHA.sill), k = DIYU.size / 400;   // world units per Diyu-picture pixel
  const diyu = new THREE.Group(); diyu.position.set(JHAROKHA.x - 0.1, sill + DIYU.hiddenY, 0.07); corridor.add(diyu);
  diyu.add(plane(diyuPicture(), DIYU.size, DIYU.size, { transparent: true }));
  const flame = plane(flamePicture(), 0.36, 0.54, { transparent: true }); flame.position.set(0, (200 - 120) * k + 0.24, 0.01); diyu.add(flame);
  const pupils = [160, 240].map((x) => { const pp = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), new THREE.MeshBasicMaterial({ color: "#1a0f0a" }));
    pp.userData.home = new THREE.Vector2((x - 200) * k, (200 - 222) * k); pp.position.set(pp.userData.home.x, pp.userData.home.y, 0.01); diyu.add(pp); return pp; });
  const armPic = (() => { const { c, rc } = sheet(180, 60, null); rc.line(8, 30, 130, 30, line({ strokeWidth: 6, stroke: "#8a4a2a" })); rc.circle(146, 30, 34, line({ fill: "#a85a32", fillStyle: "solid", strokeWidth: 2.4 })); return c; })();
  const arm = new THREE.Group(); arm.position.set((60 - 200) * k, (200 - 190) * k, -0.005); diyu.add(arm);
  const armPlane = plane(armPic, 0.5, 0.17, { transparent: true }); armPlane.position.x = 0.25; arm.add(armPlane);
  const bubble = plane(bubblePicture("namaste!"), 1.9, 0.95, { transparent: true }); bubble.position.set(JHAROKHA.x - 1.9, sill + 1.45, 0.25); bubble.visible = false; corridor.add(bubble);
  let up = false, sinkTimer, sayTimer;
  propHit(JHAROKHA.w, JHAROKHA.h, JHAROKHA.x, JHAROKHA.y, JHAROKHA.z + 0.05, {
    onHover(on) { clearTimeout(sinkTimer); if (on) up = true; else sinkTimer = setTimeout(() => { up = false; }, DIYU.sinkDelay); },
    onPick() { up = true; bubble.visible = true; sfx("chime"); clearTimeout(sayTimer); sayTimer = setTimeout(() => { bubble.visible = false; }, DIYU.sayMs); },
  });
  outsideUpdates.push((t, dt) => {
    diyu.position.y = easeTo(diyu.position.y, sill + (up ? DIYU.shownY : DIYU.hiddenY), DIYU.rise, dt);
    arm.rotation.z = Math.PI * 0.72 + (up && !reduce ? Math.sin(t * 8) * DIYU.wave : 0);
    flame.scale.set(1 + Math.sin(t * 17) * 0.05, 1 + Math.sin(t * 11) * 0.08, 1);
    pupils.forEach((pp) => { pp.position.x = pp.userData.home.x + mouse.x * DIYU.look * 2; pp.position.y = pp.userData.home.y - mouse.y * DIYU.look * 2; });
  });
}

// --- a desi dog asleep by the door: point at him and he opens an eye and wags; poke him three times and he leaves ---
const DOG = { x: -3.3, y: 0.8, z: 2.2, w: 1.6, h: 1.6, tailRest: 2.75, tailUp: 2.4, wag: 0.4, pokes: 3, pokeWindowMs: 2500, sleepDelay: 900, awayMs: 9000, walkSeconds: 1.8, offX: -17,
  startleMs: 380, hop: 0.4, strideMs: 95, runBob: 0.07 };
function dogPicture(awake) {
  // a round-headed puppy, facing you: floppy ears, stubby legs; asleep the eyes shut, awake they smile and the tongue comes out
  const S = 400, { c, g, rc } = sheet(S, S, null);
  const fur = (o = {}) => line({ fill: "#1c161f", fillStyle: "solid", strokeWidth: 3.2, roughness: 1.1, ...o });
  rc.path("M130 280 Q138 246 200 242 L288 246 Q302 262 302 300 L302 376 Q302 388 288 388 L274 388 Q262 388 262 376 L262 352 L240 354 L240 378 Q240 390 228 390 L214 390 Q202 390 202 378 L202 354 L170 354 L170 378 Q170 390 158 390 L144 390 Q130 390 130 378 Z", fur());
  [[112, 168, 0.45], [318, 168, -0.45]].forEach(([x, y, tilt], k) => {   // ears, flopped down (lifted a little when awake)
    g.save(); g.translate(x, y - (awake ? 10 : 0)); g.rotate(tilt * (awake ? 1.3 : 1));
    rc.ellipse(0, 0, 84, 150, fur({ seed: 11 + k })); g.restore();
  });
  rc.ellipse(215, 165, 232, 204, fur({ seed: 5 }));
  [175, 255].forEach((x) => {
    if (awake) rc.arc(x, 168, 34, 32, Math.PI, Math.PI * 2, false, line({ strokeWidth: 3.4 }));   // happy eyes
    else rc.arc(x, 158, 32, 14, 0.25, Math.PI - 0.25, false, line({ strokeWidth: 3.2 }));         // asleep
  });
  g.fillStyle = "rgba(255,120,140,.3)"; [[148, 196], [282, 196]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 16, 9, 0, 0, Math.PI * 2); g.fill(); });
  rc.ellipse(215, 192, 40, 26, line({ fill: CHALK, fillStyle: "solid", strokeWidth: 2 }));      // nose
  rc.line(215, 204, 215, 216, line({ strokeWidth: 2.6 }));
  [200, 230].forEach((x) => rc.arc(x, 214, 30, 22, 0.15, Math.PI - 0.15, false, line({ strokeWidth: 2.8 })));
  if (awake) rc.ellipse(215, 234, 20, 24, line({ fill: "#e27a8a", fillStyle: "solid", stroke: "#e27a8a", strokeWidth: 1.4 }));
  return c;
}
// the same puppy seen from the side, running left; stride 0 has the legs flung out, stride 1 has them gathered under
function dogRunPicture(stride) {
  const S = 400, { c, g, rc } = sheet(S, S, null), out = stride === 0;
  const fur = (o = {}) => line({ fill: "#1c161f", fillStyle: "solid", strokeWidth: 3.2, roughness: 1.1, ...o });
  const leg = (x, y, angle, k) => { g.save(); g.translate(x, y); g.rotate(angle); rc.rectangle(-13, -6, 26, 76, fur({ seed: 30 + k, strokeWidth: 2.8 })); g.restore(); };
  const spread = out ? [0.85, 0.55, -0.85, -0.55] : [-0.3, -0.1, 0.3, 0.12];
  leg(205, 305, spread[1], 1); leg(312, 305, spread[3], 3);                       // far legs
  rc.path(`M330 272 Q${out ? 372 : 366} ${out ? 236 : 222} ${out ? 390 : 378} ${out ? 214 : 196} Q${out ? 400 : 392} ${out ? 222 : 206} ${out ? 386 : 376} ${out ? 246 : 232} Q360 282 334 296 Z`, fur({ seed: 40 }));   // tail, up
  rc.ellipse(262, 290, 196, 104, fur({ seed: 41 }));
  leg(220, 308, spread[0], 0); leg(300, 308, spread[2], 2);                       // near legs
  rc.ellipse(165, 172, 204, 184, fur({ seed: 42 }));
  rc.ellipse(84, 200, 92, 64, fur({ seed: 43 }));                                 // snout
  g.save(); g.translate(196, 120); g.rotate(out ? 2.1 : 1.7); rc.ellipse(0, 48, 66, 116, fur({ seed: 44 })); g.restore();   // ear, blown back
  rc.ellipse(46, 190, 30, 22, line({ fill: CHALK, fillStyle: "solid", strokeWidth: 2 }));
  rc.arc(150, 168, 32, 30, Math.PI, Math.PI * 2, false, line({ strokeWidth: 3.4 }));
  rc.arc(88, 216, 44, 20, 0.2, Math.PI - 0.2, false, line({ strokeWidth: 2.8 }));
  rc.ellipse(76, 236, 18, 26, line({ fill: "#e27a8a", fillStyle: "solid", stroke: "#e27a8a", strokeWidth: 1.4 }));
  g.fillStyle = "rgba(255,120,140,.3)"; g.beginPath(); g.ellipse(176, 204, 16, 9, 0, 0, Math.PI * 2); g.fill();
  return c;
}
{
  const sleepTex = tex(dogPicture(false)), awakeTex = tex(dogPicture(true)), runTex = [tex(dogRunPicture(0)), tex(dogRunPicture(1))];
  const dog = new THREE.Group(); dog.position.set(DOG.x, DOG.y, DOG.z); corridor.add(dog);
  const body = new THREE.Mesh(new THREE.PlaneGeometry(DOG.w, DOG.h), new THREE.MeshBasicMaterial({ map: sleepTex, transparent: true, alphaTest: CLEAR_ALPHA })); dog.add(body);
  const tailPic = (() => { const { c, rc } = sheet(160, 60, null);
    rc.path("M4 26 Q70 14 128 10 Q154 10 152 28 Q148 44 124 40 Q70 38 4 44 Z", line({ fill: "#1c161f", fillStyle: "solid", strokeWidth: 4, roughness: 1 })); return c; })();
  const tail = new THREE.Group(); tail.position.set(DOG.w * (140 / 400 - 0.5), DOG.h * (0.5 - 272 / 400), 0.005); dog.add(tail);   // where the back meets the left of the picture; in front, as the body's clear margin would hide it
  const tailPlane = plane(tailPic, 0.56, 0.21, { transparent: true }); tailPlane.position.x = 0.26; tail.add(tailPlane);
  const zzz = (() => { const { c, g } = sheet(200, 140, null); text(g, "z", 40, 110, 40, CHALK2); text(g, "z", 90, 70, 52, CHALK2); text(g, "Z", 150, 30, 64, CHALK2); return c; })();
  const zPlane = plane(zzz, 0.7, 0.49, { transparent: true }); zPlane.position.set(0.6, 0.85, 0.01); dog.add(zPlane);
  const ASLEEP = "asleep", AWAKE = "awake", AWAY = "away";
  let state = ASLEEP, pokes = [], sleepTimer, walk = null;   // walk: { from, to, t0 (start of the run, after any startle), facing, leaving, then }
  const setAwake = (awake) => { body.material.map = awake ? awakeTex : sleepTex; zPlane.visible = !awake; };
  const walkTo = (to, facing, leaving, then) => { walk = { from: dog.position.x, to, t0: performance.now() + (leaving ? DOG.startleMs : 0), facing, leaving, then }; };
  propHit(DOG.w, DOG.h + 0.3, DOG.x, DOG.y + 0.1, DOG.z + 0.05, {
    onHover(on) {
      if (state === AWAY) return; clearTimeout(sleepTimer);
      if (on) { state = AWAKE; setAwake(true); } else sleepTimer = setTimeout(() => { if (state === AWAKE) { state = ASLEEP; setAwake(false); } }, DOG.sleepDelay);
    },
    onPick() {
      if (state === AWAY) return;
      const now = performance.now(); pokes = pokes.filter((p) => now - p < DOG.pokeWindowMs).concat(now);
      if (pokes.length < DOG.pokes) return;
      pokes = []; state = AWAY; setAwake(true); sfx("thud");
      walkTo(DOG.offX, 1, true, () => setTimeout(() => walkTo(DOG.x, -1, false, () => setTimeout(() => { state = ASLEEP; setAwake(false); }, DOG.sleepDelay)), DOG.awayMs));
    },
  });
  outsideUpdates.push((t) => {
    tail.rotation.z = state === ASLEEP ? DOG.tailRest : DOG.tailUp + Math.sin(t * 22) * DOG.wag;
    zPlane.position.y = 0.85 + Math.sin(t * 1.5) * 0.06;
    if (walk) {
      const ms = performance.now() - walk.t0;
      if (ms < 0) dog.position.y = DOG.y + Math.sin((1 + ms / DOG.startleMs) * Math.PI) * DOG.hop;   // startled: a hop before he runs
      else {
        const p = Math.min(1, ms / (DOG.walkSeconds * 1000)), eased = walk.leaving ? p * p : 1 - (1 - p) * (1 - p);   // speeds up leaving, slows arriving
        const stride = Math.floor(ms / DOG.strideMs) % runTex.length;
        body.material.map = runTex[stride]; dog.scale.x = walk.facing; tail.visible = false;
        dog.position.x = walk.from + (walk.to - walk.from) * eased; dog.position.y = DOG.y + (stride === 0 ? DOG.runBob : 0);
        if (p >= 1) { const then = walk.then; walk = null; dog.scale.x = 1; tail.visible = true; dog.position.y = DOG.y; body.material.map = awakeTex; then(); }
      }
    }
  });
}

// --- a rangoli on the ground before the door: chalk, painted in colour while you point at it; a new one each visit ---
const RANGOLI = { size: 3.2, z: 3.4 };
function rangoliPair() {
  const petals = [6, 8, 12][Math.floor(Math.random() * 3)];
  const palette = [["#ff5a3c", "#ffb347", "#ffd54a", "#c2185b"], ["#7fe0d0", "#ffb347", "#ff6b4a", "#8fc8ff"], ["#ff3b5c", "#ffd54a", "#7fb36a", "#c792ea"]][Math.floor(Math.random() * 3)];
  const seed = 1 + Math.floor(Math.random() * 1000);
  const draw = (painted) => {
    const S = 512, m = S / 2; const { c, g, rc } = sheet(S, S, null);
    let k = seed; const L = (o) => line({ seed: k++, ...o });
    const col = (i) => (painted ? palette[i % palette.length] : undefined);
    rc.circle(m, m, 480, L({ stroke: CHALK2, strokeWidth: 2, fill: painted ? "rgba(255,255,255,.04)" : undefined, fillStyle: "solid" }));
    for (let i = 0; i < petals; i++) { const a = (i / petals) * Math.PI * 2, x = m + Math.cos(a) * 160, y = m + Math.sin(a) * 160;
      g.save(); g.translate(x, y); g.rotate(a); rc.ellipse(0, 0, 130, 56, L({ fill: col(0), fillStyle: "solid", strokeWidth: 2.4 })); g.restore(); }
    for (let i = 0; i < petals; i++) { const a = ((i + 0.5) / petals) * Math.PI * 2;
      rc.polygon([[m + Math.cos(a) * 80, m + Math.sin(a) * 80], [m + Math.cos(a + 0.25) * 120, m + Math.sin(a + 0.25) * 120], [m + Math.cos(a) * 200, m + Math.sin(a) * 200], [m + Math.cos(a - 0.25) * 120, m + Math.sin(a - 0.25) * 120]], L({ fill: col(1), fillStyle: "solid", strokeWidth: 2 })); }
    rc.circle(m, m, 150, L({ fill: col(2), fillStyle: "solid", strokeWidth: 2.4 }));
    rc.circle(m, m, 70, L({ fill: col(3), fillStyle: "solid", strokeWidth: 2.2 }));
    g.fillStyle = painted ? palette[1] : CHALK2;
    for (let i = 0; i < petals * 3; i++) { const a = (i / (petals * 3)) * Math.PI * 2; g.beginPath(); g.arc(m + Math.cos(a) * 232, m + Math.sin(a) * 232, 5, 0, Math.PI * 2); g.fill(); }
    return c;
  };
  return { chalk: draw(false), painted: draw(true) };
}
{
  const pair = rangoliPair(), rangoli = new THREE.Mesh(new THREE.PlaneGeometry(RANGOLI.size, RANGOLI.size), paintMaterial(pair.chalk, pair.painted));
  rangoli.rotation.x = -Math.PI / 2; rangoli.position.set(0, 0.015, RANGOLI.z); corridor.add(rangoli);
  let target = 0; const u = rangoli.material.userData.uniforms.uPaint;
  rangoli.userData.onHover = (on) => { target = on ? 1 : 0; };
  rangoli.userData.onPick = () => { target = 1; sfx("chime"); };
  outsideProps.push(rangoli);
  outsideUpdates.push((t, dt) => {   // PAINT_SECONDS is defined further down; this runs only once the page is going
    const step = reduce ? 1 : dt / PAINT_SECONDS;
    u.value = target > u.value ? Math.min(target, u.value + step) : Math.max(target, u.value - step);
  });
}
{
  const { c, g, rc } = sheet(2048, 1024);
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(239,230,214,${Math.random() * .7})`; g.fillRect(Math.random() * 2048, Math.random() * 900, 2, 2); }
  outsideSky = plane(c, 80, 40); outsideSky.position.set(0, 14, -30); outsideSky.material.fog = false; corridor.add(outsideSky);
  const moon = plane(crescentPicture(), 2.2, 2.2, { transparent: true }); moon.material.fog = false;
  moon.position.set(10, -0.1, 24); outsideSky.add(moon);   // a child of the sky, so it goes with it
}
{
  const { c, rc } = sheet(1024, 1024, "#161118");
  // flagstones from the door (top edge of the picture) toward you, the path widening as it comes
  for (let y = 6; y < 520; y += 34) {
    const half = 52 + y * 0.18;
    for (let x = 512 - half; x < 512 + half - 20; x += 44 + ((y * 7) % 13)) {
      const w = 34 + ((x * 3 + y) % 14), h = 24 + ((x + y * 5) % 8);
      rc.polygon([[x + 4, y], [x + w, y + 3], [x + w - 2, y + h], [x + 2, y + h - 3]], line({ fill: "#211a24", fillStyle: "solid", stroke: "rgba(239,230,214,.45)", strokeWidth: 1.4 }));
    }
  }
  for (let i = 0; i < 120; i++) { const x = Math.random() * 1024, y = Math.random() * 1024; rc.line(x, y, x + 6, y - 16, line({ stroke: "rgba(127,179,106,.35)", strokeWidth: 1.4 })); }
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ map: tex(c) }));
  yard.rotation.x = -Math.PI / 2; yard.position.set(0, 0, 15); corridor.add(yard);
}

// The corridor is one segment (five doors) ending in a double door, "THE BEGINNING". It opens as you
// walk up, you pass through, it shuts behind you, and you are at the start of the corridor again:
// the segment is built SEGMENTS times in a row and the camera wraps back one segment as you walk.
const CW = 6, CH = 4.2, SEG = 54, WALL_TILE = SEG / 10, SEGMENTS = 3, CORRIDOR_LEN = SEG * SEGMENTS;
const IN_Z = -1.5;   // where you stand once inside the front door
{
  const floorTex = tex(floorPicture()); floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.y = SEGMENTS;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(CW, CORRIDOR_LEN), new THREE.MeshBasicMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.001, -CORRIDOR_LEN / 2); corridor.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(CW, CORRIDOR_LEN), new THREE.MeshBasicMaterial({ color: "#0d0b10" }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, CH, -CORRIDOR_LEN / 2); corridor.add(ceil);
  const wallTex = tex(wallPicture()); wallTex.wrapS = THREE.RepeatWrapping; wallTex.repeat.x = CORRIDOR_LEN / WALL_TILE;
  [-1, 1].forEach((side) => {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(CORRIDOR_LEN, CH), new THREE.MeshBasicMaterial({ map: wallTex }));
    w.position.set(side * CW / 2, CH / 2, -CORRIDOR_LEN / 2); w.rotation.y = -side * Math.PI / 2; corridor.add(w);
  });
}

const DOORS = [
  { id: "soulhunter", label: "SOUL HUNTER", side: -1, z: -9, wood: "#5a1410", trim: "#ff5a3c", deco: (g, rc, W, H, p) => {
      rc.arc(W / 2, 230, 220, 220, Math.PI * 1.05, Math.PI * 1.75, false, line({ stroke: p ? "#d8d8e0" : CHALK, strokeWidth: 5 }));
      rc.line(W / 2 + 20, 140, W / 2 - 90, 380, line({ stroke: p ? "#8a5a3a" : CHALK, strokeWidth: 5 }));
      g.fillStyle = p ? "#ff2a1a" : CHALK2; g.shadowColor = "#ff2a1a"; g.shadowBlur = p ? 24 : 0; g.fillRect(170, 610, 40, 14); g.fillRect(300, 610, 40, 14); g.shadowBlur = 0; } },
  { id: "workshop", label: "THE WORKSHOP", side: 1, z: -19, wood: "#6b4422", trim: "#d98b3a", deco: (g, rc, W, H, p) => {
      rc.line(150, 150, 360, 330, line({ strokeWidth: 6, stroke: p ? "#c9c9c9" : CHALK })); rc.rectangle(320, 300, 70, 50, line({ fill: p ? "#8a8a8a" : CHALK2, fillStyle: "solid" }));
      rc.circle(W / 2, 640, 150, line({ stroke: p ? "#e0a93c" : CHALK, strokeWidth: 4 })); rc.circle(W / 2, 640, 50, line({ stroke: p ? "#e0a93c" : CHALK })); } },
  { id: "studio", label: "THE STUDIO", side: -1, z: -29, wood: "#2e3f5c", trim: "#8fc8ff", deco: (g, rc, W, H, p) => {
      rc.rectangle(130, 160, 250, 160, line({ strokeWidth: 3, fill: p ? "#bfe3ff" : undefined, fillStyle: "solid" })); rc.line(110, 330, 400, 330, line({ strokeWidth: 3 }));
      if (p) diya(rc, g, W / 2, 680, 40); else rc.arc(W / 2, 680, 64, 36, 0, Math.PI, true, line()); } },
  { id: "letterbox", label: "LETTERBOX", side: 1, z: -39, wood: "#1f4a52", trim: "#7fe0d0", deco: (g, rc, W, H, p) => {
      rc.rectangle(140, 180, 230, 150, line({ strokeWidth: 3, fill: p ? "#f3ead8" : undefined, fillStyle: "solid", stroke: p ? "#6a4a2a" : CHALK }));
      rc.linearPath([[140, 180], [255, 260], [370, 180]], line({ strokeWidth: 3, stroke: p ? "#6a4a2a" : CHALK }));
      if (p) { g.fillStyle = "#c0392b"; g.beginPath(); g.arc(255, 262, 16, 0, 7); g.fill(); } } },
  { id: "locked", label: "NEXT GAME", side: -1, z: -49, wood: "#2a2430", trim: "#b9ad9c", deco: (g, rc, W, H, p) => {
      rc.circle(W / 2, 520, 120, line({ strokeWidth: 5 })); rc.rectangle(W / 2 - 80, 520, 160, 150, line({ fill: "#3a3140", fillStyle: "solid", strokeWidth: 4 }));
      g.font = '700 120px "Kalam"'; g.fillStyle = p ? FLAME : CHALK2; g.textAlign = "center"; g.fillText("?", W / 2, 260); } },
];
const clickables = [frontHit];
// sconces sit midway between doors; posters face a door across the corridor
const SCONCE_GLOW = 2.2;   // width of the lamp's light on the wall
const SCONCE_FLAME_OUT = 0.15;   // the flame stands off the wall by more than its own half-width, so the wall never cuts it
const SCONCE_Z = [-4, -14, -24, -34, -44], POSTERS = [["soul", 1, -9], ["soul", -1, -19], ["nights", 1, -29], ["nights", -1, -39]];
const doorPictures = DOORS.map((d) => ({ pair: doorPair(d), sign: signPicture(d.label) }));
const posterPictures = { soul: posterPicture("soul"), nights: posterPicture("nights") };
const DOOR_SWING = 1.75;   // radians; positive swings every door inward, away from you
// the end door: a doorway cut in the end wall, two chalk leaves that pull open toward you (so once
// you are through they are behind you). It stays chalk: fire-colour is for the doors you choose.
const END_DOOR = { w: 2.4, h: 3.2 }, END_OPEN_AT = 7, END_CLOSE_BEHIND = 1, END_SWING_SECONDS = 0.9;
const endWallPicture = (() => {
  const tile = wallPicture(), W = Math.round(tile.width * CW / WALL_TILE), H = tile.height;
  const { c, g, rc } = sheet(W, H, null);
  for (let x = 0; x < W; x += tile.width) g.drawImage(tile, x, 0);
  const hw = W * END_DOOR.w / CW, hh = H * END_DOOR.h / CH;
  g.save(); g.globalCompositeOperation = "destination-out"; g.fillRect((W - hw) / 2, H - hh, hw, hh); g.restore();
  rc.rectangle((W - hw) / 2, H - hh, hw, hh + 4, line({ strokeWidth: 3 }));
  // chalk doodles either side of the door: a studio's night on the left, its fuel on the right
  const left = (W - hw) / 2 - 150, right = (W + hw) / 2 + 150, mid = H * 0.5;
  [["one more level", mid - 120], ["it's 3 am", mid], ["one more level", mid + 120]].forEach(([label, y], k) => {
    rc.rectangle(left - 95, y - 30, 190, 60, line({ strokeWidth: 2 })); text(g, label, left, y, 26, k === 1 ? FLAME : CHALK, "center", 400);
    if (k < 2) rc.line(left, y + 32, left, y + 88, line({ strokeWidth: 2 }));
  });
  rc.rectangle(right - 40, mid - 40, 70, 80, line({ strokeWidth: 2.2 })); rc.arc(right + 30, mid, 34, 40, -Math.PI / 2, Math.PI / 2, false, line({ strokeWidth: 2.2 }));
  for (let k = 0; k < 3; k++) rc.curve([[right - 22 + k * 18, mid - 50], [right - 30 + k * 18, mid - 75], [right - 20 + k * 18, mid - 100]], line({ stroke: CHALK2, strokeWidth: 1.6 }));
  text(g, "chai", right - 5, mid + 70, 26, CHALK2, "center", 400);
  return c;
})();
const endSign = signPicture("THE BEGINNING");
// the end door: a loop drawn across both leaves, so opening it splits the loop in two
const endTheme = { deco: (g, rc, W, H) => {
  const cx = W / 2, cy = 420, a = 170, pts = [];
  for (let k = 0; k <= 64; k++) { const t = (k / 64) * Math.PI * 2, d = 1 + Math.sin(t) ** 2; pts.push([cx + a * Math.cos(t) / d, cy + a * Math.sin(t) * Math.cos(t) / d]); }
  rc.curve(pts, line({ strokeWidth: 9 }));
  rc.line(W / 2, 24, W / 2, H - 24, line({ stroke: CHALK2, strokeWidth: 2 })); } };
const endChalk = doorPair(endTheme).chalk;
// the welcome at the start of every segment, so the open end door shows you the beginning.
// Every letter, word and doodle is its own piece. As you walk up they scatter outward from the
// middle, each its own way and at its own depth, and drift off past the walls, floor and ceiling;
// walking back gathers them again. The layout is drawn in a 1600x500 frame, centred on WELCOME.y.
const WELCOME = { w: 4.6, y: 1.8, ahead: 4.2, gatheredAt: 4.1, scatteredAt: 0.6, spread: 1.6, push: 2.6, tilt: 0.5, bob: 0.025, bobSpeed: 1.1, depthJitter: 0.18, liftJitter: 0.35 };
const WELCOME_FRAME = { w: 1600, h: 500 }, WELCOME_PX = WELCOME.w / WELCOME_FRAME.w;   // world units per layout pixel
const DOODLE = { size: 140, spread: 1.4 };   // doodles fly a little farther than the letters, so the layers part
const welcomeParts = (() => {
  const parts = [], measure = sheet(1, 1, null).g;
  // fixed per-piece wobble (no Math.random, so every segment's copy matches and the loop never shows)
  const jitter = (k, mod) => ((parts.length * k) % mod) / (mod - 1) * 2 - 1;   // -1..1
  const add = (c, cx, cy, extra = {}) => parts.push({ canvas: c, cx, cy, spread: 1, phase: parts.length * 1.7, tilt: jitter(37, 7),
    depth: jitter(53, 5) * WELCOME.depthJitter, lift: jitter(29, 9) * WELCOME.liftJitter, ...extra });
  function words(str, size, cy, color, weight, byLetter) {
    measure.font = `${weight} ${size}px "Kalam"`;
    const pieces = byLetter ? [...str] : str.split(/( )/);
    let x = WELCOME_FRAME.w / 2 - measure.measureText(str).width / 2;
    pieces.forEach((piece) => {
      const pw = measure.measureText(piece).width;
      if (piece.trim()) { const { c, g } = sheet(Math.ceil(pw + size * 0.5), Math.ceil(size * 1.5), null); text(g, piece, c.width / 2, c.height / 2, size, color, "center", weight); add(c, x + pw / 2, cy); }
      x += pw;
    });
  }
  { const { c, g } = sheet(160, 160, null); om(g, 80, 80, 90); add(c, WELCOME_FRAME.w / 2, 70); }
  words("NIMRITA GAMES", 170, 230, CHALK, 700, true);
  words("a one-person game studio", 64, 400, CHALK2, 400, false);
  // chalk doodles around the title, at their own depths: things from a late night of making games
  const doodle = (draw, cx, cy, depth) => { const { c, g, rc } = sheet(DOODLE.size, DOODLE.size, null); draw(rc, g, DOODLE.size / 2); add(c, cx, cy, { depth, spread: DOODLE.spread }); };
  const star = (rc, g, m) => { for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; rc.line(m - Math.cos(a) * 24, m - Math.sin(a) * 24, m + Math.cos(a) * 24, m + Math.sin(a) * 24, line({ strokeWidth: 3 })); } };
  const ring = (rc, g, m) => rc.circle(m, m, 34, line({ strokeWidth: 3.4 }));
  const dots = (rc, g, m) => { g.fillStyle = CHALK2; [[-50, -10], [-25, 4], [0, 12], [25, 8], [50, -2]].forEach(([dx, dy]) => { g.beginPath(); g.arc(m + dx, m + dy, 6, 0, Math.PI * 2); g.fill(); }); };
  const chai = (rc, g, m) => { rc.rectangle(m - 22, m - 10, 40, 46, line({ strokeWidth: 2.6 })); rc.arc(m + 18, m + 12, 22, 24, -Math.PI / 2, Math.PI / 2, false, line({ strokeWidth: 2.4 }));
    for (let k = 0; k < 3; k++) rc.curve([[m - 12 + k * 12, m - 16], [m - 18 + k * 12, m - 30], [m - 8 + k * 12, m - 44]], line({ stroke: CHALK2, strokeWidth: 1.6 })); };
  const lamp = (rc, g, m) => diya(rc, g, m, m + 16, 16);
  const kite = (rc, g, m) => { rc.polygon([[m, m - 40], [m + 28, m - 6], [m, m + 28], [m - 28, m - 6]], line({ strokeWidth: 2.6 })); rc.line(m, m - 40, m, m + 28, line({ stroke: CHALK2, strokeWidth: 1.4 }));
    rc.curve([[m, m + 28], [m - 14, m + 44], [m + 10, m + 56], [m - 6, m + 68]], line({ stroke: CHALK2, strokeWidth: 1.6 })); };
  const moon = (rc, g, m) => { g.fillStyle = CHALK; g.beginPath(); g.arc(m, m, 26, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(m + 13, m - 8, 24, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = "source-over"; };
  doodle(star, 250, 90, 0.3); doodle(ring, 330, 150, -0.2); doodle(kite, 150, 300, 0.5); doodle(dots, 360, 360, -0.3); doodle(star, 520, -20, -0.4);
  doodle(lamp, 1330, 80, 0.35); doodle(chai, 1460, 190, -0.25); doodle(star, 1250, 360, 0.2); doodle(dots, 1440, 330, 0.45); doodle(moon, 1120, -30, -0.35); doodle(ring, 1520, 60, 0.15);
  return parts;
})();
// chalk scribbles on the corridor walls: [side, z, height, words], placed clear of doors, lamps and posters,
// and none in the last stretch, where you stand looking at the end wall (it has its own scribbles)
const WALL_JOKES = [
  [-1, -5.5, 1.3, "build failed? chai pee lo"],
  [1, -13.2, 1.25, "works on my phone"],
  [-1, -24.5, 1.25, "bug nahi, feature hai"],
  [1, -34, 3.55, "save karna mat bhoolna"],
];
const JOKE = { h: 0.34, size: 64, tilt: 0.04 };
const jokePictures = WALL_JOKES.map(([, , , words], k) => {
  const measure = sheet(1, 1, null).g; measure.font = `700 ${JOKE.size}px "Kalam"`;
  const w = Math.ceil(measure.measureText(words).width) + 40, { c, g, rc } = sheet(w, JOKE.size + 40, null);
  text(g, words, w / 2, JOKE.size / 2 + 10, JOKE.size, "rgba(239,230,214,.78)");
  rc.line(14, JOKE.size + 22, w - 14, JOKE.size + 26, line({ stroke: "rgba(239,230,214,.4)", strokeWidth: 2, seed: k + 1 }));
  return c;
});
const welcomes = [];
const endDoors = [];
const sconces = [];
function buildSegment(offsetZ) {
  DOORS.forEach((d, k) => {
    const { pair, sign } = doorPictures[k], z = d.z + offsetZ;
    const hinge = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.65), paintMaterial(pair.chalk, pair.painted));
    mesh.position.set(0.75, 1.33, 0);
    const light = portalDoor(mesh, 1.5, 2.65);
    hinge.add(mesh);
    const s = plane(sign, 1.9, 0.55, { transparent: true }), hit = hitTarget(2.3, 3.7, mesh);
    const x = d.side * (CW / 2 - 0.02), facing = -d.side * Math.PI / 2;
    hinge.position.set(x, 0, z - d.side * 0.75); hinge.rotation.y = facing;
    s.position.set(x - d.side * 0.01, 3.25, z); s.rotation.y = facing;
    light.position.set(d.side * (CW / 2 - 0.01), 1.33, z); light.rotation.y = facing;
    hit.position.set(d.side * (CW / 2 - 0.05), 1.85, z); hit.rotation.y = facing;
    Object.assign(mesh.userData, { id: d.id, hinge, side: d.side, z });
    corridor.add(hinge, s, light, hit); clickables.push(hit);
  });
  SCONCE_Z.forEach((z, k) => [-1, 1].forEach((side) => {
    const glow = wallGlow("rgba(255,170,80,0.9)", SCONCE_GLOW); glow.position.set(side * (CW / 2 - 0.03), 2.6, z + offsetZ); glow.rotation.y = -side * Math.PI / 2;
    glow.userData.phase = k * 2 + (side > 0 ? 1 : 0);   // same flicker in every copy, so the wrap never shows
    corridor.add(glow); sconces.push(glow);
    const flame = glowSprite("rgba(255,230,180,1)", 0.25); flame.position.set(side * (CW / 2 - SCONCE_FLAME_OUT), 2.6, z + offsetZ); corridor.add(flame);
  }));
  WALL_JOKES.forEach(([side, z, y], k) => {
    const pic = jokePictures[k], joke = plane(pic, JOKE.h * pic.width / pic.height, JOKE.h, { transparent: true });
    joke.position.set(side * (CW / 2 - 0.02), y, z + offsetZ); joke.rotation.set(0, -side * Math.PI / 2, (k % 2 ? 1 : -1) * JOKE.tilt); corridor.add(joke);
  });
  POSTERS.forEach(([kind, side, z]) => {
    const p = plane(posterPictures[kind], 1.15, 1.0, { transparent: true });
    p.position.set(side * (CW / 2 - 0.03), 2.1, z + offsetZ); p.rotation.y = -side * Math.PI / 2; corridor.add(p);
  });
  const endZ = offsetZ - SEG;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), new THREE.MeshBasicMaterial({ map: tex(endWallPicture), alphaTest: 0.5 }));
  wall.position.set(0, CH / 2, endZ); corridor.add(wall);
  const sign = plane(endSign, 2.2, 0.62, { transparent: true }); sign.position.set(0, END_DOOR.h + 0.45, endZ + 0.03); corridor.add(sign);
  const leaves = [-1, 1].map((side) => {   // side -1 is the left leaf, hinged on the left jamb
    const geo = new THREE.PlaneGeometry(END_DOOR.w / 2, END_DOOR.h), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (side < 0 ? 0 : 0.5) + uv.getX(i) * 0.5);   // each leaf shows its half of the door
    const leaf = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex(endChalk), side: THREE.DoubleSide, transparent: true })); leaf.position.set(-side * END_DOOR.w / 4, END_DOOR.h / 2, 0);
    const hinge = new THREE.Group(); hinge.position.set(side * END_DOOR.w / 2, 0, endZ + 0.01); hinge.add(leaf); corridor.add(hinge);
    return { hinge, side };
  });
  endDoors.push({ z: endZ, leaves, open: 0, target: 0 });
  const welcomeZ = offsetZ + IN_Z - WELCOME.ahead;
  const pieces = welcomeParts.map((part) => {
    const mesh = plane(part.canvas, part.canvas.width * WELCOME_PX, part.canvas.height * WELCOME_PX, { transparent: true });
    mesh.material.depthWrite = false; mesh.renderOrder = ORDER_WELCOME;   // clear margins must not hide the door portals behind
    const home = new THREE.Vector3((part.cx - WELCOME_FRAME.w / 2) * WELCOME_PX, WELCOME.y - (part.cy - WELCOME_FRAME.h / 2) * WELCOME_PX, welcomeZ);
    const away = new THREE.Vector3(home.x, home.y - WELCOME.y, 0);   // outward from the middle of the title
    away.multiplyScalar(WELCOME.spread * part.spread).addScaledVector(away.clone().normalize(), WELCOME.push * part.spread);
    away.y += part.lift; away.z = part.depth;   // each piece rises or sinks, and comes nearer or falls back, on its own way out
    mesh.position.copy(home); corridor.add(mesh);
    return { mesh, home, away, part };
  });
  welcomes.push({ z: welcomeZ, pieces });
}
for (let k = 0; k < SEGMENTS; k++) buildSegment(-k * SEG);
// The end door opens as you come up to it and, out of sight, shuts once you are through.
function scatterWelcomes(t) {
  welcomes.forEach(({ z, pieces }) => {
    const open = ease(1 - THREE.MathUtils.clamp((camera.position.z - z - WELCOME.scatteredAt) / (WELCOME.gatheredAt - WELCOME.scatteredAt), 0, 1));
    pieces.forEach(({ mesh, home, away, part }) => {
      mesh.visible = entered;   // it is drawn after the doors, so from outside it would show through the shut front door
      mesh.position.copy(home).addScaledVector(away, open);
      if (!reduce) mesh.position.y += Math.sin(t * WELCOME.bobSpeed + part.phase) * WELCOME.bob;   // everything floats a little, always
      mesh.rotation.z = part.tilt * WELCOME.tilt * open;
    });
  });
}
function stepEndDoors(dt) {
  endDoors.forEach((door) => {
    const ahead = camera.position.z - door.z, target = ahead < END_OPEN_AT && ahead > -END_CLOSE_BEHIND ? 1 : 0;
    if (target !== door.target) { door.target = target; if (target && active === "corridor" && entered) sfx("creak"); }
    const step = reduce ? 1 : dt / END_SWING_SECONDS;
    door.open = target > door.open ? Math.min(1, door.open + step) : Math.max(0, door.open - step);
    const swing = ease(door.open);
    door.leaves.forEach(({ hinge, side }) => { hinge.rotation.y = side * swing * DOOR_SWING; });
  });
}
[-1, 1].forEach((side) => {
  const glow = glowSprite("rgba(255,170,80,0.9)", 2.2);
  glow.position.set(side * 400 * px, (fac.door.H - 260) * -px + FH + 0.15, 0.1); glow.userData.phase = side; corridor.add(glow); sconces.push(glow);
});


// ===================== shared pieces for worlds =====================
// Drifting points (souls, chalk dust, embers): they rise through a box and wrap around.
function motes({ count, box, speed, size, inner, outer, sway = 0.004 }) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(count * 3), spd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * box.x; pos[i * 3 + 1] = box.y0 + Math.random() * (box.y1 - box.y0);
    pos[i * 3 + 2] = box.z0 + Math.random() * (box.z1 - box.z0); spd[i] = speed[0] + Math.random() * (speed[1] - speed[0]);
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dot = document.createElement("canvas"); dot.width = dot.height = 64; const dg = dot.getContext("2d");
  const grd = dg.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, "rgba(255,245,235,1)"); grd.addColorStop(0.3, inner); grd.addColorStop(1, outer);
  dg.fillStyle = grd; dg.fillRect(0, 0, 64, 64);
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  return {
    points,
    update(t, dt) {
      const p = geo.attributes.position.array, rate = reduce ? 0.2 : 1;
      for (let i = 0; i < count; i++) {
        p[i * 3 + 1] += spd[i] * dt * rate; p[i * 3] += Math.sin(t + i) * sway * rate;
        if (p[i * 3 + 1] > box.y1) p[i * 3 + 1] = box.y0;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
function starsPicture() {
  const { c, g, rc } = sheet(2048, 1024, null);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(239,230,214,${0.2 + Math.random() * 0.6})`; g.fillRect(Math.random() * 2048, Math.random() * 1024, 2, 2); }
  for (let i = 0; i < 14; i++) { const x = Math.random() * 2048, y = Math.random() * 900, r = 6 + Math.random() * 8;
    rc.line(x - r, y, x + r, y, line({ strokeWidth: 1.4, roughness: 0.6 })); rc.line(x, y - r, x, y + r, line({ strokeWidth: 1.4, roughness: 0.6 })); }
  return c;
}
function moonPicture() { const { c, rc } = sheet(512, 512, null); rc.circle(256, 256, 420, line({ fill: CHALK, fillStyle: "zigzag", hachureGap: 7, strokeWidth: 3 })); return c; }
function skyBackdrop(scene, w, h, y, z) { const sky = plane(starsPicture(), w, h, { transparent: true }); sky.position.set(0, y, z); sky.material.fog = false; scene.add(sky); return sky; }

// ===================== the worlds behind the doors =====================
// Each world is built the first time you open its door (under the burn), not at page load.
const worldMakers = {};
const worlds = {};
function world(id) {
  if (!worlds[id]) { worlds[id] = worldMakers[id](); renderer.compile(worlds[id].scene, camera); }
  return worlds[id];
}

// --- Soul Hunter: a chalk graveyard where only the souls burn red ---
worldMakers.soulhunter = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color("#0e0b12"); s.fog = new THREE.Fog("#0e0b12", 10, 60);
  const { c: gc, rc: grc } = sheet(1024, 1024, "#120e15");
  for (let i = 0; i < 400; i++) { const x = Math.random() * 1024, y = Math.random() * 1024; grc.line(x, y, x + 8, y - 18, line({ stroke: "rgba(239,230,214,.2)", strokeWidth: 1.2 })); }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshBasicMaterial({ map: tex(gc) }));
  ground.material.map.wrapS = ground.material.map.wrapT = THREE.RepeatWrapping; ground.material.map.repeat.set(6, 6);
  ground.rotation.x = -Math.PI / 2; s.add(ground);
  const stone = (() => { const { c, rc, g } = sheet(256, 320, null);
    rc.path("M40 310 L40 120 Q40 30 128 30 Q216 30 216 120 L216 310 Z", line({ fill: "#1d171f", fillStyle: "solid", strokeWidth: 3 }));
    rc.line(128, 90, 128, 200, line({ strokeWidth: 3 })); rc.line(90, 130, 166, 130, line({ strokeWidth: 3 })); return c; })();
  const tree = (() => { const { c, rc } = sheet(400, 600, null);
    rc.line(200, 600, 200, 220, line({ strokeWidth: 6 }));
    for (let i = 0; i < 7; i++) { const y = 260 + i * 45, d = (i % 2 ? 1 : -1); rc.curve([[200, y], [200 + d * 70, y - 60], [200 + d * (110 + i * 10), y - 140]], line({ strokeWidth: 3 })); }
    return c; })();
  for (let i = 0; i < 60; i++) {
    const sp = sprite(stone, 1.1, 1.4), r = 4 + Math.random() * 26, a = Math.random() * Math.PI * 2;
    sp.position.set(Math.cos(a) * r, 0.7, Math.sin(a) * r - 10); sp.material.rotation = (Math.random() - 0.5) * 0.25; s.add(sp);
  }
  // trees stay clear of the camera's walk (x = 0, z from CAM_START_Z to CAM_END_Z), or one fills the screen
  const CAM_START_Z = 8, CAM_END_Z = 2, TREE_CLEARANCE = 6;
  for (let i = 0; i < 12; i++) {
    const sp = sprite(tree, 4, 6); let x, z;
    do { const r = 10 + Math.random() * 30, a = Math.random() * Math.PI * 2; x = Math.cos(a) * r; z = Math.sin(a) * r - 14; }
    while (Math.hypot(x, Math.max(0, z - CAM_START_Z, CAM_END_Z - z)) < TREE_CLEARANCE);
    sp.position.set(x, 3, z); s.add(sp);
  }
  const moon = sprite(moonPicture(), 9, 9); moon.position.set(-14, 16, -50); s.add(moon);
  // the souls: the only colour in this world
  const souls = motes({ count: small ? 260 : 600, box: { x: 50, y0: 0, y1: 18, z0: -41, z1: 4 }, speed: [0.4, 1.6], size: 0.45, inner: "rgba(255,80,50,.9)", outer: "rgba(255,40,20,0)" });
  s.add(souls.points);
  return {
    scene: s, hud: "hud-soulhunter",
    enter() { camera.position.set(0, 2.2, CAM_START_Z); },
    update(t, dt) {
      souls.update(t, dt);
      camera.position.z = CAM_START_Z - (reduce ? 0 : Math.min(t * 0.25, CAM_START_Z - CAM_END_Z));
      camera.position.x = mouse.x * 1.2; camera.position.y = 2.2 - mouse.y * 0.5;
      camera.lookAt(mouse.x * 3, 2.4, camera.position.z - 12);
    },
  };
};

// --- Letterbox: a ghat at night, floating diyas on dark water, a paper boat carries your letter ---
worldMakers.letterbox = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color("#0c0d14"); s.fog = new THREE.Fog("#0c0d14", 12, 70);
  const { c: wc, rc: wrc } = sheet(1024, 1024, "#0e1118");
  for (let i = 0; i < 160; i++) { const x = Math.random() * 1024, y = Math.random() * 1024, w = 30 + Math.random() * 70; wrc.curve([[x, y], [x + w / 2, y - 6], [x + w, y]], line({ stroke: "rgba(239,230,214,.25)", strokeWidth: 1.4 })); }
  const waterTex = tex(wc); waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping; waterTex.repeat.set(8, 8);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ map: waterTex }));
  water.rotation.x = -Math.PI / 2; s.add(water);
  // ghat steps under your feet, going down to the water; the lowest step is nearest the water
  const STEP_COUNT = 5, STEP_RISE = 0.2, STEP_RUN = 1.2, STEP_WIDTH = 40, STEP_FRONT_Z = 3.4, TOP_STEP_RUN = 6;
  const stepTex = (() => { const { c, rc } = sheet(1024, 128, "#1b1720");
    rc.line(0, 6, 1024, 6, line({ stroke: "rgba(239,230,214,.75)", strokeWidth: 3 }));
    for (let i = 0; i < 9; i++) { const x = 60 + i * 110 + Math.random() * 30; rc.line(x, 20, x + 8, 120, line({ stroke: "rgba(239,230,214,.14)", strokeWidth: 1.2 })); }
    return tex(c); })();
  for (let i = 0; i < STEP_COUNT; i++) {
    const top = (i + 1) * STEP_RISE - 0.1, run = i === STEP_COUNT - 1 ? TOP_STEP_RUN : STEP_RUN, z = STEP_FRONT_Z + i * STEP_RUN;
    const tread = new THREE.Mesh(new THREE.PlaneGeometry(STEP_WIDTH, run), new THREE.MeshBasicMaterial({ map: stepTex }));
    tread.rotation.x = -Math.PI / 2; tread.position.set(0, top, z + run / 2); s.add(tread);
  }
  // temples and ghats on the far bank, in chalk, with a few lamps in the windows
  const { c: bc, g: bg, rc: brc } = sheet(2048, 512, null);
  const bankLine = (o) => line({ fill: "#1a1622", fillStyle: "solid", stroke: "rgba(239,230,214,.7)", ...o });
  for (let i = 0; i < 9; i++) {   // a shikhara: a plinth, then a curved tower with an amalaka and a flag
    const x = 60 + i * 225 + (i % 2) * 20, w = 150, h = 90 + (i % 3) * 30, top = 512 - h, tower = 170 + (i % 3) * 60, cx = x + w / 2;
    brc.rectangle(x, top, w, h, bankLine());
    brc.path(`M${x + 12} ${top} C${x + 8} ${top - tower * 0.6} ${cx - 22} ${top - tower} ${cx} ${top - tower} C${cx + 22} ${top - tower} ${x + w - 8} ${top - tower * 0.6} ${x + w - 12} ${top} Z`, bankLine());
    for (let k = 1; k < 4; k++) brc.line(x + 12 + k * 6, top - k * tower * 0.22, x + w - 12 - k * 6, top - k * tower * 0.22, line({ stroke: "rgba(239,230,214,.35)", strokeWidth: 1.4 }));
    brc.ellipse(cx, top - tower - 8, 30, 14, bankLine());
    brc.line(cx, top - tower - 14, cx, top - tower - 60, line({ stroke: "rgba(239,230,214,.7)" }));
    brc.polygon([[cx, top - tower - 60], [cx + 34, top - tower - 50], [cx, top - tower - 40]], line({ stroke: "rgba(239,230,214,.7)" }));
    bg.save(); bg.shadowColor = FLAME; bg.shadowBlur = 14; bg.fillStyle = FLAME;
    bg.fillRect(cx - 12, top + h * 0.35, 24, h * 0.45); bg.restore();
  }
  const bank = sprite(bc, 96, 24); bank.material.fog = false; bank.position.set(0, 10.5, -58); s.add(bank);
  // floating diyas: the only colour here
  const leaf = (() => { const { c, rc, g } = sheet(128, 96, null); rc.ellipse(64, 64, 110, 40, line({ fill: "#2c3a24", fillStyle: "solid", stroke: "rgba(239,230,214,.7)" })); diya(rc, g, 64, 58, 12); return c; })();
  const lamps = [];
  for (let i = 0; i < (small ? 22 : 40); i++) {
    const g = new THREE.Group(); const sp = sprite(leaf, 0.9, 0.68); g.add(sp);
    const glow = glowSprite("rgba(255,170,80,.85)", 1.6); glow.position.y = 0.15; g.add(glow);
    g.userData = { x: (Math.random() - 0.5) * 40, z: -Math.random() * 50 + 2, ph: Math.random() * 6, v: 0.15 + Math.random() * 0.25 };
    s.add(g); lamps.push(g);
  }
  // the paper boat with your letter, close to you
  const boatC = (() => { const { c, rc, g } = sheet(300, 220, null);
    rc.polygon([[20, 130], [280, 130], [220, 200], [80, 200]], line({ fill: "#efe6d6", fillStyle: "solid", stroke: "#6a5a4a", strokeWidth: 3 }));
    rc.polygon([[150, 20], [150, 130], [70, 130]], line({ fill: "#f7f1e4", fillStyle: "solid", stroke: "#6a5a4a" }));
    rc.polygon([[150, 40], [150, 130], [225, 130]], line({ fill: "#e9dfcb", fillStyle: "solid", stroke: "#6a5a4a" }));
    g.fillStyle = "#c0392b"; g.beginPath(); g.arc(150, 165, 14, 0, 7); g.fill(); return c; })();
  const boat = sprite(boatC, 1.8, 1.3); boat.position.set(0.6, 0.55, 2.2); boat.userData.onPick = () => { location.href = "mailto:kamshu@nimritagames.com"; }; s.add(boat);
  return {
    scene: s, hud: "hud-letterbox", clickables: [boat],
    enter() { camera.position.set(0, 2.4, 9.5); },
    update(t) {
      waterTex.offset.y = -t * 0.01; waterTex.offset.x = Math.sin(t * 0.2) * 0.02;
      lamps.forEach((g) => { const u = g.userData; g.position.set(u.x + Math.sin(t * 0.2 + u.ph) * 1.2, 0.2 + Math.sin(t * 1.3 + u.ph) * 0.06, u.z + ((t * u.v) % 50)); if (g.position.z > STEP_FRONT_Z - 0.4) u.z -= 50; });
      boat.position.y = 0.55 + Math.sin(t * 1.6) * 0.05; boat.material.rotation = Math.sin(t * 1.2) * 0.05;
      camera.position.x = mouse.x * 1.4; camera.position.y = 2.4 - mouse.y * 0.6;
      camera.lookAt(mouse.x * 4, 0.2, -12);
    },
  };
};

// --- Workshop: chalk islands floating in a night sky; the two tools glow, and take you to them ---
function islandPicture() {
  const W = 512, H = 420; const { c, rc } = sheet(W, H, null);
  rc.polygon([[40, 112], [472, 112], [380, 230], [320, 330], [262, 405], [205, 320], [140, 225]], line({ fill: "#1a1620", fillStyle: "solid", strokeWidth: 2.6 }));
  for (let i = 0; i < 7; i++) { const x = 120 + i * 45; rc.line(x, 130 + (i % 3) * 18, x + 14, 200 + (i % 2) * 40, line({ stroke: "rgba(239,230,214,.3)", strokeWidth: 1.4 })); }
  for (let i = 0; i < 4; i++) { const x = 150 + i * 70; rc.curve([[x, 200], [x - 10, 260], [x + 6, 300 + i * 12]], line({ stroke: "rgba(127,179,106,.5)", strokeWidth: 1.6 })); }
  rc.ellipse(256, 112, 440, 70, line({ fill: "#221d2b", fillStyle: "solid", strokeWidth: 2.6 }));
  for (let i = 0; i < 22; i++) { const x = 60 + i * 18 + Math.random() * 8; rc.line(x, 95 + Math.random() * 10, x + 4, 82 + Math.random() * 8, line({ stroke: "rgba(127,179,106,.7)", strokeWidth: 1.4 })); }
  return c;
}
function toolPicture(kind) {
  const { c, rc } = sheet(256, 256, null), st = line({ strokeWidth: 3 });
  if (kind === "anvil") { rc.polygon([[40, 90], [216, 90], [190, 130], [150, 140], [160, 200], [96, 200], [106, 140], [60, 130]], line({ fill: "#2a2430", fillStyle: "solid", strokeWidth: 3 })); rc.rectangle(70, 200, 116, 30, st); }
  if (kind === "gear") { rc.circle(128, 128, 150, st); rc.circle(128, 128, 50, st); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; rc.line(128 + Math.cos(a) * 75, 128 + Math.sin(a) * 75, 128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100, line({ strokeWidth: 6 })); } }
  if (kind === "hammer") { rc.line(70, 220, 160, 70, line({ strokeWidth: 7 })); rc.polygon([[120, 40], [210, 80], [190, 120], [100, 80]], line({ fill: "#2a2430", fillStyle: "solid", strokeWidth: 3 })); }
  if (kind === "wrench") { rc.line(60, 200, 170, 90, line({ strokeWidth: 9 })); rc.arc(185, 75, 70, 70, Math.PI * 0.75, Math.PI * 2.25, false, st); }
  return c;
}
function flowuiPicture() {   // FlowUI: screens joined by paths, in fire colour
  const { c, g, rc } = sheet(400, 330, null);
  g.save(); g.shadowColor = FLAME; g.shadowBlur = 18;
  const box = (x, y, w, h) => rc.rectangle(x, y, w, h, line({ fill: "#3a1c10", fillStyle: "solid", stroke: FLAME, strokeWidth: 3.5 }));
  box(30, 40, 120, 80); box(250, 30, 120, 80); box(140, 190, 130, 90);
  rc.curve([[150, 80], [200, 60], [250, 70]], line({ stroke: OM, strokeWidth: 3 }));
  rc.curve([[90, 120], [110, 190], [140, 230]], line({ stroke: OM, strokeWidth: 3 }));
  rc.curve([[310, 110], [300, 170], [270, 230]], line({ stroke: OM, strokeWidth: 3 }));
  g.restore();
  for (const [x, y] of [[45, 60], [265, 50], [155, 210]]) for (let k = 0; k < 3; k++) rc.line(x, y + k * 16, x + 70 - k * 15, y + k * 16, line({ stroke: "#ffd9a0", strokeWidth: 2 }));
  return c;
}
function runnerPicture() {   // the Infinite Runner guide: an open book with three lanes running off into the distance
  const { c, g, rc } = sheet(400, 330, null);
  g.save(); g.shadowColor = FLAME; g.shadowBlur = 18;
  rc.polygon([[20, 230], [200, 260], [380, 230], [380, 300], [200, 320], [20, 300]], line({ fill: "#3a1c10", fillStyle: "solid", stroke: FLAME, strokeWidth: 3.5 }));
  rc.line(200, 260, 200, 320, line({ stroke: FLAME, strokeWidth: 3 }));
  rc.polygon([[110, 245], [290, 245], [215, 40], [185, 40]], line({ fill: "#4a2412", fillStyle: "solid", stroke: OM, strokeWidth: 3 }));
  g.restore();
  rc.line(170, 245, 196, 40, line({ stroke: "#ffd9a0", strokeWidth: 2 })); rc.line(230, 245, 204, 40, line({ stroke: "#ffd9a0", strokeWidth: 2 }));
  for (let i = 0; i < 4; i++) { g.fillStyle = "#ffcf6a"; g.beginPath(); g.arc(200 + (i % 2 ? 14 : -14) * (1 - i * 0.2), 210 - i * 42, 9 - i * 1.6, 0, 7); g.fill(); }
  return c;
}
worldMakers.workshop = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color("#0b0a12"); s.fog = new THREE.Fog("#0b0a12", 14, 60);
  skyBackdrop(s, 120, 60, 6, -45);
  const moon = sprite(moonPicture(), 6, 6); moon.position.set(17, 15, -40); s.add(moon);
  const islandArt = islandPicture(), tools = { anvil: toolPicture("anvil"), gear: toolPicture("gear"), hammer: toolPicture("hammer"), wrench: toolPicture("wrench") };
  const islands = [];
  // [x, y, z, width, things on top]; the island's top sits ISLAND_TOP of its height above its centre
  const ISLAND_TOP = 0.24;
  function island(x, y, z, w, things = []) {
    const grp = new THREE.Group(), h = w * 420 / 512;
    grp.add(sprite(islandArt, w, h));
    things.forEach(([obj, dx, size]) => { obj.position.set(dx, h * ISLAND_TOP + size / 2 - 0.05, 0.05); grp.add(obj); });
    grp.position.set(x, y, z); grp.userData = { y, ph: Math.random() * 6 }; s.add(grp); islands.push(grp); return grp;
  }
  const hero = (picture, href, label) => {
    const grp = new THREE.Group(), art = sprite(picture, 2.4, 2);
    art.userData.onPick = () => { location.href = href; }; grp.add(glowSprite("rgba(255,150,60,.55)", 4.5), art);
    const sign = sprite(signPicture(label), 2.2, 0.64); sign.position.y = -1.45; grp.add(sign);
    grp.userData.art = art; return grp;
  };
  const flow = hero(flowuiPicture(), "/flowui/", "FlowUI"), runner = hero(runnerPicture(), "/infinite-runner/", "RUNNER GUIDE");
  const left = island(-4.2, 0.2, -3, 4.6, [[flow, 0, 2]]);
  const right = island(4.4, 0.8, -5, 4.6, [[runner, 0, 2]]);
  const middle = island(0, -2.6, -9, 7, [[sprite(tools.anvil, 1.6, 1.6), -1.6, 1.6], [sprite(tools.gear, 1.8, 1.8), 1.4, 1.8]]);
  // rope bridges, sagging between island edges; they follow the islands as they bob
  const BRIDGE_POINTS = 16, BRIDGE_SAG = 0.7;
  const bridges = [[left, 2.0, middle, -3.0], [middle, 3.0, right, -2.0]].map(([a, ax, b, bx]) => {
    const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: BRIDGE_POINTS }, () => new THREE.Vector3()));
    const ropes = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: CHALK, transparent: true, opacity: 0.55 })); s.add(ropes);
    return { a, ax, b, bx, geo };
  });
  const topOf = (grp, dx, out) => out.set(grp.position.x + dx, grp.position.y + grp.children[0].scale.y * ISLAND_TOP, grp.position.z);
  const pa = new THREE.Vector3(), pb = new THREE.Vector3();
  island(-9, 3.5, -16, 4, [[sprite(tools.hammer, 1.5, 1.5), 0.3, 1.5]]);
  island(9, 4.2, -18, 3.6, [[sprite(tools.wrench, 1.4, 1.4), 0, 1.4]]);
  island(-2, 6, -24, 3, []); island(13, -1, -22, 3.4, []); island(-14, -2, -20, 3.2, []);
  const dust = motes({ count: small ? 120 : 260, box: { x: 40, y0: -6, y1: 14, z0: -30, z1: 4 }, speed: [0.1, 0.35], size: 0.12, inner: "rgba(239,230,214,.8)", outer: "rgba(239,230,214,0)" });
  s.add(dust.points);
  return {
    scene: s, hud: "hud-workshop", clickables: [flow.userData.art, runner.userData.art],
    enter() { camera.position.set(0, 1.5, 7); },
    update(t, dt) {
      dust.update(t, dt);
      if (!reduce) islands.forEach((grp) => { grp.position.y = grp.userData.y + Math.sin(t * 0.6 + grp.userData.ph) * 0.18; });
      bridges.forEach(({ a, ax, b, bx, geo }) => {
        topOf(a, ax, pa); topOf(b, bx, pb); const pos = geo.attributes.position;
        for (let i = 0; i < BRIDGE_POINTS; i++) { const k = i / (BRIDGE_POINTS - 1); pos.setXYZ(i, pa.x + (pb.x - pa.x) * k, pa.y + (pb.y - pa.y) * k - Math.sin(k * Math.PI) * BRIDGE_SAG, pa.z + (pb.z - pa.z) * k); }
        pos.needsUpdate = true;
      });
      camera.position.x = Math.sin(t * 0.08) * 0.8 * PARALLAX + mouse.x * 1.5; camera.position.y = 1.5 - mouse.y * 0.8;
      camera.lookAt(mouse.x * 3, 0.8, -8);
    },
  };
};

// --- Studio: a rooftop after midnight; kites, diyas, a desk with a laptop that keeps the log ---
const STUDIO_LOG = [
  "night 1: a reaper, a scythe, a pact",
  "night 40: the souls burn red now",
  "night 120: ten levels of the dead",
  "night 200: chai went cold again",
  "night 260: Soul Hunter, in testing",
  "tonight: the next one begins",
];
function terracePicture() {
  const { c, rc } = sheet(1024, 1024, "#17131b");
  for (let i = 0; i <= 8; i++) { rc.line(i * 128, 0, i * 128, 1024, line({ stroke: "rgba(239,230,214,.2)", strokeWidth: 1.6 })); rc.line(0, i * 128, 1024, i * 128, line({ stroke: "rgba(239,230,214,.2)", strokeWidth: 1.6 })); }
  return c;
}
function parapetPicture() {   // a low wall with a jali (lattice) band
  const { c, rc } = sheet(2048, 256, "#1b1720");
  rc.line(0, 8, 2048, 8, line({ strokeWidth: 3 }));
  for (let x = 20; x < 2040; x += 64) rc.circle(x + 22, 120, 44, line({ stroke: "rgba(239,230,214,.45)", strokeWidth: 1.8 }));
  for (let x = 20; x < 2040; x += 64) rc.rectangle(x, 98, 44, 44, line({ stroke: "rgba(239,230,214,.2)", strokeWidth: 1.2 }));
  return c;
}
function skylinePicture() {
  const { c, g, rc } = sheet(2048, 512, null);
  for (let x = 0; x < 2048;) {
    const w = 90 + Math.random() * 120, h = 120 + Math.random() * 260, top = 512 - h;
    rc.rectangle(x, top, w, h, line({ fill: "#16121b", fillStyle: "solid", stroke: "rgba(239,230,214,.5)", strokeWidth: 1.8 }));
    if (Math.random() < 0.5) rc.rectangle(x + w * 0.3, top - 30, w * 0.35, 30, line({ stroke: "rgba(239,230,214,.5)", strokeWidth: 1.6 }));   // water tank
    if (Math.random() < 0.3) rc.line(x + w * 0.7, top, x + w * 0.7, top - 60, line({ stroke: "rgba(239,230,214,.5)", strokeWidth: 1.4 }));   // antenna
    for (let k = 0; k < 6; k++) { g.fillStyle = Math.random() < 0.15 ? "rgba(255,179,71,.9)" : "rgba(239,230,214,.18)"; g.fillRect(x + 12 + Math.random() * (w - 30), top + 20 + Math.random() * (h - 40), 12, 16); }
    x += w + 6;
  }
  return c;
}
function kitePicture(painted) {
  const { c, g, rc } = sheet(200, 300, null);
  const opt = painted ? { fill: OM, fillStyle: "solid", stroke: FLAME, strokeWidth: 3 } : { stroke: CHALK, strokeWidth: 2.4 };
  if (painted) { g.shadowColor = FLAME; g.shadowBlur = 16; }
  rc.polygon([[100, 10], [180, 100], [100, 190], [20, 100]], line(opt)); g.shadowBlur = 0;
  rc.line(100, 10, 100, 190, line({ stroke: painted ? "#ffd9a0" : CHALK2, strokeWidth: 2 })); rc.line(20, 100, 180, 100, line({ stroke: painted ? "#ffd9a0" : CHALK2, strokeWidth: 2 }));
  rc.curve([[100, 190], [80, 230], [115, 260], [95, 295]], line({ stroke: painted ? FLAME : CHALK2, strokeWidth: 2 }));
  return c;
}
const DESK_SEED = 11;   // the desk is redrawn when the log turns, so its strokes must not wander
function deskPicture(logLine) {
  const W = 640, H = 460; const { c, g, rc } = sheet(W, H, null);
  const fixed = (o) => line({ seed: DESK_SEED, ...o });
  rc.rectangle(30, 300, 580, 26, fixed({ fill: "#2a2028", fillStyle: "solid", strokeWidth: 3 }));
  rc.line(60, 326, 50, 450, fixed({ strokeWidth: 4 })); rc.line(580, 326, 590, 450, fixed({ strokeWidth: 4 }));
  rc.polygon([[170, 300], [450, 300], [470, 285], [150, 285]], fixed({ fill: "#2a2430", fillStyle: "solid", strokeWidth: 2.5 }));   // laptop base
  g.save(); g.shadowColor = "#8fc8ff"; g.shadowBlur = 30;
  rc.rectangle(180, 110, 260, 175, fixed({ fill: "#0d1a2a", fillStyle: "solid", stroke: "#8fc8ff", strokeWidth: 3 }));
  g.restore();
  g.font = '400 19px "Kalam"'; g.textAlign = "left"; g.textBaseline = "top";
  g.fillStyle = "#8fc8ff"; g.fillText("// the log", 195, 125);
  const words = logLine.split(" "); let row = "", y = 160;
  g.fillStyle = "#e6f3ff";
  for (const word of words) { if (g.measureText(row + word).width > 225) { g.fillText(row, 195, y); y += 26; row = ""; } row += word + " "; }
  g.fillText(row + "▌", 195, y);
  rc.rectangle(500, 250, 46, 50, fixed({ strokeWidth: 2.5 })); rc.arc(546, 272, 26, 24, -Math.PI / 2, Math.PI / 2, false, fixed({ strokeWidth: 2.5 }));   // chai
  for (let k = 0; k < 3; k++) rc.curve([[510 + k * 12, 240], [500 + k * 12, 215], [516 + k * 12, 190]], line({ stroke: "rgba(239,230,214,.4)", strokeWidth: 1.4, seed: DESK_SEED + k }));
  diya(rc, g, 85, 290, 14);
  return c;
}
worldMakers.studio = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color("#0c0b14"); s.fog = new THREE.Fog("#0c0b14", 20, 90);
  skyBackdrop(s, 160, 80, 22, -70);
  const moon = sprite(moonPicture(), 8, 8); moon.position.set(-18, 20, -60); s.add(moon);
  const floorTex = tex(terracePicture()); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 12), new THREE.MeshBasicMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -1); s.add(floor);
  const PARAPET_Z = -6.5, PARAPET_H = 1.1;
  const wall = plane(parapetPicture(), 24, PARAPET_H); wall.position.set(0, PARAPET_H / 2, PARAPET_Z); s.add(wall);
  const city = sprite(skylinePicture(), 140, 35); city.position.set(0, 2, -75); city.material.fog = false; s.add(city);
  // diyas along the parapet: colour, and they flicker
  const diyaArt = (() => { const { c, g, rc } = sheet(128, 96, null); diya(rc, g, 64, 70, 16); return c; })();
  const flames = [];
  for (let i = 0; i < 7; i++) {
    const x = -7.5 + i * 2.5, d = sprite(diyaArt, 0.6, 0.45); d.position.set(x, PARAPET_H + 0.2, PARAPET_Z + 0.05); s.add(d);
    const glow = glowSprite("rgba(255,170,80,.9)", 1.4); glow.position.set(x, PARAPET_H + 0.35, PARAPET_Z + 0.06); s.add(glow); flames.push(glow);
  }
  // kites on strings; the fire-coloured one can be cut loose
  const kites = [];
  const chalkKite = kitePicture(false);
  [[-12, 14, -40], [-4, 18, -50], [10, 12, -35], [18, 20, -55], [-20, 9, -30]].forEach(([x, y, z]) => kites.push({ obj: sprite(chalkKite, 2, 3), x, y, z }));
  const fireKite = { obj: sprite(kitePicture(true), 2.4, 3.6), x: 4, y: 10, z: -24, fire: true };
  kites.push(fireKite);
  kites.forEach((k) => {
    k.obj.position.set(k.x, k.y, k.z); k.ph = Math.random() * 6; s.add(k.obj);
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    k.string = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: CHALK, transparent: true, opacity: 0.35 })); s.add(k.string);
    k.anchor = new THREE.Vector3(k.x * 0.4, -8, k.z + 20);
  });
  let cutAt = -1;
  fireKite.obj.userData.onPick = () => { if (cutAt < 0) { cutAt = performance.now(); sfx("whoosh"); } };
  // the desk, the laptop and its log
  let logIndex = 0;
  const deskCanvas = deskPicture(STUDIO_LOG[0]);
  const desk = sprite(deskCanvas, 2.9, 2.08); desk.position.set(2.2, 0.95, -1.6); s.add(desk);
  desk.userData.onPick = () => {
    logIndex = (logIndex + 1) % STUDIO_LOG.length;
    const next = deskPicture(STUDIO_LOG[logIndex]);
    deskCanvas.getContext("2d").clearRect(0, 0, deskCanvas.width, deskCanvas.height);
    deskCanvas.getContext("2d").drawImage(next, 0, 0); desk.material.map.needsUpdate = true; sfx("chime");
  };
  const screenGlow = glowSprite("rgba(143,200,255,.45)", 2.4); screenGlow.position.set(2.2, 1.2, -1.65); s.add(screenGlow);
  return {
    scene: s, hud: "hud-studio", clickables: [desk, fireKite.obj],
    enter() { camera.position.set(0, 1.7, 3); },
    update(t) {
      kites.forEach((k) => {
        const sway = reduce ? 0 : 1;
        let { x, y } = k;
        if (k.fire && cutAt >= 0) { const f = (performance.now() - cutAt) / 1000; x += f * 3; y += f * 1.6; k.obj.material.opacity = Math.max(0, 1 - f / 6); }
        k.obj.position.set(x + Math.sin(t * 0.7 + k.ph) * 0.8 * sway, y + Math.sin(t * 1.1 + k.ph) * 0.4 * sway, k.z);
        k.obj.material.rotation = Math.sin(t * 0.9 + k.ph) * 0.15 * sway;
        const p = k.string.geometry.attributes.position;
        if (k.fire && cutAt >= 0) p.setXYZ(1, k.obj.position.x - 1, k.obj.position.y - 3, k.z); else p.setXYZ(1, k.anchor.x, k.anchor.y, k.anchor.z);
        p.setXYZ(0, k.obj.position.x, k.obj.position.y - 1.2, k.z); p.needsUpdate = true;
      });
      if (!reduce) flames.forEach((f, i) => f.scale.setScalar(1.4 * (1 + Math.sin(t * 9 + i * 1.7) * 0.08)));
      camera.position.x = mouse.x * 1.2; camera.position.y = 1.7 - mouse.y * 0.4;
      camera.lookAt(mouse.x * 4, 3.2 - mouse.y * 2, -20);
    },
  };
};

// --- Next game: a vault door in chains; fire leaks through its cracks; the lock will not give ---
const LOCK_LINES = ["Not yet.", "Still not yet.", "A hint: it burns.", "Patience. The diyas will be lit."];
function vaultPicture() {
  const W = 1024, H = 1100; const { c, g, rc } = sheet(W, H, null);
  rc.path(`M90 1090 L90 380 Q90 70 512 70 Q934 70 934 380 L934 1090 Z`, line({ fill: "#1c1820", fillStyle: "solid", strokeWidth: 4 }));
  rc.line(512, 90, 512, 1090, line({ strokeWidth: 3 }));
  for (let y = 260; y < 1090; y += 160) { rc.line(110, y, 914, y, line({ stroke: "rgba(239,230,214,.35)", strokeWidth: 2 })); for (let x = 140; x < 900; x += 90) rc.circle(x, y, 10, line({ stroke: "rgba(239,230,214,.5)", strokeWidth: 1.6 })); }
  g.save(); g.shadowColor = FLAME; g.shadowBlur = 22;   // the cracks: the only colour, leaking out
  [[[300, 420], [340, 520], [310, 600], [360, 700]], [[700, 300], [660, 420], [720, 520]], [[512, 820], [470, 900], [530, 980], [500, 1060]]]
    .forEach((pts) => rc.linearPath(pts, line({ stroke: FLAME, strokeWidth: 4, roughness: 2.4 })));
  g.restore();
  for (const [a, b] of [[[60, 200], [964, 1000]], [[964, 200], [60, 1000]]]) {   // chains
    const n = 16; for (let i = 0; i < n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n; rc.ellipse(x, y, 54, 30, line({ strokeWidth: 3.5 })); }
  }
  return c;
}
function pillarPicture() {   // a carved stone pillar with a torch bracket near the top
  const { c, rc } = sheet(220, 1000, null);
  rc.rectangle(40, 120, 140, 860, line({ fill: "#19151d", fillStyle: "solid", strokeWidth: 3 }));
  rc.rectangle(20, 960, 180, 36, line({ strokeWidth: 3 })); rc.rectangle(20, 90, 180, 36, line({ strokeWidth: 3 }));
  for (let y = 200; y < 940; y += 120) rc.line(60, y, 160, y, line({ stroke: "rgba(239,230,214,.3)", strokeWidth: 1.6 }));
  rc.polygon([[80, 230], [140, 230], [125, 290], [95, 290]], line({ fill: "#2a2028", fillStyle: "solid", strokeWidth: 2.5 }));
  return c;
}
function padlockPicture() {
  const { c, g, rc } = sheet(256, 300, null);
  rc.arc(128, 120, 130, 160, Math.PI, Math.PI * 2, false, line({ strokeWidth: 9 }));
  g.save(); g.shadowColor = FLAME; g.shadowBlur = 24;
  rc.rectangle(48, 118, 160, 150, line({ fill: "#5a2a12", fillStyle: "solid", stroke: FLAME, strokeWidth: 4 }));
  g.restore();
  g.fillStyle = "#170c08"; g.beginPath(); g.arc(128, 180, 16, 0, 7); g.fill(); g.fillRect(122, 186, 12, 40);
  return c;
}
worldMakers.locked = () => {
  const s = new THREE.Scene(); s.background = new THREE.Color("#09080c"); s.fog = new THREE.Fog("#09080c", 11, 32);
  const { c: fc, rc: frc } = sheet(1024, 1024, "#121016");
  for (let i = 0; i < 30; i++) frc.line(Math.random() * 1024, Math.random() * 1024, Math.random() * 1024, Math.random() * 1024, line({ stroke: "rgba(239,230,214,.12)", strokeWidth: 1.4 }));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ map: tex(fc) }));
  floor.rotation.x = -Math.PI / 2; s.add(floor);
  const VAULT_Z = -3, VAULT_H = 9, PILLAR_X = 6.2, TORCH_Y = 7.7;   // TORCH_Y: just above the bracket on the pillar picture
  const vault = sprite(vaultPicture(), VAULT_H * 1024 / 1100, VAULT_H); vault.position.set(0, VAULT_H / 2, VAULT_Z); s.add(vault);
  const leak = glowSprite("rgba(255,120,40,.35)", 11); leak.position.set(0, 4.2, VAULT_Z - 0.1); s.add(leak);
  const lock = sprite(padlockPicture(), 1.6, 1.85); lock.position.set(0, 4.3, VAULT_Z + 0.1); s.add(lock);
  const pillarArt = pillarPicture(), torches = [];
  [-1, 1].forEach((side) => {
    const pillar = sprite(pillarArt, 2.2, 10); pillar.position.set(side * PILLAR_X, 5, VAULT_Z + 0.3); s.add(pillar);
    const torch = glowSprite("rgba(255,150,60,.9)", 2.2); torch.position.set(side * PILLAR_X, TORCH_Y, VAULT_Z + 1.2); s.add(torch); torches.push(torch);
    const flame = glowSprite("rgba(255,235,190,1)", 0.55); flame.position.set(side * PILLAR_X, TORCH_Y, VAULT_Z + 1.25); s.add(flame);
  });
  const eyes = glowSprite("rgba(255,60,30,.9)", 0.35), eyes2 = glowSprite("rgba(255,60,30,.9)", 0.35);
  eyes.position.set(-0.75, 6.6, VAULT_Z + 0.05); eyes2.position.set(-0.35, 6.65, VAULT_Z + 0.05); s.add(eyes, eyes2);
  const embers = motes({ count: small ? 80 : 180, box: { x: 14, y0: 0, y1: 9, z0: -2, z1: 4 }, speed: [0.2, 0.7], size: 0.14, inner: "rgba(255,120,40,.9)", outer: "rgba(255,60,20,0)" });
  s.add(embers.points);
  const lockLine = document.getElementById("lock-line");
  let rattleAt = -1, tries = 0;
  lock.userData.onPick = () => {
    rattleAt = performance.now(); sfx("thud");
    lockLine.textContent = LOCK_LINES[Math.min(tries++, LOCK_LINES.length - 1)];
  };
  return {
    scene: s, hud: "hud-locked", clickables: [lock],
    enter() { camera.position.set(0, 2.4, 8); lockLine.textContent = ""; },
    update(t, dt) {
      embers.update(t, dt);
      const r = rattleAt < 0 ? 1 : (performance.now() - rattleAt) / 500;
      lock.material.rotation = r < 1 ? Math.sin(r * 40) * 0.18 * (1 - r) : 0;
      if (!reduce) torches.forEach((torch, i) => torch.scale.setScalar(2.2 * (1 + Math.sin(t * 8 + i * 2) * 0.08)));
      leak.scale.setScalar(11 * (1 + (r < 1 ? 0.35 * (1 - r) : 0) + (reduce ? 0 : Math.sin(t * 3) * 0.05)));
      const blink = Math.sin(t * 0.7) > 0.93 ? 0 : 1;   // something behind the door, watching, blinking now and then
      eyes.material.opacity = eyes2.material.opacity = blink * (0.5 + Math.sin(t * 0.4) * 0.3);
      camera.position.z = 8 - (reduce ? 0 : Math.min(t * 0.2, 2)); camera.position.x = mouse.x * 1.0; camera.position.y = 2.4 - mouse.y * 0.5;
      camera.lookAt(mouse.x * 2, 4, VAULT_Z);
    },
  };
};

// ===================== state, moving, clicking =====================
let active = "corridor";      // or a world id
let entered = false, enterT = 0, busy = false;
const hint = document.getElementById("hint");
const OUT = new THREE.Vector3(0, 1.9, 12.5), IN = new THREE.Vector3(0, 1.7, IN_Z);
const LOOK_OUT_Y = 3.4;   // outside you look a little up at the haveli
const ENTER_SECONDS = 2.4, WALK_FOLLOW = 4;   // walk-up duration; how fast the camera follows your walking (per second)
const WHEEL_PX_PER_UNIT = 160, TOUCH_PX_PER_UNIT = 60, KEY_STEP = 2.5, LINE_PX = 16;
const PARALLAX = reduce ? 0 : 1;
const mouse = { x: 0, y: 0 };
let walk = 0, walkTarget = 0;   // distance walked, in world units, unbounded; the camera wraps it into one segment
// focus pulls the walking camera toward a door: t = 0 is the walking view, 1 is at `to` looking at `look`
const focus = { on: false, t: 0, to: new THREE.Vector3(), stand: new THREE.Vector3(), look: new THREE.Vector3() };
const STEP_THROUGH = 0.35;   // how far from the standing spot toward the door the camera moves when stepping through
let openDoor = null;         // the door you walked through, open behind you while you are in its world

const canWalk = () => active === "corridor" && entered && enterT > 0.95 && !busy && !mapOpen;
function walkBy(units) { if (canWalk()) walkTarget += units; }
addEventListener("wheel", (e) => walkBy(e.deltaY * (e.deltaMode === 1 ? LINE_PX : 1) / WHEEL_PX_PER_UNIT), { passive: true });
let touchY = null;
addEventListener("touchstart", (e) => { touchY = e.touches[0].clientY; }, { passive: true });
addEventListener("touchmove", (e) => { const y = e.touches[0].clientY; if (touchY !== null) walkBy((touchY - y) / TOUCH_PX_PER_UNIT); touchY = y; }, { passive: true });
addEventListener("keydown", (e) => {
  if (["ArrowDown", "PageDown", " "].includes(e.key)) walkBy(KEY_STEP);
  if (["ArrowUp", "PageUp"].includes(e.key)) walkBy(-KEY_STEP);
});
addEventListener("pointermove", (e) => { mouse.x = (e.clientX / innerWidth - 0.5) * PARALLAX; mouse.y = (e.clientY / innerHeight - 0.5) * PARALLAX; }, { passive: true });
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight;
  const sideways = Math.tan(THREE.MathUtils.degToRad(FOV.base) / 2) * FOV.wideAspect;   // half-width of the wide screen's view, at unit distance
  camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(sideways / camera.aspect)), FOV.base, FOV.max);
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize); resize();

// sound: music plus a few made-in-code effects
const music = document.getElementById("music"), soundBtn = document.getElementById("sound");
let soundOn = false, actx;
function setSound(on) { soundOn = on; soundBtn.setAttribute("aria-pressed", String(on)); soundBtn.textContent = on ? "♪ on" : "♪ off"; if (on) { music.volume = 0.35; music.play().catch(() => {}); } else music.pause(); }
soundBtn.addEventListener("click", () => setSound(!soundOn));
function sfx(kind) {
  if (!soundOn) return;
  actx ??= new AudioContext();
  const now = actx.currentTime, g = actx.createGain(); g.connect(actx.destination);
  if (kind === "thud") { const o = actx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(110, now); o.frequency.exponentialRampToValueAtTime(45, now + 0.25); g.gain.setValueAtTime(0.18, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3); o.connect(g); o.start(now); o.stop(now + 0.32); }
  if (kind === "creak") { const o = actx.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(90, now); o.frequency.linearRampToValueAtTime(140, now + 0.6); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.05, now + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7); o.connect(g); o.start(now); o.stop(now + 0.75); }
  if (kind === "whoosh" || kind === "burn") { const len = kind === "burn" ? 1.2 : 0.6; const b = actx.createBuffer(1, actx.sampleRate * len, actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const n = actx.createBufferSource(); n.buffer = b; const f = actx.createBiquadFilter(); f.type = kind === "burn" ? "bandpass" : "lowpass"; f.frequency.value = kind === "burn" ? 1400 : 800; n.connect(f); f.connect(g); g.gain.value = kind === "burn" ? 0.12 : 0.1; n.start(now); }
  if (kind === "chime") { [660, 990].forEach((fq, i) => { const o = actx.createOscillator(); o.type = "sine"; o.frequency.value = fq; const gg = actx.createGain(); gg.gain.setValueAtTime(0.0001, now + i * 0.08); gg.gain.exponentialRampToValueAtTime(0.06, now + i * 0.08 + 0.02); gg.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.6); o.connect(gg); gg.connect(actx.destination); o.start(now + i * 0.08); o.stop(now + i * 0.08 + 0.65); }); }
}

addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || document.body.classList.contains("reaping")) return;   // the mini-game handles its own Escape
  if (mapOpen) closeMap(); else if (active !== "corridor") leaveWorld();
});
document.getElementById("reap-start").addEventListener("click", () => startReap({ sfx }));

// tweening helper
function tween(ms, fn) { return new Promise((res) => { const t0 = performance.now(); (function s(now) { const p = reduce ? 1 : Math.min(1, (now - t0) / ms); fn(ease(p)); p < 1 ? requestAnimationFrame(s) : res(); })(t0); }); }

// where the camera stops to watch a door open: far enough back, and looking a little up, that the
// door's sign above it is in view too
const DOOR_STAND_OFF = 4.6, DOOR_LOOK_Y = 2.0;
// Hover paints a door fully (bottom up) and leaving drains it the same way; the frame loop
// moves each door's paint toward its target. A chosen door is driven by chooseDoor instead.
const PAINT_SECONDS = 0.9;
const doors = clickables.map((hit) => hit.userData.door);
function stepDoorPaint(dt) {
  const step = reduce ? 1 : dt / PAINT_SECONDS;
  doors.forEach((door) => {
    if (door.userData.chosen) return;
    const u = door.material.userData.uniforms.uPaint, target = door.userData.paintTarget ?? 0;
    u.value = target > u.value ? Math.min(target, u.value + step) : Math.max(target, u.value - step);
  });
}
function releaseDoor(mesh) {   // forget the hover too, so the next pointer move over it paints it again
  mesh.userData.chosen = false; mesh.userData.paintTarget = 0;
  if (hover === mesh) hover = null;
}
async function chooseDoor(mesh) {
  if (busy) return; busy = true;
  const { id, hinge, light } = mesh.userData;
  mesh.userData.chosen = true;
  // colour comes only from hover: a hover that had started painting finishes as the door opens;
  // a door clicked without a hover (a tap on a phone) stays chalk
  const paint = mesh.material.userData.uniforms.uPaint, paintFrom = paint.value;
  // 1. walk up to the door
  if (id !== "enter") {
    const wp = new THREE.Vector3(); mesh.getWorldPosition(wp);
    const normal = new THREE.Vector3(-mesh.userData.side, 0, mesh.userData.side === 0 ? 1 : 0);
    focus.stand.copy(wp).addScaledVector(normal, DOOR_STAND_OFF); focus.stand.y = 1.7;
    focus.to.copy(focus.stand); focus.look.copy(wp); focus.look.y = DOOR_LOOK_Y;
    focus.on = true; focus.t = 0;
    await tween(900, (p) => { focus.t = p; });
  }
  // 2. the door swings open, one motion
  sfx("creak");
  await tween(800, (p) => {
    hinge.userData.baseRot ??= hinge.rotation.y; hinge.rotation.y = hinge.userData.baseRot + p * DOOR_SWING; light.material.opacity = Math.min(1, p * 4);
    if (paintFrom > 0) paint.value = paintFrom + (1 - paintFrom) * p;
  });
  if (id === "enter") { entered = true; mapBtn.hidden = false; hint.innerHTML = WALK_HINT; busy = false; return; }
  // 3. step through into the light, and out of it on the other side
  sfx("whoosh");
  await Promise.all([tween(600, (p) => { focus.to.lerpVectors(focus.stand, focus.look, p * STEP_THROUGH); }), veil(false, 600)]);
  enterWorld(id);
  await veil(true, 900);
  openDoor = mesh;   // it stays open behind you; leaveWorld walks you back out and closes it
  busy = false;
}

function enterWorld(id) {
  active = id;
  document.body.classList.add("in-world");
  const w = world(id); setWorldHover(null);
  document.querySelectorAll(".world-hud").forEach((h) => h.hidden = h.id !== w.hud);
  hint.style.opacity = "0";
  w.enter(); w.t0 = clock.elapsedTime;
  history.pushState({ world: id }, "", "#" + id);
}
async function leaveWorld() {
  if (busy || active === "corridor") return; busy = true;
  sfx("whoosh");
  await veil(false, 500);
  active = "corridor"; document.body.classList.remove("in-world");
  document.querySelectorAll(".world-hud").forEach((h) => h.hidden = true);
  hint.style.opacity = "";
  if (!openDoor) { await veil(true, 900); busy = false; }
  else await closeDoorBehindYou();
  if (location.hash) history.pushState({}, "", location.pathname);
}
// Back out of a door's world: arrive in its doorway, step back, and shut the door behind you.
async function closeDoorBehindYou() {
  const door = openDoor, { hinge, light } = door.userData, u = door.material.userData.uniforms, paintFrom = u.uPaint.value;
  openDoor = null;
  focus.on = true; focus.t = 1;
  await veil(true, 700);
  const stepFrom = focus.to.clone();
  await tween(600, (p) => { focus.to.lerpVectors(stepFrom, focus.stand, p); });   // step back out
  // one motion: the door swings shut as any hover colour leaves and you turn back to the corridor
  sfx("creak");
  await tween(900, (p) => { hinge.rotation.y = hinge.userData.baseRot + (1 - p) * DOOR_SWING; light.material.opacity = Math.min(1, (1 - p) * 4); u.uPaint.value = paintFrom * (1 - p); focus.t = 1 - p; });
  sfx("thud");
  releaseDoor(door); focus.on = false; busy = false;
}
document.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", leaveWorld));
addEventListener("popstate", () => { if (active !== "corridor") leaveWorld(); });

// picking
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const CORRIDOR_PICK_RANGE = 22;
function pick(e) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const list = active === "corridor" ? (entered ? clickables : clickables.concat(outsideProps)) : (worlds[active].clickables || []);
  const hit = ray.intersectObjects(list)[0];
  const range = active === "corridor" ? CORRIDOR_PICK_RANGE : Infinity;   // far corridor doors wait until you walk to them
  return hit && hit.distance < range ? (hit.object.userData.door || hit.object) : null;
}
let hover = null, worldHover = null, propHover = null;
function setPropHover(o) {
  if (propHover === o) return;
  propHover?.userData.onHover(false); propHover = o; o?.userData.onHover(true);
}
const HOVER_GROW = 1.12;   // a world's clickable thing swells a little under the pointer
function setWorldHover(o) {
  if (worldHover === o) return;
  if (worldHover) worldHover.scale.copy(worldHover.userData.baseScale);
  worldHover = o;
  if (o) { o.userData.baseScale ??= o.scale.clone(); o.scale.copy(o.userData.baseScale).multiplyScalar(HOVER_GROW); }
}
addEventListener("pointermove", (e) => {
  if (busy || mapOpen) return;
  const o = pick(e); canvas.style.cursor = o ? "pointer" : "default";
  setWorldHover(active === "corridor" ? null : o);
  const prop = o && o.userData.onHover ? o : null, door = prop ? null : o;
  setPropHover(prop);
  if (active === "corridor" && door !== hover) {   // hover in paints the door, hover out drains it
    if (hover) hover.userData.paintTarget = 0;
    hover = door;
    if (door) door.userData.paintTarget = 1;
  }
});
addEventListener("click", (e) => {
  if (e.target.closest("button, a, .world-card, .slate, .reap")) return;
  if (mapOpen) { closeMap(); return; }   // a click beside the slate puts it away
  if (busy) return;
  const o = pick(e); if (!o) return;
  if (o.userData.onPick) { o.userData.onPick(); return; }
  if (o.userData.id === "enter" && entered) return;
  if (o.userData.id === "enter") setSound(true);
  chooseDoor(o);
});

// ===================== the map: a chalk slate that drops in on a rope =====================
// The corridor seen from above, the end door at the top. Hovering a room paints it from the
// bottom up (colour = attention) and the diya pin glides to its door; choosing a room walks you
// there through the light and opens its door. The painted copy is drawn with the same seeds,
// so inside a room's patch it lines up stroke for stroke with the chalk one.
const MAP = { w: 600, h: 800, mid: 300, half: 34, top: 150, bottom: 690, sketchDx: 165, scale: 2 };
const MAP_ARRIVE = 3.5;     // how far before a door the map sets you down
const MAP_START = "start";  // the zone for the end door: it takes you back to the beginning
const mapY = (z) => MAP.bottom + (z / SEG) * (MAP.bottom - MAP.top);
const ROOM_SKETCH = {
  soulhunter(rc, g, x, y, p, L) {
    rc.path(`M${x - 22} ${y + 34} L${x - 22} ${y - 10} Q${x - 22} ${y - 36} ${x} ${y - 36} Q${x + 22} ${y - 36} ${x + 22} ${y - 10} L${x + 22} ${y + 34} Z`, L({ fill: p ? "#3a3540" : undefined, fillStyle: "solid" }));
    rc.line(x, y - 22, x, y + 14, L({ strokeWidth: 2 })); rc.line(x - 10, y - 10, x + 10, y - 10, L({ strokeWidth: 2 }));
    rc.line(x - 50, y + 34, x + 55, y + 34, L({ stroke: CHALK2 }));
    g.save(); if (p) { g.shadowColor = "#ff2a1a"; g.shadowBlur = 14; }
    rc.ellipse(x + 42, y - 18, 12, 20, L({ fill: p ? "#ff2a1a" : undefined, fillStyle: "solid", stroke: p ? "#ff5a3c" : CHALK2 })); g.restore();
  },
  workshop(rc, g, x, y, p, L) {
    rc.polygon([[x - 46, y - 4], [x + 46, y - 4], [x + 14, y + 36], [x, y + 46], [x - 16, y + 30]], L({ fill: p ? "#4a3226" : undefined, fillStyle: "solid" }));
    rc.ellipse(x, y - 4, 96, 16, L({ fill: p ? "#4f8a3c" : undefined, fillStyle: "solid" }));
    g.save(); if (p) { g.shadowColor = FLAME; g.shadowBlur = 14; }
    rc.rectangle(x - 10, y - 32, 20, 20, L({ fill: p ? FLAME : undefined, fillStyle: "solid", stroke: p ? FLAME : CHALK2 })); g.restore();
  },
  studio(rc, g, x, y, p, L) {
    g.save(); if (p) { g.shadowColor = FLAME; g.shadowBlur = 14; }
    rc.polygon([[x, y - 38], [x + 22, y - 12], [x, y + 14], [x - 22, y - 12]], L({ fill: p ? OM : undefined, fillStyle: "solid", stroke: p ? FLAME : CHALK })); g.restore();
    rc.curve([[x, y + 14], [x - 10, y + 28], [x + 8, y + 40], [x - 4, y + 50]], L({ stroke: CHALK2, strokeWidth: 1.6 }));
    rc.circle(x + 46, y - 26, 22, L({ fill: p ? "#f3ead8" : undefined, fillStyle: "solid", stroke: CHALK2 }));
  },
  letterbox(rc, g, x, y, p, L) {
    rc.polygon([[x - 36, y + 8], [x + 36, y + 8], [x + 22, y + 26], [x - 22, y + 26]], L({ fill: p ? "#f3ead8" : undefined, fillStyle: "solid" }));
    rc.polygon([[x, y - 30], [x, y + 8], [x + 26, y + 8]], L({ fill: p ? "#f3ead8" : undefined, fillStyle: "solid" }));
    for (let k = 0; k < 2; k++) rc.curve([[x - 50, y + 36 + k * 10], [x - 20, y + 30 + k * 10], [x + 10, y + 40 + k * 10], [x + 50, y + 34 + k * 10]], L({ stroke: p ? "#7fe0d0" : CHALK2, strokeWidth: 1.6 }));
  },
  locked(rc, g, x, y, p, L) {
    rc.arc(x, y - 10, 34, 40, Math.PI, Math.PI * 2, false, L({ strokeWidth: 3 }));
    rc.rectangle(x - 24, y - 10, 48, 40, L({ fill: p ? "#3a3140" : undefined, fillStyle: "solid" }));
    text(g, "?", x, y + 10, 26, p ? FLAME : CHALK2);
  },
};
function mapPicture(painted) {
  const { c, g, rc } = sheet(MAP.w * MAP.scale, MAP.h * MAP.scale); g.scale(MAP.scale, MAP.scale);
  let seed = 1; const L = (o = {}) => line({ seed: seed++, ...o });
  [-1, 1].forEach((side) => rc.line(MAP.mid + side * MAP.half, MAP.top, MAP.mid + side * MAP.half, MAP.bottom, L({ strokeWidth: 2.6 })));
  for (let y = MAP.top + 20; y < MAP.bottom - 10; y += 34) rc.line(MAP.mid, y, MAP.mid, y + 12, L({ stroke: "rgba(239,230,214,.22)", strokeWidth: 1.4 }));
  SCONCE_Z.forEach((z) => [-1, 1].forEach((side) => { g.fillStyle = "rgba(255,179,71,.75)"; g.beginPath(); g.arc(MAP.mid + side * (MAP.half - 7), mapY(z), 3, 0, Math.PI * 2); g.fill(); }));
  // the way in, at the bottom
  rc.rectangle(MAP.mid - 60, MAP.bottom, 120, 44, L());
  rc.arc(MAP.mid, MAP.bottom + 44, 30, 46, Math.PI, Math.PI * 2, false, L());
  text(g, "the way in", MAP.mid, MAP.bottom + 70, 18, CHALK2, "center", 400);
  // the end door, at the top: it opens onto the beginning
  rc.rectangle(MAP.mid - 26, MAP.top - 52, 52, 52, L({ fill: painted ? "#3a2a1a" : undefined, fillStyle: "solid", stroke: painted ? FLAME : CHALK }));
  rc.line(MAP.mid, MAP.top - 52, MAP.mid, MAP.top, L({ stroke: painted ? FLAME : CHALK }));
  text(g, "∞", MAP.mid, MAP.top - 70, 30, painted ? FLAME : CHALK);
  text(g, "THE BEGINNING", MAP.mid, MAP.top - 108, 22, painted ? FLAME : CHALK);
  DOORS.forEach((d) => {
    const y = mapY(d.z), x = MAP.mid + d.side * MAP.half, sx = MAP.mid + d.side * MAP.sketchDx;
    rc.rectangle(x - 5, y - 17, 10, 34, L({ fill: painted ? d.trim : INK, fillStyle: "solid", stroke: painted ? d.trim : CHALK }));
    ROOM_SKETCH[d.id](rc, g, sx, y, painted, L);
    text(g, d.label, sx, y + 62, 24, painted ? FLAME : CHALK);
  });
  return c;
}
// the patch of the map each room owns, in map pixels: [left, top, right, bottom]
const MAP_ZONES = [
  ...DOORS.map((d) => ({ id: d.id, label: d.label, z: d.z, side: d.side,
    rect: d.side < 0 ? [8, mapY(d.z) - 50, MAP.mid - MAP.half + 8, mapY(d.z) + 82] : [MAP.mid + MAP.half - 8, mapY(d.z) - 50, MAP.w - 8, mapY(d.z) + 82] })),
  { id: MAP_START, label: "THE BEGINNING", rect: [MAP.mid - 130, 12, MAP.mid + 130, MAP.top + 4] },
];
const pct = (v, of) => `${(v / of) * 100}%`;
const mapEl = document.getElementById("map"), mapBtn = document.getElementById("map-btn"), mapArt = mapEl.querySelector(".map-art"), mapPin = mapEl.querySelector(".map-pin");
let mapOpen = false, mapHover = null;
{
  const chalk = mapPicture(false); chalk.className = "map-layer"; mapArt.prepend(chalk);
  const paintedUrl = mapPicture(true).toDataURL();
  MAP_ZONES.forEach((zone) => {
    const [x0, y0, x1, y1] = zone.rect;
    zone.painted = Object.assign(document.createElement("img"), { src: paintedUrl, alt: "", className: "map-layer map-paint" });
    zone.shown = `inset(${pct(y0, MAP.h)} ${pct(MAP.w - x1, MAP.w)} ${pct(MAP.h - y1, MAP.h)} ${pct(x0, MAP.w)})`;
    zone.hidden = `inset(${pct(y1, MAP.h)} ${pct(MAP.w - x1, MAP.w)} ${pct(MAP.h - y1, MAP.h)} ${pct(x0, MAP.w)})`;   // a zero-height strip at the bottom: paint rises from there
    zone.painted.style.clipPath = zone.hidden;
    const b = Object.assign(document.createElement("button"), { type: "button", className: "map-zone" });
    b.setAttribute("aria-label", zone.id === MAP_START ? "Back to the beginning" : `Go to ${zone.label}`);
    Object.assign(b.style, { left: pct(x0, MAP.w), top: pct(y0, MAP.h), width: pct(x1 - x0, MAP.w), height: pct(y1 - y0, MAP.h) });
    b.addEventListener("pointerenter", () => setMapHover(zone)); b.addEventListener("focus", () => setMapHover(zone));
    b.addEventListener("pointerleave", () => setMapHover(null)); b.addEventListener("blur", () => setMapHover(null));
    b.addEventListener("click", () => travelTo(zone.id));
    mapArt.insertBefore(zone.painted, mapPin); mapArt.append(b);
  });
}
function placeMapPin() {   // on the hovered room's door, else the room you are in, else where you stand
  const zone = mapHover || MAP_ZONES.find((zn) => zn.id === active);
  const x = zone ? (zone.id === MAP_START ? MAP.mid : MAP.mid + zone.side * MAP.half) : MAP.mid;
  const y = zone ? (zone.id === MAP_START ? MAP.top - 26 : mapY(zone.z)) : mapY(camera.position.z);
  mapPin.style.left = pct(x, MAP.w); mapPin.style.top = pct(y, MAP.h);
  MAP_ZONES.forEach((zn) => { zn.painted.style.clipPath = zn === mapHover || zn.id === active ? zn.shown : zn.hidden; });
}
function setMapHover(zone) { mapHover = zone; placeMapPin(); }
function openMap() {
  if (mapOpen || busy || !entered) return; mapOpen = true;
  mapHover = null; placeMapPin();
  mapEl.classList.remove("lifting"); mapEl.classList.add("open"); mapEl.inert = false; mapBtn.setAttribute("aria-expanded", "true");
  sfx("whoosh");
  setTimeout(() => mapEl.querySelector(".map-close").focus({ preventScroll: true }), 50);
}
function closeMap() {
  if (!mapOpen) return; mapOpen = false;
  mapEl.classList.replace("open", "lifting"); mapEl.inert = true; mapBtn.setAttribute("aria-expanded", "false");
}
mapBtn.addEventListener("click", () => (mapOpen ? closeMap() : openMap()));
mapEl.querySelector(".map-close").addEventListener("click", closeMap);
addEventListener("keydown", (e) => { if ((e.key === "m" || e.key === "M") && !e.ctrlKey && !e.metaKey && !e.altKey) mapOpen ? closeMap() : openMap(); });
// Out of wherever you are, through the light, to stand before the chosen door; then it opens.
async function travelTo(id) {
  closeMap();
  if (busy || id === active) return; busy = true;
  sfx("whoosh");
  await veil(false, 500);
  if (active !== "corridor") {   // you leave a world through the light, and its door is found shut again
    active = "corridor"; document.body.classList.remove("in-world");
    document.querySelectorAll(".world-hud").forEach((h) => h.hidden = true);
    hint.style.opacity = "";
    if (openDoor) {
      const { hinge, light } = openDoor.userData;
      hinge.rotation.y = hinge.userData.baseRot; light.material.opacity = 0; openDoor.material.userData.uniforms.uPaint.value = 0;
      releaseDoor(openDoor); openDoor = null;
    }
    if (location.hash) history.pushState({}, "", location.pathname);
  }
  focus.on = false; focus.t = 0;
  const d = DOORS.find((door) => door.id === id);
  const spot = d ? IN_Z - d.z - MAP_ARRIVE : 0;
  walk = walkTarget = spot + SEG * Math.round((walk - spot) / SEG);   // the same spot in the segment you are in, so nothing jumps
  await veil(true, 700);
  busy = false;
  if (d) chooseDoor(doors.find((m) => m.userData.id === id && m.userData.z === d.z));
}

// ===================== loop =====================
const look = new THREE.Vector3();
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (active === "corridor") {
    if (entered) enterT = Math.min(1, enterT + (reduce ? 1 : dt / ENTER_SECONDS));
    walk += (walkTarget - walk) * (reduce ? 1 : 1 - Math.exp(-WALK_FOLLOW * dt));
    const e = ease(enterT);
    camera.position.lerpVectors(OUT, IN, e);
    camera.position.z -= THREE.MathUtils.euclideanModulo(walk, SEG) * e;
    stepEndDoors(dt); scatterWelcomes(t);
    if (enterT < 1) outsideUpdates.forEach((update) => update(t, dt));
    // the front doorway's light fades as you pass through it, and the open front door goes with it
    if (entered) {
      frontLight.material.opacity = 1 - THREE.MathUtils.smoothstep(enterT, 0.35, 0.6);
      frontLight.visible = frontDoor.visible = frontTwinLeaf.visible = outsideSky.visible = signPivot.visible = frontLight.material.opacity > 0.01;
    }
    frontTwin.rotation.y = -frontHinge.rotation.y;
    if (!reduce) signPivot.rotation.z = Math.sin(t * SIGN.speed) * SIGN.swing;
    camera.position.x += mouse.x * (entered ? 0.35 : 0.8);
    camera.position.y += -mouse.y * 0.25;
    look.set(mouse.x * 2, THREE.MathUtils.lerp(LOOK_OUT_Y, 1.7, e) - mouse.y * 0.6, camera.position.z - 8);
    if (focus.on) { camera.position.lerp(focus.to, focus.t); look.lerp(focus.look, focus.t); }
    camera.lookAt(look);
    stepDoorPaint(dt);
    if (!reduce) sconces.forEach((s) => { const ph = s.userData.phase; s.userData.base ??= s.scale.x; s.scale.setScalar(s.userData.base * (1 + Math.sin(t * 9 + ph * 1.7) * 0.06 + Math.sin(t * 23 + ph) * 0.03)); });
    renderer.render(corridor, camera);
  } else {
    const w = worlds[active];
    w.update(t - w.t0, dt);
    renderer.render(w.scene, camera);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// the loader: the wick's flame grows with real work, catches, then the dark burns open from it
await progress(0.8, "warming the lamps…");
renderer.compile(corridor, camera);
await progress(1, "lighting the diya…");
const LIT_PAUSE_MS = 700;
loadingEl.classList.add("lit");
await wait(LIT_PAUSE_MS);
const deepLink = location.hash.slice(1);
if (worldMakers[deepLink]) {   // arriving by a shared link: skip the front door and open that world
  entered = true; enterT = 1; frontDoor.userData.chosen = true; mapBtn.hidden = false;
  frontHinge.rotation.y = DOOR_SWING;
  hint.innerHTML = WALK_HINT;
  history.replaceState({}, "", location.pathname); enterWorld(deepLink);
}
loadingEl.classList.add("gone");
sfx("burn");
await burn(true, 1600, 0.5, 0.55);
