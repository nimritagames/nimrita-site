// "Reap for 20 seconds": a tiny survivors-like taste of Soul Hunter, drawn in chalk.
// Kael follows your pointer (or WASD / arrows, or your finger); his scythes swing by themselves.
// Ghouls come from every side; each one cut drops a soul that drifts to him. Twenty seconds, then
// the tally, and the way to the real game.
// The same field also runs on its own (attractReap): Kael wanders, nothing can hurt him, souls keep coming.
import rough from "roughjs";

const CHALK = "#efe6d6", GROUND = "#0e0b12", SOUL = "#ff3a24";
const REAP = {
  seconds: 20, hearts: 5, hitCooldown: 0.8, knockback: 60,
  kaelSpeed: 300, kaelRadius: 18,
  enemySpeed: [55, 115], enemyRadius: 16, spawnStart: 0.75, spawnEnd: 0.18,
  scytheBlades: 2, scytheRadius: 74, scytheSpin: 4.2, bladeHit: 24, levelAt: 10, levelGrowth: 14,
  soulMagnet: 150, soulPull: 520, soulPickup: 24, burst: 8, burstLife: 0.45,
  tombs: 26, refScreen: 760,   // sizes are tuned for a 760 px short side and scaled from there
  goal: 100000,
};
// on its own: a slow loop around the middle, three scythes, a steady stream of ghouls
const ATTRACT = { blades: 3, spawnEvery: 0.32, wander: 0.24, wanderSpeed: [0.21, 0.29], dtMax: 0.05, warmup: 8 };   // warmup: seconds played before the first frame, so it opens mid-fight
const KEYS = { up: ["w", "arrowup"], down: ["s", "arrowdown"], left: ["a", "arrowleft"], right: ["d", "arrowright"] };
const TIP = "Move with the mouse, WASD or your finger. The scythes swing themselves.";
const line = (o = {}) => ({ stroke: CHALK, strokeWidth: 2.2, roughness: 1.5, bowing: 1.1, ...o });

function sprite(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), rough.canvas(c)); return c;
}
const kaelSprite = () => sprite(80, 96, (g, rc) => {
  rc.path("M40 6 Q66 10 66 44 L72 90 L8 90 L14 44 Q14 10 40 6 Z", line({ fill: "#1d1722", fillStyle: "solid", strokeWidth: 2.6 }));
  rc.path("M24 40 Q40 22 56 40 L54 56 L26 56 Z", line({ fill: "#08060a", fillStyle: "solid", strokeWidth: 1.6 }));
  g.fillStyle = SOUL; g.shadowColor = SOUL; g.shadowBlur = 8; [[33, 46], [47, 46]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill(); });
});
const ghoulSprite = () => sprite(64, 64, (g, rc) => {
  rc.path("M10 58 L10 28 Q10 6 32 6 Q54 6 54 28 L54 58 L46 50 L39 58 L32 50 L25 58 L18 50 Z", line({ fill: "#18131c", fillStyle: "solid", strokeWidth: 2.2 }));
  [[24, 28], [40, 28]].forEach(([x, y]) => rc.circle(x, y, 11, line({ fill: CHALK, fillStyle: "solid", strokeWidth: 1.2 })));
  rc.arc(32, 42, 16, 8, Math.PI, Math.PI * 2, false, line({ strokeWidth: 1.6 }));
});
const bladeSprite = () => sprite(64, 64, (g, rc) => {
  rc.arc(32, 40, 52, 52, Math.PI * 1.05, Math.PI * 1.9, false, line({ stroke: "#e8e8f0", strokeWidth: 4 }));
  rc.line(32, 40, 32, 62, line({ stroke: "#a07850", strokeWidth: 3 }));
});
const soulSprite = () => sprite(40, 40, (g) => {
  const grd = g.createRadialGradient(20, 20, 0, 20, 20, 20); grd.addColorStop(0, "#fff0e8"); grd.addColorStop(0.3, SOUL); grd.addColorStop(1, "rgba(255,40,20,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 40, 40);
});
function groundPicture(w, h) {
  return sprite(w, h, (g, rc) => {
    g.fillStyle = GROUND; g.fillRect(0, 0, w, h);
    for (let i = 0; i < (w * h) / 2600; i++) { const x = Math.random() * w, y = Math.random() * h; rc.line(x, y, x + 5, y - 12, line({ stroke: "rgba(239,230,214,.14)", strokeWidth: 1, roughness: 1 })); }
    for (let i = 0; i < REAP.tombs; i++) {
      const x = Math.random() * w, y = Math.random() * h, s = 0.6 + Math.random() * 0.6;
      rc.path(`M${x - 14 * s} ${y + 18 * s} L${x - 14 * s} ${y - 4 * s} Q${x - 14 * s} ${y - 20 * s} ${x} ${y - 20 * s} Q${x + 14 * s} ${y - 20 * s} ${x + 14 * s} ${y - 4 * s} L${x + 14 * s} ${y + 18 * s} Z`, line({ stroke: "rgba(239,230,214,.35)", strokeWidth: 1.6 }));
    }
  });
}

// The graveyard itself: Kael, ghouls, scythes, souls. Who steers Kael, and whether he can be hurt, is the caller's.
//   mortal: ghouls cost hearts;  spawnEvery(t): seconds to the next ghoul;  blades(reaped): how many scythes;
//   onReap(total): a soul reached Kael.
function makeField(cv, { sfx = () => {}, mortal, spawnEvery, blades, onReap = () => {} }) {
  const g = cv.getContext("2d"), art = { kael: kaelSprite(), ghoul: ghoulSprite(), blade: bladeSprite(), soul: soulSprite() };
  const field = { W: 0, H: 0, scale: 1, ground: null, state: null };
  field.resize = (w, h) => {
    const dpr = Math.min(devicePixelRatio, 2); field.W = w; field.H = h;
    cv.width = w * dpr; cv.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    field.scale = Math.min(w, h) / REAP.refScreen; field.ground = groundPicture(w, h);
  };
  field.reset = () => {
    field.state = { t: 0, kael: { x: field.W / 2, y: field.H / 2, face: 1 }, enemies: [], souls: [], bursts: [], reaped: 0, hearts: REAP.hearts, hitAt: -9, spawnIn: 0, blades: blades(0) };
  };
  function spawn() {
    const { W, H, scale } = field, side = Math.floor(Math.random() * 4), m = 40;
    const x = side === 0 ? -m : side === 1 ? W + m : Math.random() * W, y = side === 2 ? -m : side === 3 ? H + m : Math.random() * H;
    const [lo, hi] = REAP.enemySpeed; field.state.enemies.push({ x, y, speed: (lo + Math.random() * (hi - lo)) * scale, phase: Math.random() * 6 });
  }
  // steer is Kael's wish this frame, as [dx, dy] (any length; 0,0 to stand)
  field.step = (dt, [dx, dy]) => {
    const { W, H, scale } = field, s = field.state, k = s.kael; s.t += dt;
    const len = Math.hypot(dx, dy) || 1, v = REAP.kaelSpeed * scale * dt;
    k.x = Math.min(W, Math.max(0, k.x + (dx / len) * v)); k.y = Math.min(H, Math.max(0, k.y + (dy / len) * v)); if (Math.abs(dx) > 0.05) k.face = Math.sign(dx);
    s.spawnIn -= dt;
    if (s.spawnIn <= 0) { spawn(); s.spawnIn = spawnEvery(s.t); }
    const reach = (REAP.scytheRadius + (s.blades - REAP.scytheBlades) * REAP.levelGrowth) * scale;
    const spots = Array.from({ length: s.blades }, (_, i) => { const a = s.t * REAP.scytheSpin + (i / s.blades) * Math.PI * 2; return { x: k.x + Math.cos(a) * reach, y: k.y + Math.sin(a) * reach, a }; });
    s.bladeSpots = spots;
    s.enemies = s.enemies.filter((e) => {
      const ex = k.x - e.x, ey = k.y - e.y, d = Math.hypot(ex, ey) || 1;
      e.x += (ex / d) * e.speed * dt; e.y += (ey / d) * e.speed * dt;
      if (spots.some((b) => Math.hypot(b.x - e.x, b.y - e.y) < (REAP.bladeHit + REAP.enemyRadius) * scale)) {
        s.souls.push({ x: e.x, y: e.y }); s.bursts.push({ x: e.x, y: e.y, t: 0 }); return false;
      }
      if (d < (REAP.kaelRadius + REAP.enemyRadius) * scale && s.t - s.hitAt > REAP.hitCooldown) {
        s.hitAt = s.t; e.x -= (ex / d) * REAP.knockback * scale; e.y -= (ey / d) * REAP.knockback * scale;
        if (mortal) { s.hearts -= 1; sfx("thud"); }
      }
      return true;
    });
    s.souls = s.souls.filter((soul) => {
      const sx = k.x - soul.x, sy = k.y - soul.y, d = Math.hypot(sx, sy) || 1;
      if (d < REAP.soulMagnet * scale) { soul.x += (sx / d) * REAP.soulPull * scale * dt; soul.y += (sy / d) * REAP.soulPull * scale * dt; }
      if (d < REAP.soulPickup * scale) { s.reaped += 1; s.blades = blades(s.reaped); sfx("chime"); onReap(s.reaped); return false; }
      return true;
    });
    s.bursts = s.bursts.filter((b) => (b.t += dt) < REAP.burstLife);
  };
  field.draw = () => {
    const { W, H, scale } = field, s = field.state, k = s.kael, sz = (n) => n * scale;
    g.drawImage(field.ground, 0, 0, W, H);
    s.souls.forEach((soul) => g.drawImage(art.soul, soul.x - sz(14), soul.y - sz(14), sz(28), sz(28)));
    s.enemies.forEach((e) => { const bob = Math.sin(s.t * 8 + e.phase) * sz(3); g.drawImage(art.ghoul, e.x - sz(22), e.y - sz(22) + bob, sz(44), sz(44)); });
    s.bursts.forEach((b) => { const p = b.t / REAP.burstLife; g.fillStyle = `rgba(255,70,40,${1 - p})`;
      for (let i = 0; i < REAP.burst; i++) { const a = (i / REAP.burst) * Math.PI * 2, r = sz(8 + p * 34); g.beginPath(); g.arc(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, sz(3), 0, Math.PI * 2); g.fill(); } });
    const hurt = mortal && s.t - s.hitAt < REAP.hitCooldown && Math.floor(s.t * 20) % 2 === 0;
    g.save(); g.translate(k.x, k.y); g.scale(k.face, 1); g.globalAlpha = hurt ? 0.35 : 1; g.drawImage(art.kael, -sz(26), -sz(34), sz(52), sz(62)); g.restore();
    (s.bladeSpots || []).forEach((b) => { g.save(); g.translate(b.x, b.y); g.rotate(b.a + Math.PI / 2); g.drawImage(art.blade, -sz(20), -sz(20), sz(40), sz(40)); g.restore(); });
  };
  return field;
}

// Kael on his own, for a page's background. Runs only while the canvas is on screen; with reduced motion, one still frame.
export function attractReap(cv, { onReap } = {}) {
  const field = makeField(cv, { mortal: false, spawnEvery: () => ATTRACT.spawnEvery, blades: () => ATTRACT.blades, onReap });
  const fit = () => { field.resize(cv.clientWidth, cv.clientHeight); };
  let raf = 0, last = 0, shown = false;
  const [sx, sy] = ATTRACT.wanderSpeed;
  function wander(dt) {
    const { W, H } = field, k = field.state.kael, t = field.state.t, r = Math.min(W, H) * ATTRACT.wander;
    const tx = W / 2 + Math.cos(t * sx) * r * 1.6, ty = H / 2 + Math.sin(t * sy * 1.3) * r;   // a slow figure of eight
    field.step(dt, [tx - k.x, ty - k.y]);
  }
  function frame(now) {
    wander(Math.min(ATTRACT.dtMax, (now - (last || now)) / 1000)); last = now; field.draw();
    raf = shown ? requestAnimationFrame(frame) : 0;
  }
  fit(); field.reset();
  for (let t = 0; t < ATTRACT.warmup; t += ATTRACT.dtMax) wander(ATTRACT.dtMax);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { field.draw(); return; }
  new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
    if (shown && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  }).observe(cv);
  addEventListener("resize", () => {   // phones fire this as the address bar slides; refit only when the canvas really changed size
    if (cv.clientWidth === field.W && cv.clientHeight === field.H) return;
    fit(); field.state.kael.x = field.W / 2; field.state.kael.y = field.H / 2;
  });
}

let running = null;   // the game in progress, so a second start is ignored

export function startReap({ sfx = () => {} } = {}) {
  if (running) return running;
  const root = document.getElementById("reap"), cv = document.getElementById("reap-canvas");
  const ui = { time: document.getElementById("reap-time"), souls: document.getElementById("reap-souls"), hearts: document.getElementById("reap-hearts"),
    tip: document.getElementById("reap-tip"), end: document.getElementById("reap-end"), title: document.getElementById("reap-title"), line: document.getElementById("reap-line"),
    again: document.getElementById("reap-again"), close: document.getElementById("reap-close") };
  const field = makeField(cv, {
    sfx, mortal: true,
    spawnEvery: (t) => REAP.spawnStart + (REAP.spawnEnd - REAP.spawnStart) * (t / REAP.seconds),   // more ghouls as the seconds run out
    blades: (reaped) => REAP.scytheBlades + Math.floor(reaped / REAP.levelAt),
    onReap: (reaped) => { if (reaped % REAP.levelAt === 0) { ui.tip.hidden = false; ui.tip.textContent = `Level up: +1 scythe (${field.state.blades})`; } },
  });
  let raf, done, last = 0, over = false;
  const keys = new Set(), pointer = { x: 0, y: 0, on: false };
  const size = () => field.resize(innerWidth, innerHeight);

  function reset() {
    field.reset(); over = false;
    pointer.x = field.W / 2; pointer.y = field.H / 2; ui.end.hidden = true; ui.tip.hidden = false; drawHud();
  }
  function drawHud() {
    const s = field.state;
    ui.time.textContent = Math.max(0, Math.ceil(REAP.seconds - s.t));
    ui.souls.textContent = `${s.reaped} ${s.reaped === 1 ? "soul" : "souls"}`;
    ui.hearts.textContent = "♥".repeat(s.hearts) + "♡".repeat(REAP.hearts - s.hearts);
  }
  // keys win, else he walks toward the pointer
  function steer() {
    const k = field.state.kael; let dx = 0, dy = 0;
    if (KEYS.left.some((key) => keys.has(key))) dx -= 1; if (KEYS.right.some((key) => keys.has(key))) dx += 1;
    if (KEYS.up.some((key) => keys.has(key))) dy -= 1; if (KEYS.down.some((key) => keys.has(key))) dy += 1;
    if (!dx && !dy && pointer.on) { const px = pointer.x - k.x, py = pointer.y - k.y, d = Math.hypot(px, py); if (d > 6) { dx = px / d; dy = py / d; } }
    return [dx, dy];
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (!over) {
      field.step(dt, steer()); drawHud();
      if (field.state.t >= REAP.seconds || field.state.hearts <= 0) finish();
    }
    field.draw();
    raf = requestAnimationFrame(frame);
  }
  function finish() {
    const s = field.state; over = true; drawHud(); ui.tip.hidden = true;
    ui.title.textContent = s.hearts <= 0 ? `The ghouls got Kael. ${s.reaped} souls.` : `You reaped ${s.reaped} souls.`;
    ui.line.textContent = `Kael needs ${(REAP.goal - s.reaped).toLocaleString("en-IN")} more. The rest are in the game.`;
    ui.end.hidden = false; ui.again.focus({ preventScroll: true });
  }
  // input
  const onKey = (e) => { const key = e.key.toLowerCase(); if (key === "escape") { close(); return; } if (e.type === "keydown") keys.add(key); else keys.delete(key); };
  const onMove = (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.on = true; };
  const onTouch = (e) => { const tch = e.touches[0]; if (tch) { pointer.x = tch.clientX; pointer.y = tch.clientY; pointer.on = true; } };
  function close() {
    cancelAnimationFrame(raf); root.hidden = true; document.body.classList.remove("reaping");
    removeEventListener("keydown", onKey); removeEventListener("keyup", onKey); removeEventListener("resize", size);
    cv.removeEventListener("pointermove", onMove); cv.removeEventListener("touchmove", onTouch); cv.removeEventListener("touchstart", onTouch);
    ui.again.onclick = ui.close.onclick = null; running = null; done();
  }
  running = new Promise((res) => { done = res; });
  addEventListener("keydown", onKey); addEventListener("keyup", onKey); addEventListener("resize", size);
  cv.addEventListener("pointermove", onMove); cv.addEventListener("touchmove", onTouch, { passive: true }); cv.addEventListener("touchstart", onTouch, { passive: true });
  ui.again.onclick = () => { ui.tip.textContent = TIP; reset(); };
  ui.close.onclick = close;
  root.hidden = false; document.body.classList.add("reaping");
  ui.tip.textContent = TIP;
  size(); reset(); last = 0; raf = requestAnimationFrame(frame);
  return running;
}
