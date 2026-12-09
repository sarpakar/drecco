// Slingshot rules and physics. Runs in the browser (window.Slingshot) and in node (require).
//
// A star sits at the centre of the board and planets go round it on circular
// orbits at the speed gravity gives them, so their positions at any time are
// public. Probes feel the inverse-square pull of the star and of every planet.
// Nothing about a flyby is special-cased: passing close to a moving planet bends
// and speeds up (or slows down) the probe because that is what its gravity does.
//
// All the targets are on the board from the start and none are added. A target
// is worth more the smaller it is and the farther it is from the starting orbit.
// Each move, every player secretly chooses to coast or to fire one rocket in any
// direction (a fixed kick of speed). Then the system runs for one move of time.
// Flying through a target scores its points and removes it.
//
// One player: score as many points as you can in MOVES moves.
// Two players: most points wins. The game ends after MOVES moves, when the
// targets run out, or as soon as the result can no longer change.
(function (root) {
  const C = {
    SIZE: 150,          // board runs from -SIZE to SIZE on each axis
    GM_STAR: 40000,
    STAR_R: 7,
    MOVE_T: 1,          // time per move
    STEPS: 200,         // integration steps per move
    MOVES: 20,
    ROCKETS: 6,
    KICK: 6,            // speed change from one rocket
    // radius, mass (GM), radius of the planet itself, starting angle (degrees)
    PLANETS: [
      [30, 800, 3.5, 0],
      [30, 800, 3.5, 180],
      [75, 1200, 4.5, 90],
      [75, 1200, 4.5, 270],
    ],
    START_R: 52,
    // target radius and the points its size is worth
    SIZES: [[8, 1], [6, 2], [4, 3]],
    BAND: 30,           // one more point for every BAND of distance from the starting orbit
    // target pairs per mission, by distance band (0 = near the starting orbit)
    PAIRS: [0, 0, 1, 1, 2, 2],
  };

  function omega(r) { return Math.sqrt(C.GM_STAR / (r * r * r)); }

  function planetsAt(t) {
    return C.PLANETS.map(([r, gm, size, a0]) => {
      const a = a0 * Math.PI / 180 + omega(r) * t;
      return { x: r * Math.cos(a), y: r * Math.sin(a), gm, size };
    });
  }

  function accel(x, y, ps) {
    const r2 = x * x + y * y;
    const r = Math.sqrt(r2);
    let ax = -C.GM_STAR * x / (r2 * r), ay = -C.GM_STAR * y / (r2 * r);
    for (const p of ps) {
      const dx = p.x - x, dy = p.y - y;
      const d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
      ax += p.gm * dx / (d2 * d);
      ay += p.gm * dy / (d2 * d);
    }
    return [ax, ay];
  }

  // Seeded random numbers so a mission can be replayed from its number.
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  // Points for a target: its size points plus one for every BAND it lies from the starting orbit.
  function value(x, y, sizePts) {
    return sizePts + Math.floor(Math.abs(Math.hypot(x, y) - C.START_R) / C.BAND);
  }

  // The targets of a mission. Each one has a twin on the opposite side of the
  // star, so the board looks the same from both starting places. Targets keep
  // off the starting orbit so nobody scores by sitting still.
  function mission(seed) {
    const rand = rng(seed * 7919 + 17);
    const out = [];
    for (const band of C.PAIRS) {
      for (let tries = 0; tries < 2000; tries++) {
        const [R, pts] = C.SIZES[Math.floor(rand() * C.SIZES.length)];
        const side = band === 0 ? (rand() < 0.5 ? -1 : 1) : 1;
        const d = band * C.BAND + R + 3 + rand() * (C.BAND - 2 * R - 6);
        const r = C.START_R + side * d;
        if (r < C.STAR_R + 12) continue;
        const a = rand() * 2 * Math.PI;
        const x = r * Math.cos(a), y = r * Math.sin(a);
        if (Math.abs(x) > C.SIZE - R - 4 || Math.abs(y) > C.SIZE - R - 4) continue;
        if (out.some(o => Math.hypot(o.x - x, o.y - y) < o.r + R + 14 || Math.hypot(o.x + x, o.y + y) < o.r + R + 14)) continue;
        const v = value(x, y, pts);
        out.push({ x, y, r: R, value: v }, { x: -x, y: -y, r: R, value: v });
        break;
      }
    }
    return out;
  }

  function newGame(seed, players = 2) {
    const v = Math.sqrt(C.GM_STAR / C.START_R);
    const starts = [
      { x: 0, y: -C.START_R, vx: v, vy: 0 },
      { x: 0, y: C.START_R, vx: -v, vy: 0 },
    ];
    const targets = mission(seed);
    return {
      seed,
      players,
      move: 0,
      probes: starts.slice(0, players).map(s => ({ ...s, rockets: C.ROCKETS, score: 0, alive: true, lost: null })),
      targets,
      total: targets.reduce((s, t) => s + t.value, 0),
      over: false,
      winner: null,   // two players: 0, 1 or 'draw'
      log: [],
    };
  }

  // Coast one probe for some moves from time t. Returns the path, the first step
  // at which it reaches each target, and whether and when it was lost.
  function fly(p, t, targets, moves = 1) {
    const dt = C.MOVE_T / C.STEPS;
    let { x, y, vx, vy } = p;
    let ps = planetsAt(t);
    let [ax, ay] = accel(x, y, ps);
    const path = [[x, y]];
    const hits = targets.map(() => -1);
    let lost = null, lostAt = -1;
    const n = C.STEPS * moves;
    for (let i = 1; i <= n; i++) {
      // velocity Verlet with the planets moved to the new time
      vx += 0.5 * dt * ax; vy += 0.5 * dt * ay;
      x += dt * vx; y += dt * vy;
      ps = planetsAt(t + i * dt);
      [ax, ay] = accel(x, y, ps);
      vx += 0.5 * dt * ax; vy += 0.5 * dt * ay;
      path.push([x, y]);
      if (x * x + y * y < C.STAR_R * C.STAR_R) { lost = 'star'; }
      else if (Math.abs(x) > C.SIZE || Math.abs(y) > C.SIZE) { lost = 'edge'; }
      else {
        for (const q of ps) if (Math.hypot(q.x - x, q.y - y) < q.size) { lost = 'planet'; break; }
      }
      if (lost) { lostAt = i; break; }
      for (let k = 0; k < targets.length; k++) {
        const g = targets[k];
        if (hits[k] < 0 && Math.hypot(g.x - x, g.y - y) < g.r) hits[k] = i;
      }
    }
    return { x, y, vx, vy, path, hits, lost, lostAt };
  }

  function burn(p, angle) {
    if (angle == null || p.rockets <= 0) return { ...p };
    return { ...p, vx: p.vx + C.KICK * Math.cos(angle), vy: p.vy + C.KICK * Math.sin(angle), rockets: p.rockets - 1 };
  }

  // Play one move. actions[i] is null (coast) or a burn angle in radians.
  // Returns the paths flown and what happened, for animation.
  function play(g, actions) {
    if (g.over) return null;
    const t = g.move * C.MOVE_T;
    const n = g.probes.length;
    const res = g.probes.map((p, i) => {
      if (!p.alive) return null;
      const q = burn(p, actions[i]);
      return { q, f: fly(q, t, g.targets), fired: q.rockets < p.rockets };
    });
    // A target goes to whoever reaches it first. If both reach it on the same step, both score.
    const scored = g.probes.map(() => []);
    const at = {};
    g.targets.forEach((tg, k) => {
      const when = res.map(r => (r && r.f.hits[k] >= 0 && (r.f.lostAt < 0 || r.f.hits[k] < r.f.lostAt)) ? r.f.hits[k] : Infinity);
      const best = Math.min(...when);
      if (best === Infinity) return;
      at[k] = best;
      when.forEach((w, i) => { if (w === best) scored[i].push(k); });
    });
    const taken = new Set(scored.flat());
    res.forEach((r, i) => {
      if (!r) return;
      const p = g.probes[i];
      Object.assign(p, { x: r.f.x, y: r.f.y, vx: r.f.vx, vy: r.f.vy, rockets: r.q.rockets });
      p.score += scored[i].reduce((s, k) => s + g.targets[k].value, 0);
      if (r.f.lost) { p.alive = false; p.lost = r.f.lost; }
    });
    const before = g.targets;
    g.targets = before.filter((_, k) => !taken.has(k));
    g.move += 1;
    const entry = {
      move: g.move,
      actions: actions.slice(),
      fired: res.map(r => !!(r && r.fired)),
      paths: res.map(r => r ? r.f.path : null),
      scored: scored.map(s => s.map(k => ({ ...before[k], step: at[k] }))),
      lost: res.map(r => r ? r.f.lost : null),
    };
    g.log.push(entry);

    const left = g.targets.reduce((s, tg) => s + tg.value, 0);
    const alive = g.probes.filter(p => p.alive);
    if (n === 1) {
      g.over = g.move >= C.MOVES || !alive.length || !left;
      return entry;
    }
    const [a, b] = g.probes;
    // The result can no longer change: a lead bigger than the points left, or
    // one probe lost while the other is ahead.
    const settled = Math.abs(a.score - b.score) > left ||
      (alive.length === 1 && alive[0].score > g.probes.find(p => !p.alive).score);
    if (settled || g.move >= C.MOVES || !alive.length || !left) {
      g.over = true;
      g.winner = a.score === b.score ? 'draw' : (a.score > b.score ? 0 : 1);
    }
    return entry;
  }

  // ---------- computer player ----------
  // Try coasting and a rocket in each of DIRS directions now, and for each of
  // those, coasting or one more rocket next move. Fly each plan HORIZON moves
  // ahead. Keep the plan that earns the most points per move from the first
  // target it reaches and afterwards is still on an orbit that stays on the
  // board; then sooner, then fewer rockets. If no plan reaches a target, coast
  // if that is safe and otherwise fire to stay on the board.
  const DIRS = 24, HORIZON = 4, SAFE = 2;

  // Does the orbit around the star (ignoring the planets) stay on the board and
  // clear of the star?
  function orbitOK(x, y, vx, vy) {
    const r = Math.hypot(x, y);
    const e = (vx * vx + vy * vy) / 2 - C.GM_STAR / r;
    if (e >= 0) return false;
    const a = -C.GM_STAR / (2 * e);
    const h = x * vy - y * vx;
    const ecc = Math.sqrt(Math.max(0, 1 + 2 * e * h * h / (C.GM_STAR * C.GM_STAR)));
    return a * (1 + ecc) < C.SIZE && a * (1 - ecc) > C.STAR_R + 5;
  }

  // The first target this probe reaches within `moves` (counting from `t0` steps
  // already flown), as points per move, if it stays safe afterwards.
  function score(p, t, targets, moves, t0 = 0) {
    const f = fly(p, t, targets, moves + SAFE);
    let first = Infinity, k = -1;
    f.hits.forEach((h, j) => { if (h >= 0 && h <= moves * C.STEPS && h < first) { first = h; k = j; } });
    const safe = f.lostAt < 0 && orbitOK(f.x, f.y, f.vx, f.vy);
    if (!safe || k < 0) return { safe, rate: 0, when: Infinity, f };
    const when = t0 + first;
    return { safe, rate: targets[k].value / Math.ceil(when / C.STEPS), when, f };
  }

  function bot(g, me, two = true) {
    const p = g.probes[me];
    if (!p.alive) return null;
    const t = g.move * C.MOVE_T;
    const dirs = [null];
    for (let k = 0; k < DIRS; k++) dirs.push(2 * Math.PI * k / DIRS);
    let best = null;
    // keys compare left to right, smaller is better
    const offer = (action, key) => {
      if (!best) { best = { action, key }; return; }
      for (let i = 0; i < key.length; i++) {
        if (key[i] < best.key[i]) { best = { action, key }; return; }
        if (key[i] > best.key[i]) return;
      }
    };
    for (const a1 of dirs) {
      if (a1 != null && p.rockets < 1) continue;
      const q1 = burn(p, a1);
      const used = a1 == null ? 0 : 1;
      const e1 = score(q1, t, g.targets, HORIZON);
      if (e1.rate > 0) offer(a1, [0, -e1.rate, e1.when, used]);
      else offer(a1, [1, e1.safe ? 0 : 1, 0, used]);
      if (!two || q1.rockets < 1 || (e1.f.lostAt >= 0 && e1.f.lostAt <= C.STEPS)) continue;
      const mid = fly(q1, t, g.targets);
      if (mid.hits.some(h => h >= 0)) continue;
      for (const a2 of dirs) {
        if (a2 == null) continue;
        const q2 = burn({ ...q1, x: mid.x, y: mid.y, vx: mid.vx, vy: mid.vy }, a2);
        const e2 = score(q2, t + C.MOVE_T, g.targets, HORIZON - 1, C.STEPS);
        if (e2.rate > 0) offer(a1, [0, -e2.rate, e2.when, used + 1]);
      }
    }
    return best.action;
  }

  const api = { C, planetsAt, newGame, mission, value, play, fly, burn, bot, omega };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Slingshot = api;
})(typeof window !== 'undefined' ? window : this);
