/* ---------- 1. Shared helpers ---------- */
const root = document.documentElement;
const $ = (q) => document.querySelector(q);
const $$ = (q) => [...document.querySelectorAll(q)];
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const stillQuery = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 760px)').matches;
let paused = stillQuery.matches;

const mix = (a, b, k) => a + (b - a) * k;
const part = (t, from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const smooth = (k) => k * k * (3 - 2 * k);

// Match a canvas to its size on screen, sharp on high-resolution displays.
function fit(canvas) {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight, pen = canvas.getContext('2d');
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { pen, w, h };
}

// One soft glowing dot per colour, drawn once and reused for speed.
function makeGlow(colour, centre = '#fff') {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const fade = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, centre);
  fade.addColorStop(0.25, colour);
  fade.addColorStop(1, 'transparent');
  g.fillStyle = fade;
  g.fillRect(0, 0, 32, 32);
  return c;
}
const GLOWS = ['#ffffff', '#8ff0e2', '#ffa88c'].map((c) => makeGlow(c));

// Draw text on a hidden canvas, then hand out random points from inside its letters.
function pointsIn(w, h, drawText) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d', { willReadFrequently: true });
  drawText(g);
  const data = g.getImageData(0, 0, c.width, c.height).data, found = [];
  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) if (data[(y * c.width + x) * 4 + 3] > 128) found.push([x, y]);
  }
  return () => found[Math.floor(Math.random() * found.length)] || [w / 2, h / 2];
}

const titleFont = Promise.race([
  document.fonts.load('100px "Bebas Neue"'),
  new Promise((done) => setTimeout(done, 1500)),
]).catch(() => {});
const TITLE = getComputedStyle($('h1')).fontFamily;

/* ---------- 2. Star intro: star, initials, starfield, name ---------- */
function playIntro() {
  const splash = $('#splash');
  const { pen, w: W, h: H } = fit(splash.querySelector('canvas'));
  const cx = W / 2, cy = H / 2;
  let stars = null, clock = 0, before = 0, frame = 0, ended = false, fontReady = false;
  titleFont.then(() => { fontReady = true; });

  function makeStars() {
    const initial = pointsIn(W, H, (g) => {
      g.font = `${Math.min(320, W * 0.5)}px ${TITLE}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('DS', cx, cy);
    });
    // The name lands exactly on top of the real heading, so the stars turn into it.
    const name = pointsIn(W, H, (g) => {
      for (const line of $$('h1 span')) {
        const box = line.getBoundingClientRect(), style = getComputedStyle(line);
        g.font = `${style.fontSize} ${TITLE}`;
        g.letterSpacing = style.letterSpacing;
        const m = g.measureText('D');
        const up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
        g.fillText(line.textContent.toUpperCase(), box.left, box.top + (box.height - up - down) / 2 + up);
      }
    });
    stars = Array.from({ length: small ? 1500 : 3600 }, (_, i) => {
      const angle = Math.random() * Math.PI * 2, far = Math.sqrt(Math.random()) * 0.75 + 0.08;
      return {
        a: initial(), n: name(), fx: Math.cos(angle) * far * W, fy: Math.sin(angle) * far * H,
        depth: Math.random(), wait: Math.random() * 260, stays: i % 14 === 0,
        glow: GLOWS[i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0], size: 3 + Math.random() * 3.4, phase: Math.random() * 6.3,
      };
    });
  }

  function drawStar(grow, alpha) {
    pen.globalAlpha = alpha;
    pen.fillStyle = '#fff';
    const twinkle = 1 + Math.sin(performance.now() / 90) * 0.05;
    for (let i = 0; i < 8; i++) {
      const long = (i % 2 ? 0.26 : 1) * Math.min(W, H) * 0.2 * grow * twinkle;
      const angle = (i * Math.PI) / 4, wide = 3.2 * grow;
      pen.beginPath();
      pen.moveTo(cx + Math.cos(angle) * long, cy + Math.sin(angle) * long);
      pen.lineTo(cx + Math.cos(angle + 1.57) * wide, cy + Math.sin(angle + 1.57) * wide);
      pen.lineTo(cx + Math.cos(angle - 1.57) * wide, cy + Math.sin(angle - 1.57) * wide);
      pen.fill();
    }
    const r = 60 * grow;
    pen.drawImage(GLOWS[1], cx - r, cy - r, r * 2, r * 2);
  }

  function end(ms) {
    if (ended) return;
    ended = true;
    root.classList.replace('intro-on', 'intro-out');
    splash.style.transition = `opacity ${ms}ms ease-in-out`;
    splash.style.opacity = 0;
    splash.style.pointerEvents = 'none';
    removeEventListener('wheel', skip);
    removeEventListener('touchmove', skip);
    removeEventListener('keydown', onKey);
    setTimeout(() => { cancelAnimationFrame(frame); root.classList.remove('intro-out'); splash.remove(); }, ms);
  }
  const skip = () => end(250);
  const onKey = (e) => { if (e.key !== 'Tab' && e.key !== 'Shift') skip(); };
  $('#skip').addEventListener('click', skip);
  addEventListener('wheel', skip, { passive: true });
  addEventListener('touchmove', skip, { passive: true });
  addEventListener('keydown', onKey);

  function tick(now) {
    if (before) clock += Math.min(now - before, 100);
    before = now;
    if (!stars) {
      if (clock > 850 && !fontReady) clock = 850; // keep twinkling until the font is here
      if (clock > 850) makeStars();
    }
    const t = clock;
    pen.clearRect(0, 0, W, H);
    for (const s of stars || []) {
      const toInitials = smooth(part(t, 900 + s.wait, 1700 + s.wait));
      const toField = 1 - (1 - part(t, 2550 + s.wait / 3, 3500 + s.wait / 3)) ** 3;
      const toName = s.stays ? 0 : smooth(part(t, 3650 + s.wait, 4650 + s.wait));
      const drift = 1 + part(t, 2550, 5600) * (0.1 + s.depth * 0.5); // near stars fly past faster
      const x = mix(mix(mix(cx, s.a[0], toInitials), cx + s.fx * drift, toField), s.n[0], toName);
      const y = mix(mix(mix(cy, s.a[1], toInitials), cy + s.fy * drift, toField), s.n[1], toName);
      const inField = toField * (1 - toName);
      const r = s.size * mix(0.75, 0.55, toName) * (1 + inField * s.depth * 1.3); // finer dots make the name readable
      pen.globalAlpha = part(t, 880, 1150) * (0.7 + 0.3 * Math.sin(t / 170 + s.phase)) * (1 - inField * 0.45 * (1 - s.depth));
      pen.drawImage(s.glow, x - r, y - r, r * 2, r * 2);
    }
    const starFade = 1 - part(t, 1000, 1500);
    if (starFade > 0) drawStar(smooth(part(t, 0, 800)), starFade);
    pen.globalAlpha = 1;
    if (t > 5350) end(700);
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}
if (root.classList.contains('intro-on')) playIntro();

/* ---------- 3. Star sky behind the whole page ---------- */
const sky = $('#sky');
let skyBox = fit(sky), skyGlows = GLOWS, skyAlpha = 1;
const skyStars = Array.from({ length: small ? 80 : 190 }, (_, i) => ({
  x: Math.random(), y: Math.random(), z: 0.15 + Math.random() ** 2 * 0.85, phase: Math.random() * 6.3, c: i % 6 === 0 ? 2 : i % 2,
}));

function drawSky(now, scroll, speed) {
  const { pen, w, h } = skyBox;
  pen.clearRect(0, 0, w, h);
  for (const s of skyStars) {
    // Near stars move more than far ones when you scroll. That is what gives the depth.
    const y = (((s.y * (h + 60) - scroll * s.z * 0.45 - now * 0.004 * s.z) % (h + 60)) + h + 60) % (h + 60) - 30;
    const x = s.x * w + lean.x * s.z * 26;
    const r = 1.6 + s.z * 3.6;
    const stretch = Math.min(36, Math.abs(speed) * s.z * 0.2); // fast scrolling turns dots into streaks
    pen.globalAlpha = skyAlpha * (0.3 + 0.6 * s.z) * (0.75 + 0.25 * Math.sin(now / 600 + s.phase));
    pen.drawImage(skyGlows[s.c], x - r, y - r - stretch / 2, r * 2, r * 2 + stretch);
  }
}

/* ---------- 4. Finale: the stars gather into words in Contact ---------- */
const finale = $('#finale');
let finaleBox = null, finaleStars = [];
function makeFinale() {
  finaleBox = fit(finale);
  const { w, h } = finaleBox;
  const lines = w < 620 ? ["LET'S", 'TALK'] : ["LET'S TALK"];
  const size = Math.min((h * 0.8) / lines.length, w / (lines.length > 1 ? 2.1 : 3.9));
  const inWords = pointsIn(w, h, (g) => {
    g.font = `${size}px ${TITLE}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((line, i) => g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 0.9 + size * 0.05));
  });
  finaleStars = Array.from({ length: small ? 1300 : 3000 }, (_, i) => ({
    to: inWords(), x: Math.random() * w, y: Math.random() * h, stays: i % 16 === 0,
    wait: Math.random() * 0.25, glow: GLOWS[i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0], r: 1.7 + Math.random() * 1.7, phase: Math.random() * 6.3,
  }));
}
function drawFinale(now, done) {
  const { pen, w, h } = finaleBox;
  pen.clearRect(0, 0, w, h);
  for (const s of finaleStars) {
    const k = s.stays ? 0 : smooth(part(done, 0.35 + s.wait, 0.7 + s.wait));
    pen.globalAlpha = mix(0.4, 0.95, k) * (0.75 + 0.25 * Math.sin(now / 260 + s.phase));
    pen.drawImage(s.glow, mix(s.x, s.to[0], k) - s.r, mix(s.y, s.to[1], k) - s.r, s.r * 2, s.r * 2);
  }
}

/* ---------- 5. 3D skills globe ---------- */
const LABELS = ['Python', 'RAG', 'TensorFlow', 'SHAP', 'FastAPI', 'Gemini API', 'Scikit-learn', 'Pandas', 'ChromaDB', 'SQL', 'NumPy', 'Java'];
const globe = $('#network');
let globeBox = fit(globe), accent = '', ink = '';
let spin = 0.4, aimX = 0, aimY = 0, turnX = 0, turnY = 0;

// Spread dots evenly over a ball, using the golden angle.
const ball = (count) => Array.from({ length: count }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / count;
  const r = Math.sqrt(1 - y * y);
  return { x: Math.cos(i * 2.399963) * r, y, z: Math.sin(i * 2.399963) * r, label: '' };
});
const points = ball(small ? 70 : 100);
// Give each skill its own area of the ball, on the nearest free dot.
ball(LABELS.length).forEach((spot, i) => {
  const gap = (p) => (p.label ? 9 : Math.hypot(p.x - spot.x, p.y - spot.y, p.z - spot.z));
  points.reduce((best, p) => (gap(p) < gap(best) ? p : best)).label = LABELS[i];
});
const links = [];
points.forEach((p, a) => points.forEach((q, b) => {
  if (b > a && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < (small ? 0.48 : 0.4)) links.push([a, b]);
}));

function drawGlobe() {
  const { pen, w, h } = globeBox;
  const radius = Math.min(w, h) * 0.39;
  const ay = spin + turnX * 0.9, ax = 0.3 + turnY * 0.6;
  const sinY = Math.sin(ay), cosY = Math.cos(ay), sinX = Math.sin(ax), cosX = Math.cos(ax);
  // Rotate every dot, then shrink the far ones to give depth.
  const flat = points.map((p) => {
    const x = p.x * cosY + p.z * sinY, z1 = p.z * cosY - p.x * sinY;
    const y = p.y * cosX - z1 * sinX, z = p.y * sinX + z1 * cosX, scale = 3 / (3 + z);
    return { x: w / 2 + x * radius * scale, y: h / 2 + y * radius * scale, near: (1 - z) / 2, label: p.label };
  });
  pen.clearRect(0, 0, w, h);
  pen.strokeStyle = pen.fillStyle = accent;
  for (const [a, b] of links) {
    pen.globalAlpha = 0.05 + 0.4 * ((flat[a].near + flat[b].near) / 2) ** 2;
    pen.beginPath();
    pen.moveTo(flat[a].x, flat[a].y);
    pen.lineTo(flat[b].x, flat[b].y);
    pen.stroke();
  }
  for (const p of flat) {
    pen.globalAlpha = 0.15 + 0.85 * p.near;
    pen.beginPath();
    pen.arc(p.x, p.y, (p.label ? 2.6 : 1) + 2.8 * p.near, 0, Math.PI * 2);
    pen.fill();
  }
  pen.fillStyle = ink;
  pen.font = `500 ${small ? 15 : 17}px Geist, system-ui, sans-serif`;
  pen.textBaseline = 'middle';
  for (const p of flat) {
    if (!p.label || p.near < 0.5) continue; // names on the far side stay hidden
    pen.globalAlpha = Math.min(1, (p.near - 0.5) * 4);
    const wide = pen.measureText(p.label).width;
    pen.fillText(p.label, p.x + 12 + wide > w ? p.x - 12 - wide : p.x + 12, p.y);
  }
  pen.globalAlpha = 1;
}

/* ---------- 6. Light and dark mode ---------- */
const themeButton = $('#theme');
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : darkQuery.matches);
function applyTheme() {
  themeButton.setAttribute('aria-label', `Switch to ${isDark() ? 'light' : 'dark'} mode`);
  accent = getComputedStyle(globe).color;
  ink = getComputedStyle(document.body).color;
  skyGlows = isDark() ? GLOWS : ['#5fb5ad', '#8fcfc8', '#f0a58d'].map((c) => makeGlow(c, c));
  skyAlpha = isDark() ? 0.9 : 0.4;
  paint();
}
themeButton.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  applyTheme();
});
darkQuery.addEventListener('change', applyTheme);

/* ---------- 7. Get the page ready for scroll animations ---------- */
for (const row of $$('.dots')) {
  for (let i = 0; i < 15; i++) {
    const dot = document.createElement('i');
    dot.style.setProperty('--n', i);
    if (i < Number(row.dataset.on)) dot.className = 'on';
    row.append(dot);
  }
}

const about = $('.about'), words = [];
if (!stillQuery.matches) {
  // Split section headings into letters, so each letter can swing up on its own.
  for (const h of $$('.top h2')) {
    const text = h.textContent;
    let n = 0;
    h.setAttribute('aria-label', text);
    h.replaceChildren(...text.split(' ').flatMap((word, i) => {
      const w = document.createElement('span');
      w.className = 'word';
      w.ariaHidden = 'true';
      for (const ch of word) {
        const l = document.createElement('span');
        l.className = 'letter';
        l.textContent = ch;
        l.style.setProperty('--n', n++);
        w.append(l);
      }
      return i ? [' ', w] : [w];
    }));
  }
  // Split the About text into words, so it lights up as you read.
  about.replaceChildren(...about.textContent.split(' ').flatMap((word) => {
    const w = document.createElement('span');
    w.textContent = word;
    words.push(w);
    return [w, ' '];
  }));

  const waiting = [...$$('.top h2'), ...$$('.pop'), ...$$('.dots')];
  const counters = $$('[data-count]');
  for (const el of waiting) el.classList.add('wait');
  for (const group of $$('.grid, .facts, .two')) [...group.children].forEach((el, i) => el.style.setProperty('--d', `${(i % 4) * 0.09}s`));

  const shower = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      shower.unobserve(target);
      if (target.dataset.count) countUp(target);
      else target.classList.add('in');
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const el of [...waiting, ...counters]) shower.observe(el);
  document.addEventListener('focusin', (e) => e.target.closest('.wait')?.classList.add('in'));
}

function countUp(el) {
  const goal = Number(el.dataset.count), places = el.dataset.count.split('.')[1].length, from = performance.now();
  (function step(now) {
    const k = part(now - from, 0, 1300);
    el.textContent = (goal * (1 - (1 - k) ** 3)).toFixed(places);
    if (k < 1) requestAnimationFrame(step);
  })(from);
}

// Project cards slide over each other, but only when each one fits on the screen.
const pile = $('.pile'), projects = $$('.project');
projects.forEach((card, i) => card.style.setProperty('--i', i));
function checkPile() {
  const fits = innerWidth > 960 && projects.every((card) => card.offsetHeight < innerHeight - 112);
  pile.classList.toggle('sticks', fits && !stillQuery.matches);
}

/* ---------- 8. One loop runs everything that follows the scroll ---------- */
const bar = $('.progress'), path = $('.path'), heroIn = $('.hero-in'), contact = $('#contact');
const menuLinks = $$('#menu a'), sections = menuLinks.map((a) => $(a.hash));
const lean = { x: 0, y: 0, aimX: 0 };
let glide = scrollY, last = performance.now(), clock = 0;
const seen = (el) => { const b = el.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; };

function paint() {
  const now = clock, H = innerHeight;
  drawSky(now, glide, scrollY - glide);
  bar.style.transform = `scaleX(${part(glide, 0, root.scrollHeight - H)})`;
  if (seen(globe)) drawGlobe();
  if (finaleBox && seen(finale)) {
    const b = contact.getBoundingClientRect();
    drawFinale(now, stillQuery.matches ? 1 : part(H - b.top, 0, Math.min(b.height, H)));
  }

  const current = sections.findLast((s) => s.getBoundingClientRect().top < H * 0.45);
  const atEnd = scrollY + H > root.scrollHeight - 4;
  menuLinks.forEach((a, i) => {
    if (sections[i] === (atEnd ? contact : current)) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  if (stillQuery.matches) return;

  // The name moves toward you and fades as you leave the intro.
  const left = part(glide, 0, H * 0.55);
  heroIn.style.transform = left ? `translateY(${(glide * 0.25).toFixed(1)}px) scale(${(1 + left * 0.35).toFixed(3)})` : '';
  heroIn.style.opacity = 1 - left;
  heroIn.style.visibility = left === 1 ? 'hidden' : '';

  const p = path.getBoundingClientRect();
  path.style.setProperty('--done', part(H * 0.7 - p.top, 0, p.height).toFixed(3));

  const a = about.getBoundingClientRect();
  const read = part(H * 0.88 - a.top, 0, a.height + H * 0.22) * (words.length + 6);
  words.forEach((w, i) => { w.style.opacity = mix(0.22, 1, part(read - i, 0, 6)).toFixed(2); });

  if (pile.classList.contains('sticks')) {
    // A card shrinks a little while the next one covers it.
    projects.forEach((card, i) => {
      const next = projects[i + 1];
      const cover = next ? part(H - next.getBoundingClientRect().top, 0, H - 90) : 0;
      card.style.scale = (1 - cover * 0.05).toFixed(3);
      card.style.setProperty('--show', (1 - cover ** 4).toFixed(2));
    });
  } else for (const card of projects) { card.style.scale = ''; card.style.removeProperty('--show'); }
}

function loop(now) {
  const step = Math.min(now - last, 50) / 16.7; // same speed on every screen
  last = now;
  const moving = Math.abs(scrollY - glide) > 0.3;
  glide = moving && !stillQuery.matches ? mix(glide, scrollY, Math.min(1, 0.13 * step)) : scrollY; // follow the scroll softly
  if (!paused) {
    clock += step * 16.7;
    spin += 0.003 * step;
    turnX += (aimX - turnX) * 0.06 * step;
    turnY += (aimY - turnY) * 0.06 * step;
    lean.x += (lean.aimX - lean.x) * 0.05 * step;
  }
  if (!paused || moving || dirty) paint();
  dirty = false;
  requestAnimationFrame(loop);
}
let dirty = true;
addEventListener('scroll', () => { dirty = true; }, { passive: true });

function resize() {
  skyBox = fit(sky);
  globeBox = fit(globe);
  makeFinale();
  checkPile();
  dirty = true;
}
let resizeTimer = 0, lastWidth = innerWidth;
addEventListener('resize', () => {
  // Phones fire this when the address bar hides. Only a real change needs new stars.
  if (small && innerWidth === lastWidth) return;
  lastWidth = innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(resize, 120);
});
applyTheme();
titleFont.then(() => { resize(); requestAnimationFrame(loop); });
document.fonts.ready.then(checkPile);

/* ---------- 9. Mouse, buttons and phone menu ---------- */
const motionButtons = $$('.motion');
function setPaused(value) {
  paused = value;
  root.classList.toggle('still', paused);
  for (const b of motionButtons) b.textContent = paused ? 'Play motion' : 'Pause motion';
}
setPaused(paused);
for (const b of motionButtons) b.addEventListener('click', () => setPaused(!paused));
stillQuery.addEventListener('change', () => location.reload());

const canTilt = (e) => e.pointerType === 'mouse' && !stillQuery.matches && !paused;
const place = (el, e) => {
  const b = el.getBoundingClientRect();
  return { x: (e.clientX - b.left) / b.width - 0.5, y: (e.clientY - b.top) / b.height - 0.5 };
};
addEventListener('pointermove', (e) => { if (canTilt(e)) lean.aimX = 0.5 - e.clientX / innerWidth; }, { passive: true });

const hero = $('.hero'), rings = $('.hero .orbits');
hero.addEventListener('pointermove', (e) => {
  if (!canTilt(e)) return;
  const at = place(hero, e);
  rings.style.setProperty('--ry', `${(at.x * 44).toFixed(1)}deg`);
  rings.style.setProperty('--rx', `${(-at.y * 44).toFixed(1)}deg`);
});

globe.addEventListener('pointermove', (e) => {
  if (!canTilt(e)) return;
  const at = place(globe, e);
  aimX = at.x * 2;
  aimY = at.y * 2;
});
globe.addEventListener('pointerleave', () => { aimX = aimY = 0; });

for (const card of $$('[data-tilt]')) {
  const most = card.classList.contains('project') ? 3 : 14; // degrees; wide cards need less
  card.addEventListener('pointermove', (e) => {
    if (!canTilt(e)) return;
    const at = place(card, e);
    card.style.setProperty('--mx', `${((at.x + 0.5) * 100).toFixed(1)}%`);
    card.style.setProperty('--my', `${((at.y + 0.5) * 100).toFixed(1)}%`);
    card.style.transform = `perspective(1100px) rotateX(${(-at.y * most).toFixed(2)}deg) rotateY(${(at.x * most).toFixed(2)}deg)`;
  });
  card.addEventListener('pointerleave', () => { card.style.transform = ''; });
}

const menu = $('#menu'), openButton = $('#open');
function setMenu(open) {
  menu.classList.toggle('open', open);
  openButton.setAttribute('aria-expanded', open);
}
openButton.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); openButton.focus(); }
});
