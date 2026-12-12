(() => {
  'use strict';

  // ---------- Hằng số ----------
  const COLORS = { U: '#ffffff', D: '#ffd500', F: '#009b48', B: '#0046ad', R: '#b71234', L: '#ff5800' };

  // Hệ tọa độ logic: x phải, y lên, z hướng về người xem (tay phải).
  const FACES = [
    { name: 'R', n: [1, 0, 0], css: 'rotateY(90deg)' },
    { name: 'L', n: [-1, 0, 0], css: 'rotateY(-90deg)' },
    { name: 'U', n: [0, 1, 0], css: 'rotateX(90deg)' },
    { name: 'D', n: [0, -1, 0], css: 'rotateX(-90deg)' },
    { name: 'F', n: [0, 0, 1], css: '' },
    { name: 'B', n: [0, 0, -1], css: 'rotateY(180deg)' },
  ];

  // q > 0: quay ngược chiều kim đồng hồ quanh trục dương (quy tắc bàn tay phải).
  const MOVES = {
    U: { axis: 1, layer: 1, q: -1 },
    D: { axis: 1, layer: -1, q: 1 },
    R: { axis: 0, layer: 1, q: -1 },
    L: { axis: 0, layer: -1, q: 1 },
    F: { axis: 2, layer: 1, q: -1 },
    B: { axis: 2, layer: -1, q: 1 },
    M: { axis: 0, layer: 0, q: 1 },
    E: { axis: 1, layer: 0, q: 1 },
    S: { axis: 2, layer: 0, q: -1 },
    X: { axis: 0, layer: null, q: -1 },
    Y: { axis: 1, layer: null, q: -1 },
    Z: { axis: 2, layer: null, q: -1 },
  };
  const FACE_LETTERS = ['U', 'D', 'L', 'R', 'F', 'B'];
  const FACE_AXIS = { U: 1, D: 1, L: 0, R: 0, F: 2, B: 2 };
  const BUTTON_LETTERS = ['U', 'D', 'L', 'R', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z'];
  const SCRAMBLE_LENGTH = 20;
  const DEG = Math.PI / 180;
  const HALF_PI = Math.PI / 2;
  const STORAGE_KEY = 'rubik.stats';
  const SPEED_KEY = 'rubik.speed';

  // ---------- Toán ma trận 3x3 (hàng chính) ----------
  const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  function mul3(A, B) {
    const C = new Array(9);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
      }
    }
    return C;
  }

  function mulv(A, v) {
    return [
      A[0] * v[0] + A[1] * v[1] + A[2] * v[2],
      A[3] * v[0] + A[4] * v[1] + A[5] * v[2],
      A[6] * v[0] + A[7] * v[1] + A[8] * v[2],
    ];
  }

  function rotMat(axis, th) {
    const c = Math.cos(th), s = Math.sin(th);
    if (axis === 0) return [1, 0, 0, 0, c, -s, 0, s, c];
    if (axis === 1) return [c, 0, s, 0, 1, 0, -s, 0, c];
    return [c, -s, 0, s, c, 0, 0, 0, 1];
  }

  const roundAll = (a) => a.map(Math.round);

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const scene = $('scene');
  const cubeEl = $('cube');

  // ---------- Trạng thái khối ----------
  const cubies = [];
  let SIZE = 90;

  function buildCube() {
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue;
          const id = cubies.length;
          const el = document.createElement('div');
          el.className = 'cubie';
          const outer = [];
          FACES.forEach((f, fi) => {
            const faceEl = document.createElement('div');
            faceEl.className = 'face';
            faceEl.style.transform = `${f.css} translateZ(calc(var(--s) / 2))`.trim();
            const dot = x * f.n[0] + y * f.n[1] + z * f.n[2];
            if (dot === 1) {
              const st = document.createElement('div');
              st.className = 'sticker';
              st.style.setProperty('--c', COLORS[f.name]);
              faceEl.appendChild(st);
              faceEl.dataset.outer = '1';
              outer.push(fi);
            }
            faceEl.dataset.cubie = String(id);
            faceEl.dataset.face = String(fi);
            el.appendChild(faceEl);
          });
          cubeEl.appendChild(el);
          cubies.push({ id, el, init: [x, y, z], pos: [x, y, z], rot: IDENT.slice(), outer });
        }
      }
    }
  }

  const inLayer = (c, axis, layer) => layer === null || c.pos[axis] === layer;

  function resetCubeState() {
    for (const c of cubies) {
      c.pos = c.init.slice();
      c.rot = IDENT.slice();
    }
  }

  function commit(m) {
    if (!m.q) return;
    const R = rotMat(m.axis, m.q * HALF_PI);
    for (const c of cubies) {
      if (!inLayer(c, m.axis, m.layer)) continue;
      c.pos = roundAll(mulv(R, c.pos));
      c.rot = roundAll(mul3(R, c.rot));
    }
  }

  function isSolved() {
    const seen = {};
    for (const c of cubies) {
      for (const fi of c.outer) {
        const key = roundAll(mulv(c.rot, FACES[fi].n)).join(',');
        const color = COLORS[FACES[fi].name];
        if (seen[key] === undefined) seen[key] = color;
        else if (seen[key] !== color) return false;
      }
    }
    return true;
  }

  // ---------- Hiển thị ----------
  let anim = null; // { axis, layer, angle }
  let yaw = -35, pitch = -25;
  const DEFAULT_VIEW = { yaw: -35, pitch: -25 };

  function cssMatrix(m, p) {
    const f = (v) => v.toFixed(4);
    const g = (i, j) => m[i * 3 + j] * (i === 1 ? -1 : 1) * (j === 1 ? -1 : 1);
    return `matrix3d(${f(g(0, 0))},${f(g(1, 0))},${f(g(2, 0))},0,` +
      `${f(g(0, 1))},${f(g(1, 1))},${f(g(2, 1))},0,` +
      `${f(g(0, 2))},${f(g(1, 2))},${f(g(2, 2))},0,` +
      `${f(p[0] * SIZE)},${f(-p[1] * SIZE)},${f(p[2] * SIZE)},1)`;
  }

  function render() {
    const R = anim ? rotMat(anim.axis, anim.angle) : null;
    for (const c of cubies) {
      let pos = c.pos, rot = c.rot;
      if (R && inLayer(c, anim.axis, anim.layer)) {
        pos = mulv(R, pos);
        rot = mul3(R, rot);
      }
      c.el.style.transform = cssMatrix(rot, pos);
    }
  }

  function applyView() {
    cubeEl.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg)`;
  }

  function layout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    SIZE = Math.max(36, Math.min(120, Math.min(w, h) / 5.1));
    cubeEl.style.setProperty('--s', SIZE + 'px');
    scene.style.perspective = SIZE * 14 + 'px';
    render();
  }

  // Chiếu vector logic lên màn hình (x phải, y xuống) theo góc nhìn hiện tại.
  function project(v) {
    const x = v[0], y = -v[1], z = v[2];
    const cy = Math.cos(yaw * DEG), sy = Math.sin(yaw * DEG);
    const cx = Math.cos(pitch * DEG), sx = Math.sin(pitch * DEG);
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * cx - z1 * sx;
    return [x1, y2];
  }

  // ---------- Notation ----------
  function parseMove(tok) {
    const m = /^([UDLRFBMES]|[xyz])(['2]?)$/.exec(tok);
    if (!m) return null;
    const base = MOVES[m[1].toUpperCase()];
    let q = base.q;
    if (m[2] === "'") q = -q;
    else if (m[2] === '2') q = 2;
    return { axis: base.axis, layer: base.layer, q };
  }

  // ---------- Hàng đợi nước đi và animation ----------
  const queue = [];
  let current = null;
  let speed = 6;

  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  function enqueue(item) {
    queue.push(item);
    pump();
  }

  function pump() {
    if (current || !queue.length) return;
    const it = (current = queue.shift());
    const from = it.from || 0;
    const to = it.q * HALF_PI;
    let dur;
    if (it.dur !== undefined) {
      dur = it.dur;
    } else {
      const base = (520 - speed * 45) / (1 + queue.length * 0.6);
      if (from) dur = base * Math.max(0.3, Math.min(1.4, Math.abs(to - from) / HALF_PI));
      else dur = base * (Math.abs(it.q) > 1 ? 1.4 : 1);
    }
    dur = Math.max(30, dur);
    const t0 = performance.now();
    anim = { axis: it.axis, layer: it.layer, angle: from };

    const step = (now) => {
      if (current !== it) return;
      const p = Math.min(1, (now - t0) / dur);
      anim.angle = from + (to - from) * (from ? easeOut(p) : easeInOut(p));
      render();
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        commit(it);
        anim = null;
        current = null;
        render();
        onMoveDone(it);
        pump();
      }
    };
    requestAnimationFrame(step);
  }

  function cancelAll() {
    queue.length = 0;
    current = null;
    anim = null;
    pendingScramble = 0;
    render();
  }

  // ---------- Trạng thái game ----------
  let state = 'idle'; // idle | scrambling | ready | playing | solved
  let pendingScramble = 0;
  let moves = 0;
  let history = [];
  let timerStart = 0;
  let elapsed = 0;
  let timerId = null;
  let doublePending = false;
  let stats = loadStats();

  const hudTime = $('hud-time');
  const hudMoves = $('hud-moves');
  const hudBest = $('hud-best');
  const hudBestMoves = $('hud-best-moves');
  const statusEl = $('status');
  const winEl = $('win');

  const STATUS_TEXT = {
    idle: 'Chơi tự do — nhấn Space để xáo trộn và bấm giờ',
    scrambling: 'Đang xáo trộn…',
    ready: 'Đã xáo trộn — thực hiện nước đi đầu tiên để bắt đầu bấm giờ',
    playing: 'Đang giải…',
    solved: 'Hoàn thành! Nhấn Space để chơi ván mới',
  };

  function setState(s) {
    state = s;
    statusEl.textContent = STATUS_TEXT[s];
  }

  function formatTime(ms) {
    const total = Math.floor(ms / 10);
    const cs = total % 100;
    const sec = Math.floor(total / 100) % 60;
    const min = Math.floor(total / 6000);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(min)}:${p(sec)}.${p(cs)}`;
  }

  function loadStats() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (s && typeof s === 'object') return { best: s.best ?? null, bestMoves: s.bestMoves ?? null };
    } catch (e) { /* bỏ qua */ }
    return { best: null, bestMoves: null };
  }

  function saveStats() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stats)); } catch (e) { /* bỏ qua */ }
  }

  function updateHud() {
    hudMoves.textContent = String(moves);
    hudBest.textContent = stats.best === null ? '--' : formatTime(stats.best);
    hudBestMoves.textContent = stats.bestMoves === null ? '--' : String(stats.bestMoves);
  }

  function updateTime() {
    hudTime.textContent = formatTime(timerStart ? performance.now() - timerStart : elapsed);
  }

  function startTimer() {
    timerStart = performance.now();
    elapsed = 0;
    clearInterval(timerId);
    timerId = setInterval(updateTime, 40);
    setState('playing');
  }

  function stopTimer() {
    if (timerStart) elapsed = performance.now() - timerStart;
    timerStart = 0;
    clearInterval(timerId);
    timerId = null;
    updateTime();
  }

  function setDouble(v) {
    doublePending = v;
    $('double-badge').hidden = !v;
  }

  function win() {
    stopTimer();
    setState('solved');
    const parts = [`Thời gian ${formatTime(elapsed)} · ${moves} nước`];
    if (stats.best === null || elapsed < stats.best) {
      stats.best = elapsed;
      parts.push('Kỷ lục thời gian mới!');
    }
    if (stats.bestMoves === null || moves < stats.bestMoves) {
      stats.bestMoves = moves;
      parts.push('Kỷ lục số nước mới!');
    }
    saveStats();
    updateHud();
    $('win-text').innerHTML = parts.join('<br>');
    winEl.hidden = false;
  }

  function onMoveDone(it) {
    if (it.scramble) {
      pendingScramble--;
      if (pendingScramble <= 0) {
        pendingScramble = 0;
        setState('ready');
      }
    }
    if (!current && !queue.length && state === 'playing' && isSolved()) win();
  }

  // ---------- Hành động của người chơi ----------
  const isDragging = () => drag && drag.mode === 'layer';
  const canInput = () => state !== 'scrambling' && !isDragging();

  function userMove(m, from) {
    const isLayer = m.layer !== null;
    if (isLayer) {
      if (state === 'solved') {
        winEl.hidden = true;
        moves = 0;
        elapsed = 0;
        updateTime();
        setState('idle');
      }
      if (state === 'ready') startTimer();
      moves++;
    }
    history.push({ axis: m.axis, layer: m.layer, q: m.q, counted: isLayer });
    updateHud();
    enqueue({ axis: m.axis, layer: m.layer, q: m.q, from, user: true });
  }

  function doMove(tok) {
    if (!canInput()) return;
    const m = parseMove(tok);
    if (m) userMove(m);
  }

  function undo() {
    if (!canInput()) return;
    const h = history.pop();
    if (!h) return;
    if (h.counted && moves > 0) moves--;
    updateHud();
    enqueue({ axis: h.axis, layer: h.layer, q: -h.q, undo: true });
  }

  function makeScramble() {
    const seq = [];
    let last = null, secondLast = null;
    while (seq.length < SCRAMBLE_LENGTH) {
      const f = FACE_LETTERS[Math.floor(Math.random() * 6)];
      if (f === last) continue;
      if (last && FACE_AXIS[f] === FACE_AXIS[last] && f === secondLast) continue;
      secondLast = last;
      last = f;
      seq.push(f + ['', "'", '2'][Math.floor(Math.random() * 3)]);
    }
    return seq;
  }

  function resetGameVars() {
    stopTimer();
    elapsed = 0;
    moves = 0;
    history = [];
    winEl.hidden = true;
    setDouble(false);
    updateTime();
    updateHud();
  }

  function scramble() {
    cancelAll();
    resetGameVars();
    const seq = makeScramble();
    setState('scrambling');
    pendingScramble = seq.length;
    for (const tok of seq) {
      const m = parseMove(tok);
      enqueue({ axis: m.axis, layer: m.layer, q: m.q, scramble: true, dur: 90 });
    }
  }

  function resetCube() {
    cancelAll();
    resetCubeState();
    resetGameVars();
    setState('idle');
    render();
  }

  // ---------- Bàn phím ----------
  const keysDown = new Set();
  let viewLoop = false;
  let lastFrame = 0;

  function startViewLoop() {
    if (viewLoop) return;
    viewLoop = true;
    lastFrame = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - lastFrame) / 1000);
      lastFrame = now;
      const v = 110 * dt;
      if (keysDown.has('ArrowLeft')) yaw -= v;
      if (keysDown.has('ArrowRight')) yaw += v;
      if (keysDown.has('ArrowUp')) pitch += v;
      if (keysDown.has('ArrowDown')) pitch -= v;
      applyView();
      if (keysDown.size) requestAnimationFrame(tick);
      else viewLoop = false;
    };
    requestAnimationFrame(tick);
  }

  function toggleHelp(show) {
    const help = $('help');
    help.hidden = show === undefined ? !help.hidden : !show;
  }

  document.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;
    const code = e.code;

    if ((e.ctrlKey || e.metaKey) && code === 'KeyZ') {
      e.preventDefault();
      undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (code.startsWith('Arrow')) {
      e.preventDefault();
      keysDown.add(code);
      startViewLoop();
      return;
    }

    if (code === 'Escape') {
      if (!$('help').hidden) toggleHelp(false);
      else if (doublePending) setDouble(false);
      else resetCube();
      return;
    }
    if (code === 'KeyH') { toggleHelp(); return; }
    if (!$('help').hidden) return;

    if (code === 'Space') {
      e.preventDefault();
      if (!e.repeat) scramble();
      return;
    }
    if (code === 'Backspace') {
      e.preventDefault();
      undo();
      return;
    }
    if (code === 'Home') {
      yaw = DEFAULT_VIEW.yaw;
      pitch = DEFAULT_VIEW.pitch;
      applyView();
      return;
    }
    if (code === 'Digit2' || code === 'Numpad2') {
      if (!e.repeat) setDouble(!doublePending);
      return;
    }

    const m = /^Key([A-Z])$/.exec(code);
    if (m && 'UDLRFBMESXYZ'.includes(m[1])) {
      e.preventDefault();
      if (e.repeat) return;
      const letter = 'XYZ'.includes(m[1]) ? m[1].toLowerCase() : m[1];
      const suffix = doublePending ? '2' : e.shiftKey ? "'" : '';
      setDouble(false);
      doMove(letter + suffix);
    }
  });

  document.addEventListener('keyup', (e) => {
    keysDown.delete(e.code);
  });

  window.addEventListener('blur', () => keysDown.clear());

  // ---------- Kéo thả bằng chuột / cảm ứng ----------
  let drag = null;

  stage.addEventListener('pointerdown', (e) => {
    if (drag) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* bỏ qua */ }
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, lastX: e.clientX, lastY: e.clientY, mode: 'view' };

    const face = e.target.closest ? e.target.closest('.face') : null;
    const idle = !current && !queue.length && state !== 'scrambling';
    if (face && face.dataset.outer && idle && $('help').hidden) {
      const c = cubies[Number(face.dataset.cubie)];
      const f = FACES[Number(face.dataset.face)];
      drag.mode = 'pending';
      drag.cubie = c;
      drag.normal = roundAll(mulv(c.rot, f.n));
    }
  });

  function chooseLayerDrag(dx, dy) {
    const n = drag.normal;
    const nAxis = n.findIndex((v) => v !== 0);
    let best = null;
    for (let a = 0; a < 3; a++) {
      if (a === nAxis) continue;
      const e = [0, 0, 0];
      e[a] = 1;
      const s = project(e);
      const len2 = s[0] * s[0] + s[1] * s[1];
      const dot = s[0] * dx + s[1] * dy;
      const score = Math.abs(dot) / Math.sqrt(Math.max(len2, 1e-6));
      if (!best || score > best.score) best = { a, s, len2, score, sign: Math.sign(dot) || 1 };
    }
    const t = [0, 0, 0];
    t[best.a] = best.sign;
    const r = cross(n, t);
    const rotAxis = r.findIndex((v) => v !== 0);
    drag.mode = 'layer';
    drag.axis = rotAxis;
    drag.rotSign = r[rotAxis];
    drag.layer = drag.cubie.pos[rotAxis];
    drag.s = best.s;
    drag.len2 = Math.max(best.len2, 0.12);
    drag.tsign = best.sign;
  }

  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;

    if (drag.mode === 'view') {
      yaw += (e.clientX - drag.lastX) * 0.5;
      pitch -= (e.clientY - drag.lastY) * 0.5;
      applyView();
    } else if (drag.mode === 'pending') {
      if (Math.hypot(dx, dy) >= 8) chooseLayerDrag(dx, dy);
    }

    if (drag.mode === 'layer') {
      const along = ((dx * drag.s[0] + dy * drag.s[1]) / (drag.len2 * SIZE)) * drag.tsign;
      anim = { axis: drag.axis, layer: drag.layer, angle: drag.rotSign * along * 45 * DEG };
      render();
    }
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.mode !== 'layer' || !anim) return;

    const a = anim.angle;
    const quarter = a / HALF_PI;
    const q = Math.abs(quarter) < 0.33 ? 0 : Math.sign(quarter) * Math.max(1, Math.round(Math.abs(quarter)));
    const m = { axis: d.axis, layer: d.layer, q };
    anim = null;
    if (q === 0) enqueue({ axis: m.axis, layer: m.layer, q: 0, from: a });
    else userMove(m, a);
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  // ---------- Giao diện ----------
  function buildMoveButtons() {
    const box = $('move-buttons');
    for (const letter of BUTTON_LETTERS) {
      const group = document.createElement('div');
      group.className = 'move-group';
      for (const suffix of ['', "'", '2']) {
        const b = document.createElement('button');
        b.textContent = letter + suffix;
        b.dataset.move = letter + suffix;
        group.appendChild(b);
      }
      box.appendChild(group);
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) doMove(b.dataset.move);
    });
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('button') : null;
    if (b) b.blur();
  });

  $('btn-scramble').addEventListener('click', scramble);
  $('btn-win-again').addEventListener('click', scramble);
  $('btn-undo').addEventListener('click', undo);
  $('btn-reset').addEventListener('click', resetCube);
  $('btn-help').addEventListener('click', () => toggleHelp());
  $('btn-help-close').addEventListener('click', () => toggleHelp(false));
  $('help').addEventListener('click', (e) => {
    if (e.target === $('help')) toggleHelp(false);
  });

  const speedInput = $('speed');
  try {
    const saved = Number(localStorage.getItem(SPEED_KEY));
    if (saved >= 1 && saved <= 10) speed = saved;
  } catch (e) { /* bỏ qua */ }
  speedInput.value = String(speed);
  speedInput.addEventListener('input', () => {
    speed = Number(speedInput.value);
    try { localStorage.setItem(SPEED_KEY, String(speed)); } catch (e) { /* bỏ qua */ }
  });
  speedInput.addEventListener('change', () => speedInput.blur());

  // ---------- Khởi động ----------
  buildCube();
  buildMoveButtons();
  applyView();
  layout();
  updateHud();
  updateTime();
  setState('idle');
  window.addEventListener('resize', layout);

  window.rubik = {
    parseMove,
    isSolved,
    resetCubeState,
    applyNow(tokens) {
      for (const t of tokens.split(/\s+/).filter(Boolean)) commit(parseMove(t));
    },
    getState() {
      return cubies.map((c) => ({ pos: c.pos.slice(), rot: c.rot.slice() }));
    },
  };
})();
