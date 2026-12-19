(() => {
  'use strict';

  // Engine cho các khối đa diện: mặt khối được cắt sẵn bởi các mặt phẳng xoay,
  // mỗi nước đi quay mọi mảnh dán nằm phía dương của một mặt phẳng.

  const EPS = 1e-9;
  const TAU = Math.PI * 2;

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.sqrt(dot(a, a));
  const norm = (a) => mul(a, 1 / len(a));

  function rot(p, axis, th) {
    const c = Math.cos(th), s = Math.sin(th);
    const k = dot(axis, p) * (1 - c);
    const x = cross(axis, p);
    return [p[0] * c + x[0] * s + axis[0] * k, p[1] * c + x[1] * s + axis[1] * k, p[2] * c + x[2] * s + axis[2] * k];
  }

  function centroid(pts) {
    let c = [0, 0, 0];
    for (const p of pts) c = add(c, p);
    return mul(c, 1 / pts.length);
  }

  // ---------- Cắt đa giác bằng mặt phẳng ----------
  function clipPoly(P, n, d, positive) {
    const s = positive ? 1 : -1;
    const out = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      const fa = s * (dot(n, a) - d), fb = s * (dot(n, b) - d);
      if (fa >= -EPS) out.push(a);
      if ((fa > EPS && fb < -EPS) || (fa < -EPS && fb > EPS)) {
        const t = fa / (fa - fb);
        out.push(add(a, mul(sub(b, a), t)));
      }
    }
    return out;
  }

  function clean(P) {
    const out = [];
    for (const p of P) {
      if (!out.length || len(sub(p, out[out.length - 1])) > 1e-7) out.push(p);
    }
    if (out.length > 1 && len(sub(out[0], out[out.length - 1])) <= 1e-7) out.pop();
    if (out.length < 3) return null;
    let a = [0, 0, 0];
    for (let i = 1; i < out.length - 1; i++) a = add(a, cross(sub(out[i], out[0]), sub(out[i + 1], out[0])));
    return len(a) / 2 < 1e-6 ? null : out;
  }

  function splitAll(P, planes) {
    let list = [P];
    for (const pl of planes) {
      const next = [];
      for (const Q of list) {
        const pos = clean(clipPoly(Q, pl.n, pl.d, true));
        const neg = clean(clipPoly(Q, pl.n, pl.d, false));
        if (pos && neg) next.push(pos, neg);
        else next.push(Q);
      }
      list = next;
    }
    return list;
  }

  function planeSquare(n, d, L) {
    const h = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = norm(cross(h, n));
    const w = cross(n, u);
    const c = mul(n, d);
    const P = (a, b) => add(c, add(mul(u, a * L), mul(w, b * L)));
    return [P(1, 1), P(-1, 1), P(-1, -1), P(1, -1)];
  }

  // Thân khối = giao các nửa không gian n·x <= d.
  function clipBody(P, faces, skip) {
    for (let i = 0; i < faces.length; i++) {
      if (i === skip) continue;
      P = clean(clipPoly(P, faces[i].n, faces[i].d, false));
      if (!P) return null;
    }
    return P;
  }

  // ---------- Định nghĩa các khối ----------
  function skewbDef() {
    const s3 = Math.sqrt(3);
    const faces = [
      { n: [1, 0, 0], c: '#b71234' }, { n: [-1, 0, 0], c: '#ff5800' },
      { n: [0, 1, 0], c: '#ffffff' }, { n: [0, -1, 0], c: '#ffd500' },
      { n: [0, 0, 1], c: '#009b48' }, { n: [0, 0, -1], c: '#0046ad' },
    ].map((f) => ({ ...f, d: 1 }));
    const axes = [[1, 1, 1, 'UFR'], [-1, 1, -1, 'UBL'], [-1, -1, 1, 'DFL'], [1, -1, -1, 'DBR']]
      .map((a) => ({ axis: [a[0] / s3, a[1] / s3, a[2] / s3], name: a[3] }));
    return {
      faces,
      cuts: axes.map((a) => ({ n: a.axis, d: 0 })),
      moves: axes.map((a) => ({ name: a.name, axis: a.axis, d: 0, step: TAU / 3 })),
      order: 3,
    };
  }

  function pyraminxDef() {
    const k = Math.sqrt(8) / 3;
    const V = [[0, 1, 0]];
    for (const deg of [90, 210, 330]) {
      const t = deg * Math.PI / 180;
      V.push([k * Math.cos(t), -1 / 3, k * Math.sin(t)]);
    }
    const colors = ['#009b48', '#b71234', '#0046ad', '#ffd500'];
    const names = ['U', 'F', 'L', 'R'];
    const faces = V.map((v, i) => ({ n: mul(v, -1), d: 1 / 3, c: colors[i] }));
    const cuts = [];
    const moves = [];
    V.forEach((v, i) => {
      cuts.push({ n: v, d: 5 / 9 }, { n: v, d: 1 / 9 });
      moves.push({ name: names[i], axis: v, d: 1 / 9, step: TAU / 3 });
    });
    V.forEach((v, i) => moves.push({ name: names[i].toLowerCase(), axis: v, d: 5 / 9, step: TAU / 3 }));
    return { faces, cuts, moves, order: 3 };
  }

  function megaminxDef() {
    const phi = (1 + Math.sqrt(5)) / 2;
    let dirs = [];
    for (const a of [1, -1]) {
      for (const b of [phi, -phi]) {
        dirs.push([0, a, b], [a, b, 0], [b, 0, a]);
      }
    }
    dirs = dirs.map(norm);
    // Xoay để một mặt hướng lên trên (+y).
    const top = dirs[0];
    const ax = cross(top, [0, 1, 0]);
    if (len(ax) > 1e-9) {
      const a = norm(ax), th = Math.acos(Math.max(-1, Math.min(1, top[1])));
      dirs = dirs.map((v) => norm(rot(v, a, th)));
    }
    const pairs = [
      ['#ffffff', '#ffd500', 'W', 'Y'], ['#b71234', '#ff5800', 'R', 'O'], ['#0046ad', '#009b48', 'B', 'G'],
      ['#8e44ad', '#ff8fb3', 'V', 'P'], ['#9e9e9e', '#7ed957', 'S', 'L'], ['#58c7f5', '#c9a66b', 'C', 'T'],
    ];
    const faces = new Array(12);
    let p = 0;
    // Mặt trên cùng lấy màu trắng.
    const order = dirs.map((_, i) => i).sort((i, j) => dirs[j][1] - dirs[i][1]);
    for (const i of order) {
      if (faces[i]) continue;
      const j = dirs.findIndex((v) => dot(v, dirs[i]) < -0.99);
      faces[i] = { n: dirs[i], d: 1, c: pairs[p][0], name: pairs[p][2] };
      faces[j] = { n: dirs[j], d: 1, c: pairs[p][1], name: pairs[p][3] };
      p++;
    }
    // Tính apothem của mặt ngũ giác để đặt mặt phẳng cắt.
    const probe = clipBody(planeSquare(faces[0].n, 1, 10), faces, 0);
    const mid = mul(add(probe[0], probe[1]), 0.5);
    const apothem = len(sub(mid, faces[0].n));
    const cosA = 1 / Math.sqrt(5), sinA = 2 / Math.sqrt(5);
    const dCut = cosA + sinA * 0.52 * apothem;
    return {
      faces,
      cuts: faces.map((f) => ({ n: f.n, d: dCut })),
      moves: faces.map((f) => ({ name: f.name, axis: f.n, d: dCut, step: TAU / 5 })),
      order: 5,
    };
  }

  const DEFS = { skewb: skewbDef, pyraminx: pyraminxDef, megaminx: megaminxDef };

  // ---------- Khối ----------
  function create(key) {
    const def = DEFS[key]();
    const stickers = [];
    for (let fi = 0; fi < def.faces.length; fi++) {
      const f = def.faces[fi];
      const poly = clipBody(planeSquare(f.n, f.d, 20), def.faces, fi);
      for (const piece of splitAll(poly, def.cuts)) {
        stickers.push({
          pts: piece, n: f.n.slice(), c: centroid(piece), color: f.c,
          o: { pts: piece.map((q) => q.slice()), n: f.n.slice(), c: centroid(piece) },
        });
      }
    }
    let radius = 0;
    for (const s of stickers) for (const q of s.pts) radius = Math.max(radius, len(q));

    const moves = def.moves;
    const suffixes = def.order === 3 ? [['', -1], ["'", 1]] : [['', -1], ["'", 1], ['2', -2], ["2'", 2]];
    const inMove = (s, m) => dot(s.c, moves[m].axis) > moves[m].d;

    const capCache = [];
    function cap(m) {
      if (!capCache[m]) {
        const sq = planeSquare(moves[m].axis, moves[m].d, 20);
        capCache[m] = clipBody(sq, def.faces, -1);
      }
      return capCache[m];
    }

    let items = [];

    const puzzle = {
      key, moves, suffixes, stickers, radius,
      label: key,

      reset() {
        for (const s of stickers) {
          s.pts = s.o.pts.map((q) => q.slice());
          s.n = s.o.n.slice();
          s.c = s.o.c.slice();
        }
      },

      commit(m, q) {
        const axis = moves[m].axis, th = q * moves[m].step;
        for (const s of stickers) {
          if (!inMove(s, m)) continue;
          s.pts = s.pts.map((p) => rot(p, axis, th));
          s.n = rot(s.n, axis, th);
          s.c = rot(s.c, axis, th);
        }
      },

      isSolved() {
        const seen = {};
        for (const s of stickers) {
          const k = s.n.map((v) => Math.round(v * 1000)).join(',');
          if (seen[k] === undefined) seen[k] = s.color;
          else if (seen[k] !== s.color) return false;
        }
        return true;
      },

      parse(tok) {
        const sorted = moves.map((m, i) => i).sort((a, b) => moves[b].name.length - moves[a].name.length);
        for (const i of sorted) {
          if (!tok.startsWith(moves[i].name)) continue;
          const rest = tok.slice(moves[i].name.length);
          const sfx = suffixes.find((x) => x[0] === rest);
          if (sfx) return { poly: i, q: sfx[1], layer: 1, axis: -1 };
        }
        return null;
      },

      scramble() {
        const seq = [];
        const count = key === 'megaminx' ? 70 : key === 'pyraminx' ? 14 : 12;
        let last = -1;
        while (seq.length < count) {
          const i = Math.floor(Math.random() * moves.length);
          if (last >= 0 && dot(moves[i].axis, moves[last].axis) > 0.999 && moves[i].d === moves[last].d) continue;
          if (last >= 0 && key !== 'pyraminx' && dot(moves[i].axis, moves[last].axis) > 0.999) continue;
          last = i;
          const qs = def.order === 3 ? [1, -1] : [1, -1, 2, -2];
          seq.push({ poly: i, q: qs[Math.floor(Math.random() * qs.length)], layer: 1, axis: -1 });
        }
        return seq;
      },

      draw(ctx, W, H, anim, yaw, pitch) {
        ctx.clearRect(0, 0, W, H);
        const cy = Math.cos(yaw * Math.PI / 180), sy = Math.sin(yaw * Math.PI / 180);
        const cx = Math.cos(pitch * Math.PI / 180), sx = Math.sin(pitch * Math.PI / 180);
        const view = (p) => {
          const x = p[0], y = -p[1], z = p[2];
          const x1 = x * cy + z * sy;
          const z1 = -x * sy + z * cy;
          return [x1, y * cx - z1 * sx, y * sx + z1 * cx];
        };
        const S = Math.min(W, H) / (2 * radius * 1.12);
        const F = radius * 6;
        const proj = (t) => {
          const k = F / (F - t[2]);
          return [W / 2 + t[0] * k * S, H / 2 + t[1] * k * S];
        };
        const list = [];
        const push = (pts, n, color, st) => {
          const t = pts.map(view);
          const tn = view(n);
          if (tn[0] * -t[0][0] + tn[1] * -t[0][1] + tn[2] * (F - t[0][2]) <= 0) return;
          const depth = t.reduce((a, q) => a + q[2], 0) / t.length;
          list.push({ p2: t.map(proj), depth, color, st });
        };

        const am = anim ? anim.move : -1;
        for (const s of stickers) {
          if (am >= 0 && inMove(s, am)) {
            const ax = moves[am].axis;
            push(s.pts.map((p) => rot(p, ax, anim.angle)), rot(s.n, ax, anim.angle), s.color, s);
          } else {
            push(s.pts, s.n, s.color, s);
          }
        }
        if (am >= 0 && anim.angle !== 0) {
          const ax = moves[am].axis, c = cap(am);
          if (c) {
            push(c, ax, '#1b1d27', null);
            push(c.map((p) => rot(p, ax, anim.angle)), mul(ax, -1), '#1b1d27', null);
          }
        }

        list.sort((a, b) => a.depth - b.depth);
        items = list;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2.5;
        for (const it of list) {
          ctx.beginPath();
          it.p2.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
          ctx.closePath();
          ctx.fillStyle = it.color;
          ctx.strokeStyle = '#000';
          ctx.fill();
          ctx.stroke();
        }
      },

      pick(px, py) {
        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          if (!it.st) continue;
          let inside = false;
          const P = it.p2;
          for (let a = 0, b = P.length - 1; a < P.length; b = a++) {
            if ((P[a][1] > py) !== (P[b][1] > py) &&
                px < ((P[b][0] - P[a][0]) * (py - P[a][1])) / (P[b][1] - P[a][1]) + P[a][0]) inside = !inside;
          }
          if (!inside) continue;
          const c = it.st.c, r = len(c);
          let best = -1, score = -Infinity;
          moves.forEach((m, mi) => {
            const dd = dot(c, m.axis);
            if (dd <= m.d) return;
            const sc = dd / r + m.d * 1e-3;
            if (sc > score) { score = sc; best = mi; }
          });
          return best;
        }
        return -1;
      },

      // Kiểm tra: mọi nước đi phải đưa mảnh dán về đúng vị trí của một mảnh khác.
      selfTest() {
        const orig = stickers.map((s) => s.o.c);
        const res = { stickers: stickers.length, ok: true };
        for (let m = 0; m < moves.length && res.ok; m++) {
          for (const q of [1, 2]) {
            puzzle.commit(m, q);
            for (const s of stickers) {
              if (!orig.some((o) => len(sub(o, s.c)) < 1e-5)) res.ok = false;
            }
            puzzle.reset();
          }
        }
        return res;
      },
    };
    return puzzle;
  }

  window.PolyPuzzles = { create };
})();
