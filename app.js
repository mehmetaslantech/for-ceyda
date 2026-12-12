(() => {
  const TAU = Math.PI * 2;
  const LOOP = 20;
  const DRAW0 = 0.3;
  const DRAW1 = 5.6;
  const TURN = 12;
  const BUILD = 3.2;
  const FLOOR = -0.78;

  const BAND = 0, PRONG = 1, GEM = 2, GLINT = 3, FIRE_R = 4, FIRE_B = 5, FIRE_G = 6, DUST = 7, REFL = 8, STAR = 9;
  const COLORS = [
    [214, 220, 232],
    [232, 236, 244],
    [226, 238, 255],
    [255, 255, 255],
    [255, 170, 200],
    [160, 210, 255],
    [255, 230, 160],
    [255, 214, 140],
    [150, 150, 165],
    [120, 120, 140],
  ];
  const POOLS = ["1il!;:", "rtfjcvxz=+", "aeoun0{}[]<>", "08B$#&%Q"];

  const params = new URLSearchParams(location.search);
  const frozen = params.has("t") ? Number(params.get("t")) : null;

  const canvas = document.getElementById("view");
  const ctx = canvas.getContext("2d", { alpha: false });
  const timerEl = document.getElementById("timer");
  const rotationEl = document.getElementById("rotation");
  const glintsEl = document.getElementById("glints");
  const lettersEl = document.getElementById("letters");
  const fpsEl = document.getElementById("fps");
  const codeEl = document.getElementById("code");
  const artEl = canvas.parentElement;

  const glyph = document.createElement("canvas");
  const gctx = glyph.getContext("2d");
  const trail = document.createElement("canvas");
  const tctx = trail.getContext("2d", { alpha: false });
  const bloom = document.createElement("canvas");
  const bctx = bloom.getContext("2d");
  const layer = document.createElement("canvas");
  const lctx = layer.getContext("2d");
  const scratch = document.createElement("canvas");
  const sctx = scratch.getContext("2d");

  let cols = 0;
  let rows = 0;
  let cellW = 6;
  let cellH = 9;
  let atlas = null;
  let dpr = 1;

  const rng = mulberry32(7);

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function smooth(x) {
    x = Math.min(1, Math.max(0, x));
    return x * x * (3 - 2 * x);
  }

  function norm3(x, y, z) {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }

  const R_BAND = 0.55;
  const TUBE = 0.065;
  const GIRDLE_Y = 0.9;
  const GIRDLE_R = 0.33;
  const TABLE_Y = 1.06;
  const TABLE_R = 0.18;
  const CULET_Y = 0.64;

  function pushPoint(bag, x, y, z, nx, ny, nz, kind, part) {
    bag.x.push(x);
    bag.y.push(y);
    bag.z.push(z);
    bag.nx.push(nx);
    bag.ny.push(ny);
    bag.nz.push(nz);
    bag.kind.push(kind);
    bag.part.push(part);
  }

  function sampleFacet(bag, corners, normal, part) {
    const n = norm3(normal[0], normal[1], normal[2]);
    const [a, b, c] = corners;
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        const u = i / steps;
        const v = j / steps;
        const x = a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v;
        const y = a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v;
        const z = a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v;
        pushPoint(bag, x, y, z, n[0], n[1], n[2], GEM, part);
      }
    }
  }

  function buildRing() {
    const bag = { x: [], y: [], z: [], nx: [], ny: [], nz: [], kind: [], part: [] };

    for (let i = 0; i < 360; i++) {
      const a = (i / 360) * TAU;
      const thin = 1 - 0.35 * Math.pow(Math.max(Math.sin(a), 0), 6);
      const rr = TUBE * thin;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      for (let j = 0; j < 32; j++) {
        const b = (j / 32) * TAU;
        const nx = cx * Math.cos(b);
        const ny = cy * Math.cos(b);
        const nz = Math.sin(b);
        pushPoint(bag, cx * R_BAND + nx * rr, cy * R_BAND + ny * rr, nz * rr * 1.45, nx, ny, nz, BAND, 0);
      }
    }

    for (let i = 0; i < 4; i++) {
      const a = TAU * (i + 0.5) / 4;
      const base = [0.08 * Math.cos(a), R_BAND + 0.02, 0.08 * Math.sin(a)];
      const tip = [(GIRDLE_R + 0.01) * Math.cos(a), GIRDLE_Y + 0.02, (GIRDLE_R + 0.01) * Math.sin(a)];
      const dir = norm3(tip[0] - base[0], tip[1] - base[1], tip[2] - base[2]);
      let side = cross(dir, [0, 0, 1]);
      const sl = Math.hypot(side[0], side[1], side[2]) || 1;
      side = [side[0] / sl, side[1] / sl, side[2] / sl];
      const bit = cross(side, dir);
      for (let u = 0; u <= 28; u++) {
        const k = u / 28;
        const px = base[0] + (tip[0] - base[0]) * k;
        const py = base[1] + (tip[1] - base[1]) * k;
        const pz = base[2] + (tip[2] - base[2]) * k;
        for (let p = 0; p < 10; p++) {
          const phi = (p / 10) * TAU;
          const nx = Math.cos(phi) * side[0] + Math.sin(phi) * bit[0];
          const ny = Math.cos(phi) * side[1] + Math.sin(phi) * bit[1];
          const nz = Math.cos(phi) * side[2] + Math.sin(phi) * bit[2];
          pushPoint(bag, px + nx * 0.016, py + ny * 0.016, pz + nz * 0.016, nx, ny, nz, PRONG, 1);
        }
      }
    }

    let facet = 10;
    const m = 16;
    for (let i = 0; i < m; i++) {
      const a0 = TAU * i / m;
      const a1 = TAU * (i + 1) / m;
      const g0 = [GIRDLE_R * Math.cos(a0), GIRDLE_Y, GIRDLE_R * Math.sin(a0)];
      const g1 = [GIRDLE_R * Math.cos(a1), GIRDLE_Y, GIRDLE_R * Math.sin(a1)];
      const t0 = [TABLE_R * Math.cos(a0), TABLE_Y, TABLE_R * Math.sin(a0)];
      const t1 = [TABLE_R * Math.cos(a1), TABLE_Y, TABLE_R * Math.sin(a1)];
      const culet = [0, CULET_Y, 0];
      let crown = cross(
        [g1[0] - g0[0], g1[1] - g0[1], g1[2] - g0[2]],
        [t0[0] - g0[0], t0[1] - g0[1], t0[2] - g0[2]],
      );
      crown = crown.map((v) => v * (Math.sign(crown[1]) || 1));
      sampleFacet(bag, [g0, g1, t0], crown, facet++);
      sampleFacet(bag, [g1, t1, t0], [crown[0], crown[1] * 1.15, crown[2]], facet++);
      let pav = cross(
        [culet[0] - g0[0], culet[1] - g0[1], culet[2] - g0[2]],
        [g1[0] - g0[0], g1[1] - g0[1], g1[2] - g0[2]],
      );
      pav = pav.map((v) => v * (-Math.sign(pav[1]) || 1));
      sampleFacet(bag, [g0, g1, culet], pav, facet++);
      sampleFacet(bag, [[0, TABLE_Y, 0], t0, t1], [0, 1, 0], facet++);
    }

    const n = bag.x.length;
    const order = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (bag.kind[i] === BAND) {
        const ang = Math.atan2(bag.y[i], bag.x[i]) + Math.PI / 2;
        order[i] = Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) / Math.PI;
      } else if (bag.kind[i] === PRONG) {
        order[i] = 1 + ((bag.y[i] - R_BAND) / (TABLE_Y - R_BAND)) * 0.25;
      } else {
        order[i] = 1.25 + ((bag.y[i] - CULET_Y) / (TABLE_Y - CULET_Y)) * 0.45;
      }
    }
    let orderMax = 0;
    for (let i = 0; i < n; i++) orderMax = Math.max(orderMax, order[i]);

    return { bag, n, order, orderMax };
  }

  const ring = buildRing();

  const sparks = Array.from({ length: 1800 }, () => {
    const idx = Math.floor(rng() * ring.n);
    return {
      idx,
      born: DRAW0 + (ring.order[idx] / ring.orderMax) * (DRAW1 - DRAW0),
      life: 0.9 + 0.9 * rng(),
      ang: rng() * TAU,
      speed: 0.4 + 0.6 * rng(),
      rise: 0.5 + 0.9 * rng(),
      spark: rng() > 0.7,
    };
  });

  const burst = Array.from({ length: 520 }, () => ({
    a: rng() * TAU,
    j: rng(),
    z: rng(),
  }));

  const halo = Array.from({ length: 640 }, () => ({ a: rng(), p: rng() }));
  const dust = Array.from({ length: 380 }, () => ({
    a: rng(),
    s: rng(),
    r: rng(),
    y: rng(),
  }));
  const stars = Array.from({ length: 70 }, () => ({ x: rng(), y: rng(), p: rng() }));

  function cameraBasis() {
    const eye = [0.15, 1.85, 4.15];
    const target = [0, 0.18, 0];
    const fwd = norm3(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]);
    let right = cross(fwd, [0, 1, 0]);
    const rl = Math.hypot(right[0], right[1], right[2]) || 1;
    right = [right[0] / rl, right[1] / rl, right[2] / rl];
    const up = cross(right, fwd);
    return { eye, fwd, right, up, view: [-fwd[0], -fwd[1], -fwd[2]] };
  }

  const cam = cameraBasis();

  function project(x, y, z) {
    const rx = x - cam.eye[0];
    const ry = y - cam.eye[1];
    const rz = z - cam.eye[2];
    const cx = rx * cam.right[0] + ry * cam.right[1] + rz * cam.right[2];
    const cy = rx * cam.up[0] + ry * cam.up[1] + rz * cam.up[2];
    const cz = rx * cam.fwd[0] + ry * cam.fwd[1] + rz * cam.fwd[2];
    const zz = Math.max(cz, 0.2);
    const F = 3.05;
    const aspect = (cols * cellW) / (rows * cellH);
    return {
      sx: (0.5 + (cx / zz) * F * 0.5) * cols,
      sy: (0.36 - (cy / zz) * F * 0.5 * aspect) * rows,
      z: cz,
    };
  }

  function yawOf(t) {
    return TAU * Math.max(t - DRAW1 - 0.6, 0) / TURN;
  }

  function rotY(x, y, z, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [c * x + s * z, y, -s * x + c * z];
  }

  function ensureAtlas() {
    const chars = " .,:~+*^01|/\\-_#()x" + POOLS.join("") + "CEYDAforyou";
    glyph.width = Math.ceil(cellW * dpr);
    glyph.height = Math.ceil(cellH * dpr);
    scratch.width = glyph.width;
    scratch.height = glyph.height;
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gctx.font = `${Math.max(7, cellH - 2)}px Consolas, "Courier New", monospace`;
    gctx.textAlign = "center";
    gctx.textBaseline = "middle";
    atlas = new Map();
    for (const ch of new Set(chars.split(""))) {
      const c = document.createElement("canvas");
      c.width = glyph.width;
      c.height = glyph.height;
      const cx = c.getContext("2d");
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, cellW, cellH);
      cx.font = `${Math.max(7, cellH - 2)}px Consolas, "Courier New", monospace`;
      cx.textAlign = "center";
      cx.textBaseline = "middle";
      cx.fillStyle = "#fff";
      cx.fillText(ch, cellW / 2, cellH / 2 + 0.4);
      atlas.set(ch, c);
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, artEl.clientWidth);
    const h = Math.max(1, artEl.clientHeight);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    cellW = Math.max(4, Math.round(w / 148));
    cellH = Math.round(cellW * 1.45);
    cols = Math.max(24, Math.floor(w / cellW));
    rows = Math.max(20, Math.floor(h / cellH));
    trail.width = canvas.width;
    trail.height = canvas.height;
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.fillStyle = "#000";
    tctx.fillRect(0, 0, trail.width, trail.height);
    bloom.width = Math.max(1, Math.floor(canvas.width / 4));
    bloom.height = Math.max(1, Math.floor(canvas.height / 4));
    layer.width = canvas.width;
    layer.height = canvas.height;
    scratch.width = glyph.width;
    scratch.height = glyph.height;
    ensureAtlas();
  }

  function fillChar(level, seed, t) {
    const pool = POOLS[Math.max(0, Math.min(3, level))];
    const i = Math.abs((seed + Math.floor(t * 4) + (seed % 11))) % pool.length;
    return pool[i];
  }

  function outlineChar(gx, gy) {
    const ax = Math.abs(gx);
    const ay = Math.abs(gy);
    if (ax + ay === 0) return "+";
    if (ax > 2 * ay) return "|";
    if (ay > 2 * ax) return gy > 0 ? "_" : "-";
    return gx * gy > 0 ? "/" : "\\";
  }

  function renderFrame(t) {
    const yaw = yawOf(t);
    const head = ((t - DRAW0) / (DRAW1 - DRAW0)) * ring.orderMax;
    const key = norm3(0, 0.8, 0.6);
    const rim = norm3(Math.cos(t * 0.9), 0.5, Math.sin(t * 0.9));
    const halfK = norm3(key[0] + cam.view[0], key[1] + cam.view[1], key[2] + cam.view[2]);
    const halfR = norm3(rim[0] + cam.view[0], rim[1] + cam.view[1], rim[2] + cam.view[2]);
    const flash = Math.exp(-(((t - DRAW1 - 0.15) / 0.18) ** 2));

    const part = new Int16Array(rows * cols).fill(-1);
    const depth = new Float32Array(rows * cols).fill(99);
    const lum = new Float32Array(rows * cols);
    const tag = new Uint8Array(rows * cols);
    const ch = new Array(rows * cols).fill(" ");

    let glints = 0;
    const bag = ring.bag;
    for (let i = 0; i < ring.n; i++) {
      if (bag.kind[i] !== GEM) continue;
      const n = rotY(bag.nx[i], bag.ny[i], bag.nz[i], yaw);
      const specK = Math.max(0, n[0] * halfK[0] + n[1] * halfK[1] + n[2] * halfK[2]);
      const specR = Math.max(0, n[0] * halfR[0] + n[1] * halfR[1] + n[2] * halfR[2]);
      if (specK ** 30 + 0.9 * specR ** 24 > 0.18) glints++;
    }

    const put = (sx, sy, z, shade, kind, pid) => {
      const ix = sx | 0;
      const iy = sy | 0;
      if (ix < 0 || iy < 0 || ix >= cols || iy >= rows || z <= 0.2) return;
      const i = iy * cols + ix;
      if (z >= depth[i]) return;
      depth[i] = z;
      lum[i] = shade;
      tag[i] = kind;
      part[i] = pid;
    };

    for (let i = 0; i < ring.n; i++) {
      const k = smooth((head - ring.order[i]) / 0.06);
      const tip = Math.abs(head - ring.order[i]) < 0.035;
      if (k < 0.02 && !tip) continue;

      const p = rotY(bag.x[i], bag.y[i], bag.z[i], yaw);
      const n = rotY(bag.nx[i], bag.ny[i], bag.nz[i], yaw);
      const pr = project(p[0], p[1], p[2]);

      const metal = bag.kind[i] !== GEM;
      const diff = Math.max(0, n[0] * key[0] + n[1] * key[1] + n[2] * key[2]);
      const specK = Math.max(0, n[0] * halfK[0] + n[1] * halfK[1] + n[2] * halfK[2]);
      const specR = Math.max(0, n[0] * halfR[0] + n[1] * halfR[1] + n[2] * halfR[2]);
      const spec = specK ** 30 + 0.9 * specR ** 24;
      let shade = metal
        ? 0.34 + 0.42 * diff + 0.4 * Math.min(spec, 1.1)
        : 0.42 + 0.4 * diff + 0.7 * Math.min(spec, 1.2);
      let kind = bag.kind[i];
      const spark = !metal && spec > 0.18;
      if (spark) {
        const fire = (bag.part[i] + Math.floor(t * 7)) % 4;
        kind = fire === 0 ? GLINT : fire === 1 ? FIRE_R : fire === 2 ? FIRE_B : FIRE_G;
      } else if (metal && spec > 0.5) {
        kind = GLINT;
      }

      if (k < 0.96) {
        if (!tip) continue;
        shade = 1.2;
        kind = GLINT;
      }
      shade *= 1 + 0.8 * flash;
      put(pr.sx, pr.sy, pr.z, shade, kind, k >= 0.96 ? bag.part[i] : -2);

      if (k >= 0.96) {
        const ry = 2 * FLOOR - p[1] - 0.06;
        const rp = project(p[0], ry, p[2]);
        if ((i & 1) === 0) put(rp.sx, rp.sy, rp.z + 0.4, 0.16 * Math.min(shade, 1), REFL, -1);
      }
    }

    const dustOn = smooth((t - BUILD + 0.5) / 1.5);
    for (const d of dust) {
      const a = d.a * TAU + t * (0.3 + 0.5 * d.s);
      const r = 0.9 + 0.8 * d.r;
      const y = ((d.y * 2.4 + t * 0.08) % 2.4) - 0.8;
      const p = project(Math.cos(a) * r, y, Math.sin(a) * r * 0.7);
      const tw = 0.25 + 0.75 * Math.max(0, Math.sin(t * (2 + 3 * d.s) + d.a * 40)) ** 4;
      const ix = p.sx | 0;
      const iy = p.sy | 0;
      if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
      const i = iy * cols + ix;
      if (part[i] >= 0) continue;
      lum[i] = tw * dustOn * 0.42;
      tag[i] = DUST;
      part[i] = -3;
      ch[i] = lum[i] > 0.7 ? "*" : lum[i] > 0.35 ? "+" : ".";
    }

    for (const s of stars) {
      const p = project(s.x * 10 - 5, s.y * 6 - 1.5, -6);
      const ix = p.sx | 0;
      const iy = p.sy | 0;
      if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
      const i = iy * cols + ix;
      if (part[i] >= 0 || part[i] === -3) continue;
      lum[i] = 0.1 + 0.1 * Math.sin(t * 2 + s.p * TAU);
      tag[i] = STAR;
      part[i] = -3;
      ch[i] = ".";
    }

    for (const sp of sparks) {
      const age = t - sp.born;
      if (age <= 0 || age >= sp.life) continue;
      const fade = (1 - age / sp.life) ** 1.3 * (0.6 + 0.4 * Math.sin(age * 30 + sp.ang));
      const src = rotY(bag.x[sp.idx], bag.y[sp.idx], bag.z[sp.idx], yaw);
      const x = src[0] + Math.cos(sp.ang) * sp.speed * age;
      const y = src[1] + sp.rise * age - 1.1 * age * age;
      const z = src[2] + Math.sin(sp.ang) * sp.speed * age;
      const p = project(x, y, z);
      const ix = p.sx | 0;
      const iy = p.sy | 0;
      if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
      const i = iy * cols + ix;
      if (part[i] >= 0) continue;
      lum[i] = Math.min(1, fade);
      tag[i] = sp.spark ? GLINT : DUST;
      part[i] = -3;
      ch[i] = fade > 0.7 ? "*" : fade > 0.35 ? "+" : ".";
    }

    const bk = t - DRAW1 - 0.1;
    if (bk >= 0 && bk <= 2.2) {
      const glow = (1 - bk / 2.2) ** 1.5;
      for (const b of burst) {
        const r = 0.85 + 2.4 * (1 - Math.exp(-bk * 2)) * (0.97 + 0.06 * b.j);
        const p = project(Math.cos(b.a) * r, 0.42 + Math.sin(b.a) * r, (b.z - 0.5) * 0.05 - 0.4);
        const ix = p.sx | 0;
        const iy = p.sy | 0;
        if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
        const i = iy * cols + ix;
        if (part[i] >= 0) continue;
        lum[i] = glow;
        tag[i] = b.j < 0.25 ? FIRE_R : b.j < 0.45 ? FIRE_B : b.j < 0.6 ? FIRE_G : GLINT;
        part[i] = -3;
        ch[i] = (ix + iy) % 3 === 0 ? "&" : (ix + iy) % 3 === 1 ? "8" : "%";
      }
    }

    const haloOn = smooth((t - DRAW1 - 0.3) / 1.5);
    if (haloOn > 0) {
      const half = halo.length / 2;
      for (let n = 0; n < halo.length; n++) {
        const h = halo[n];
        const orbit = n < half ? 0 : 1;
        const tilt = orbit === 0 ? 0.55 : -0.55;
        const a = h.a * TAU + t * (orbit === 0 ? 0.9 : -0.7);
        const x0 = Math.cos(a) * 1.05;
        const y0 = Math.sin(a) * 0.32;
        const z0 = Math.sin(a) * 0.95;
        const c = Math.cos(tilt);
        const s = Math.sin(tilt);
        const p = project(x0 * c - y0 * s, x0 * s + y0 * c + 0.42, z0);
        const headp = (h.a * 37 + t * 1.3) % 1;
        const glow = haloOn * (0.15 + 0.85 * Math.max(0, 1 - headp * 3)) * (0.6 + 0.4 * Math.sin(t * 6 + h.p * TAU));
        const ix = p.sx | 0;
        const iy = p.sy | 0;
        if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
        const i = iy * cols + ix;
        if (part[i] >= 0) continue;
        lum[i] = Math.min(1, glow);
        tag[i] = h.p > 0.5 ? DUST : GLINT;
        part[i] = -3;
        ch[i] = glow > 0.7 ? "*" : glow > 0.35 ? "+" : ".";
      }
    }

    const edge = new Uint8Array(rows * cols);
    const gx = new Float32Array(rows * cols);
    const gy = new Float32Array(rows * cols);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (part[i] < 0) continue;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx;
            const ny = y + dy;
            let np = -1;
            let nz = 99;
            if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) {
              const j = ny * cols + nx;
              np = part[j];
              nz = depth[j];
            }
            const out = np < 0 || (np !== part[i] && (nz > depth[i] + 0.01 || part[i] >= 10));
            if (!out) continue;
            gx[i] += dx;
            gy[i] += dy;
            if (dx === 0 || dy === 0) edge[i] = 1;
          }
        }
      }
    }

    let letters = 0;
    const sparkle = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (part[i] === -1 || part[i] === -3) continue;
        letters++;
        const seed = (y * 7919 + x * 104729) % 9973;
        const level = Math.max(0, Math.min(3, (lum[i] * 3.2) | 0));
        if (tag[i] === GLINT || tag[i] === FIRE_R || tag[i] === FIRE_B || tag[i] === FIRE_G) {
          ch[i] = "*";
          sparkle.push(i);
        } else if (edge[i]) {
          ch[i] = outlineChar(gx[i], gy[i]);
          lum[i] = Math.max(0.75, lum[i]);
        } else {
          ch[i] = fillChar(level, seed, t);
          lum[i] = Math.max(0.3, Math.min(1, lum[i]));
        }
      }
    }

    for (let i = 0; i < rows * cols; i++) {
      if (ch[i] !== " " || lum[i] <= 0.02) continue;
      if (part[i] !== -1 && part[i] !== -3) continue;
      const y = (i / cols) | 0;
      const x = i % cols;
      if (tag[i] === REFL) {
        const level = Math.max(0, Math.min(1, (lum[i] * 6) | 0));
        ch[i] = fillChar(level, (y * 31 + x) % 9973, t);
      } else if (tag[i] === STAR) {
        ch[i] = ".";
      } else if (tag[i] === DUST) {
        ch[i] = lum[i] > 0.7 ? "*" : lum[i] > 0.35 ? "+" : ".";
      } else {
        ch[i] = (x + y) % 3 === 0 ? "&" : (x + y) % 3 === 1 ? "8" : "%";
      }
    }

    sparkle.sort((a, b) => lum[b] - lum[a]);
    for (let n = 0; n < Math.min(6, sparkle.length); n++) {
      const i = sparkle[n];
      const cy = (i / cols) | 0;
      const cx = i % cols;
      const pulse = 0.5 + 0.5 * Math.sin(t * 7 + n * 1.7);
      const reach = (2 + 3 * pulse) | 0;
      for (let dist = 1; dist <= reach; dist++) {
        const fade = 1 - dist / (reach + 1);
        const arms = [
          [0, 1, "-"],
          [0, -1, "-"],
          [1, 0, "|"],
          [-1, 0, "|"],
        ];
        for (const [dy, dx, glyphCh] of arms) {
          const yy = cy + dy * dist;
          const xx = cx + dx * dist * 2;
          if (yy < 0 || xx < 0 || yy >= rows || xx >= cols) continue;
          const j = yy * cols + xx;
          if (part[j] >= 0 || lum[j] >= fade * 0.55) continue;
          ch[j] = glyphCh;
          lum[j] = fade * 0.55;
          tag[j] = GLINT;
        }
        if (dist <= reach / 2) {
          const diags = [
            [1, 1, "\\"],
            [-1, -1, "\\"],
            [1, -1, "/"],
            [-1, 1, "/"],
          ];
          for (const [dy, dx, glyphCh] of diags) {
            const yy = cy + dy * dist;
            const xx = cx + dx * dist;
            if (yy < 0 || xx < 0 || yy >= rows || xx >= cols) continue;
            const j = yy * cols + xx;
            if (part[j] >= 0 || lum[j] >= fade * 0.4) continue;
            ch[j] = glyphCh;
            lum[j] = fade * 0.4;
            tag[j] = GLINT;
          }
        }
      }
      ch[i] = "*";
      lum[i] = 1;
    }

    writeDedication({ ch, lum, tag }, t);
    return { ch, lum, tag, letters, glints, deg: ((yaw * 180) / Math.PI) % 360 };
  }

  const BITMAP = {
    C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    f: ["00110", "01000", "01000", "11100", "01000", "01000", "01000"],
    o: ["00000", "00000", "01110", "10001", "10001", "10001", "01110"],
    r: ["00000", "00000", "10110", "11001", "10000", "10000", "10000"],
    y: ["00000", "00000", "10001", "10001", "01111", "00001", "01110"],
    u: ["00000", "00000", "10001", "10001", "10001", "10011", "01101"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  };

  function stampLine(frame, text, top, alpha, tag, t, reveal) {
    if (alpha <= 0.02) return;
    const scale = cols >= 100 ? 2 : 1;
    const gap = scale;
    const width = text.length * 5 * scale + (text.length - 1) * gap;
    let x0 = Math.floor((cols - width) / 2);
    const shown = Math.max(1, Math.ceil(text.length * Math.min(1, reveal)));
    for (let n = 0; n < shown; n++) {
      const glyph = BITMAP[text[n]] || BITMAP[" "];
      const letterAlpha = n === shown - 1 ? alpha * Math.min(1, (reveal * text.length) - n) : alpha;
      for (let gy = 0; gy < 7; gy++) {
        for (let gx = 0; gx < 5; gx++) {
          if (glyph[gy][gx] !== "1") continue;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const x = x0 + gx * scale + sx;
              const y = top + gy * scale + sy;
              if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
              const i = y * cols + x;
              const seed = (y * 7919 + x * 104729) % 9973;
              frame.ch[i] = fillChar(3, seed, t);
              frame.lum[i] = Math.max(frame.lum[i], letterAlpha);
              frame.tag[i] = tag;
            }
          }
        }
      }
      x0 += 5 * scale + gap;
    }
  }

  function writeDedication(frame, t) {
    const intro = smooth((t - 0.05) / 0.55) * (1 - smooth((t - 1.35) / 0.45));
    stampLine(frame, "CEYDA", Math.floor(rows * 0.42), intro, GLINT, t, smooth((t - 0.05) / 0.7));

    const scale = cols >= 100 ? 2 : 1;
    const lineH = 7 * scale;
    const named = smooth((t - 6.2) / 0.7);
    stampLine(frame, "CEYDA", rows - lineH * 2 - 3, named, GLINT, t, named);

    const yours = smooth((t - 7.3) / 0.7);
    stampLine(frame, "for you", rows - lineH - 1, yours, FIRE_R, t, yours);
  }

  function paint(frame) {
    const w = canvas.width;
    const h = canvas.height;
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.fillStyle = "rgba(0,0,0,0.5)";
    tctx.fillRect(0, 0, w, h);

    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, w, h);
    lctx.globalCompositeOperation = "source-over";
    lctx.globalAlpha = 1;

    const ox = Math.floor((artEl.clientWidth * dpr - cols * cellW * dpr) / 2);
    const oy = Math.floor((artEl.clientHeight * dpr - rows * cellH * dpr) / 2);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const glyphCh = frame.ch[i];
        if (!glyphCh || glyphCh === " " || frame.lum[i] <= 0.02) continue;
        const img = atlas.get(glyphCh) || atlas.get(".");
        const col = COLORS[frame.tag[i]] || COLORS[0];
        const a = Math.min(1, frame.lum[i]);
        const px = ox + x * cellW * dpr;
        const py = oy + y * cellH * dpr;
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, scratch.width, scratch.height);
        sctx.globalCompositeOperation = "source-over";
        sctx.drawImage(img, 0, 0);
        sctx.globalCompositeOperation = "source-in";
        sctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
        sctx.fillRect(0, 0, scratch.width, scratch.height);
        sctx.globalCompositeOperation = "source-over";
        lctx.globalAlpha = a;
        lctx.drawImage(scratch, px, py);
        lctx.globalAlpha = 1;
      }
    }

    tctx.globalCompositeOperation = "lighter";
    tctx.drawImage(layer, 0, 0);
    tctx.globalCompositeOperation = "source-over";

    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, bloom.width, bloom.height);
    bctx.filter = "blur(3px)";
    bctx.drawImage(trail, 0, 0, bloom.width, bloom.height);
    bctx.filter = "none";

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (params.get("raw") === "1") {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(layer, 0, 0);
      return;
    }
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(trail, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.42;
    ctx.drawImage(bloom, 0, 0, w, h);
    ctx.globalAlpha = 0.18;
    ctx.filter = "blur(10px)";
    ctx.drawImage(bloom, 0, 0, w, h);
    ctx.filter = "none";
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function letterLabel(n) {
    const raw = String(n);
    if (n < 1000) return "0," + raw.padStart(3, "0");
    return n.toLocaleString("en-US");
  }

  function updateHud(t, frame, fps) {
    const blink = Math.floor(t * 2) % 2 === 0 ? "●" : " ";
    timerEl.textContent = `${blink} t ${t.toFixed(2).padStart(5, "0")}s`;
    rotationEl.textContent = `rotation ${frame.deg.toFixed(2).padStart(6, "0")}°`;
    glintsEl.textContent = `glints ${String(frame.glints).padStart(4, " ")}`;
    lettersEl.textContent = `letters ${letterLabel(frame.letters)}`;
    fpsEl.textContent = `running · ${Math.max(1, Math.round(fps))} fps`;
  }

  const SOURCE = String.raw`# art.py
# for Ceyda
# diamond ring, drawn only with letters

import numpy as np

TAU = np.pi * 2
TURN = 12.0
DRAW = (0.3, 5.6)

R_BAND, TUBE = 0.55, 0.065
GIRDLE_Y, GIRDLE_R = 0.88, 0.25
TABLE_Y, TABLE_R, CULET_Y = 1.00, 0.135, 0.66

def band():
    a, b = np.meshgrid(np.linspace(0, TAU, 360), np.linspace(0, TAU, 32))
    rr = TUBE * (1 - 0.35 * np.clip(np.sin(a), 0, 1) ** 6)
    c = np.stack([np.cos(a), np.sin(a), np.zeros_like(a)], -1)
    n = c * np.cos(b)[..., None] + np.array([0, 0, 1.0]) * np.sin(b)[..., None]
    p = c * R_BAND + n * np.stack([rr, rr, rr * 1.45], -1)
    return p.reshape(-1, 3), n.reshape(-1, 3)

def smooth(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)

# the band, the prongs, then the stone
# 57 facets, each with its own flat normal

def diamond():
    """57 facets, each with its own flat normal (that is what makes it sparkle)"""
    P, N, F = [], [], []
    k = 0

    def facet(corners, n):
        nonlocal k
        u, v = [x.ravel() for x in np.meshgrid(np.linspace(0, 1, 16), np.linspace(0, 1, 16))]
        keep = u + v <= 1
        a, b, c = corners
        pts = a + (b - a) * u[keep, None] + (c - a) * v[keep, None]
        P.append(pts), N.append(np.tile(n / np.linalg.norm(n), (len(pts), 1)))
        k += 1

    m = 16
    for i in range(m):
        a0, a1 = TAU * i / m, TAU * (i + 1) / m
        g0 = np.array([GIRDLE_R * np.cos(a0), GIRDLE_Y, GIRDLE_R * np.sin(a0)])
        g1 = np.array([GIRDLE_R * np.cos(a1), GIRDLE_Y, GIRDLE_R * np.sin(a1)])
        t0 = np.array([TABLE_R * np.cos(a0), TABLE_Y, TABLE_R * np.sin(a0)])
        t1 = np.array([TABLE_R * np.cos(a1), TABLE_Y, TABLE_R * np.sin(a1)])
        culet = np.array([0, CULET_Y, 0])
        crown = np.cross(g1 - g0, t0 - g0)
        crown *= np.sign(crown[1]) or 1
        facet((g0, g1, t0), crown)
        facet((g1, t1, t0), crown * [1, 1.15, 1])
        pav = np.cross(culet - g0, g1 - g0)
        pav *= -np.sign(pav[1]) or 1
        facet((g0, g1, culet), pav)
        facet((np.array([0, TABLE_Y, 0]), t0, t1), np.array([0, 1.0, 0]))
    return np.concatenate(P), np.concatenate(N), np.concatenate(F)


def prongs():
    P, N = [], []
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        base = np.array([0.08 * np.cos(a), R_BAND + 0.02, 0.08 * np.sin(a)])
        tip = np.array([(GIRDLE_R + 0.015) * np.cos(a), TABLE_Y - 0.03, (GIRDLE_R + 0.015) * np.sin(a)])
        u, phi = [x.ravel() for x in np.meshgrid(np.linspace(0, 1, 40), np.linspace(0, TAU, 12))]
        d = (tip - base) / np.linalg.norm(tip - base)
        s = np.cross(d, [0, 0, 1.0]); s /= np.linalg.norm(s)
        w = np.cross(s, d)
        n = np.cos(phi)[:, None] * s + np.sin(phi)[:, None] * w
        P.append(base + u[:, None] * (tip - base) + n * 0.022), N.append(n)
    return np.concatenate(P), np.concatenate(N)



BAND_P, BAND_N = band()
GEM_P, GEM_N, GEM_F = diamond()
PRONG_P, PRONG_N = prongs()
RING_P = np.concatenate([BAND_P, PRONG_P, GEM_P])
RING_N = np.concatenate([BAND_N, PRONG_N, GEM_N])
RING_PART = np.concatenate([np.zeros(len(BAND_P), int), np.ones(len(PRONG_P), int), 10 + GEM_F])
RING_KIND = np.concatenate([np.full(len(BAND_P), BAND), np.full(len(PRONG_P), PRONG), np.full(len(GEM_P), GEM)])
SEED = np.random.default_rng(1).random((len(RING_P), 3))



# — light: a key light, a moving rim light, and a sparkle light —

def lights(t):
    key = np.array([0.0, 0.8, 0.6])                          # straight down
    rim = np.array([np.cos(t * 0.9), 0.5, np.sin(t * 0.9)])
    return key / np.linalg.norm(key), rim / np.linalg.norm(rim)

def spin(t):
    return TAU * max(t - DRAW[1] - 0.6, 0) / TURN             # starts after the drawing

def rot_y(p, a):
    c, s = np.cos(a), np.sin(a)
    return np.stack([c * p[:, 0] + s * p[:, 2], p[:, 1], -s * p[:, 0] + c * p[:, 2]], 1)

def draw_order():
    """when each point appears: the band draws itself from the bottom up,
    then the prongs rise, then the diamond fills in from its tip"""
    p = RING_P
    up_band = np.abs(np.angle(np.exp(1j * (np.arctan2(p[:, 1], p[:, 0]) + np.pi / 2)))) / np.pi
    prong = 1.0 + (p[:, 1] - R_BAND) / (TABLE_Y - R_BAND) * 0.25
    gem = 1.25 + (p[:, 1] - CULET_Y) / (TABLE_Y - CULET_Y) * 0.45
    return np.select([RING_KIND == BAND, RING_KIND == PRONG], [up_band, prong], gem)

ORDER = draw_order()                                         # 0 .. 1.7
DRAW = (0.3, 5.6)                                            # the sweep runs slowly over

def gather(p, t):
    """sweep: points appear where the drawing light has passed"""
    head = (t - DRAW[0]) / (DRAW[1] - DRAW[0]) * ORDER.max()
    k = smooth((head - ORDER) / 0.06)
    return p, k, np.abs(head - ORDER) < 0.035                 # the bright drawing tip`.split("\n");

  // Line numbers in the video start at 44 for the diamond function.
  const LINE0 = 16;
  const lines = SOURCE;

  const CARET = [
    [0.0, 44],
    [0.4, 46],
    [1.6, 59],
    [2.6, 70],
    [3.4, 62],
    [4.6, 65],
    [5.6, 69],
    [6.6, 72],
    [7.6, 77],
    [8.0, 77],
    [9.6, 85],
    [10.6, 89],
    [12.4, 96],
    [13.6, 101],
    [15.2, 107],
    [16.6, 112],
    [18.4, 119],
    [19.8, 125],
    [20.0, 126],
  ];

  function caretLine(t) {
    let line = CARET[0][1];
    for (let i = 1; i < CARET.length; i++) {
      if (t <= CARET[i][0]) {
        const [t0, l0] = CARET[i - 1];
        const [t1, l1] = CARET[i];
        const u = (t - t0) / Math.max(0.001, t1 - t0);
        return l0 + (l1 - l0) * u;
      }
      line = CARET[i][1];
    }
    return line;
  }

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function highlight(src) {
    const tokens = [];
    const re = /("""[\s\S]*?"""|'''[\s\S]*?'''|"[^"]*"|'[^']*'|#.*$|\b(?:def|for|in|return|nonlocal|import)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*(?=\()|[A-Za-z_]\w*|.)/gm;
    let m;
    while ((m = re.exec(src))) {
      const tok = m[0];
      let cls = "id";
      if (tok.startsWith("#")) cls = "cmt";
      else if (tok.startsWith("\"") || tok.startsWith("'")) cls = "str";
      else if (/^(def|for|in|return|nonlocal|import)$/.test(tok)) cls = "kw";
      else if (/^\d/.test(tok)) cls = "nb";
      else if (/^[A-Za-z_]\w*$/.test(tok) && src[m.index + tok.length] === "(") cls = "fn";
      tokens.push(`<span class="${cls}">${escapeHtml(tok)}</span>`);
    }
    return tokens.join("");
  }

  const highlighted = lines.map(highlight);

  function typedCount(t, lineNo) {
    const caret = caretLine(t);
    if (lineNo < caret - 0.02) return lines[lineNo - LINE0]?.length ?? 0;
    if (lineNo > caret + 0.98) return t < 1.2 && lineNo > 46 ? 0 : lines[lineNo - LINE0]?.length ?? 0;
    const text = lines[lineNo - LINE0] || "";
    const frac = Math.min(1, Math.max(0, caret - lineNo + 1));
    if (t > 1.3 && lineNo <= caret + 8) return text.length;
    return Math.floor(text.length * frac);
  }

  function drawCode(t) {
    const caret = caretLine(t);
    const active = Math.round(caret);
    const rowH = parseFloat(getComputedStyle(codeEl).lineHeight) || 18;
    const visible = Math.ceil(codeEl.clientHeight / rowH) + 2;
    const start = Math.max(LINE0, Math.min(active - 4, LINE0 + lines.length - visible));
    const end = Math.min(LINE0 + lines.length - 1, start + visible);
    let html = "";
    for (let n = start; n <= end; n++) {
      const idx = n - LINE0;
      const full = lines[idx] || "";
      const shown = full.slice(0, typedCount(t, n));
      const dist = Math.abs(n - caret);
      const fade = dist < 6 ? 1 : Math.max(0.18, 1 - (dist - 6) * 0.16);
      const isActive = n === active;
      const caretHtml = isActive ? '<span class="caret"></span>' : "";
      html += `<div class="row${isActive ? " active" : ""}" style="opacity:${fade.toFixed(2)}"><span class="ln">${n}</span><span>${highlight(shown)}${caretHtml}</span></div>`;
    }
    codeEl.innerHTML = html;
  }

  let t = frozen == null || Number.isNaN(frozen) ? 0 : Math.max(0, Math.min(LOOP, frozen));
  let paused = frozen != null;
  let last = performance.now();
  let fps = 30;
  let fpsAcc = 0;
  let fpsN = 0;

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) {
      t += dt;
      if (t > LOOP) {
        t = 0;
        tctx.fillStyle = "#000";
        tctx.fillRect(0, 0, trail.width, trail.height);
      }
    }
    const frame = renderFrame(t);
    paint(frame);
    fpsAcc += 1 / Math.max(dt, 0.001);
    fpsN++;
    if (fpsN >= 8) {
      fps = fpsAcc / fpsN;
      fpsAcc = 0;
      fpsN = 0;
    }
    updateHud(t, frame, paused ? 30 : fps);
    drawCode(t);
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      paused = !paused;
    }
    if (e.key === "r" || e.key === "R") {
      t = 0;
      paused = false;
      tctx.fillStyle = "#000";
      tctx.fillRect(0, 0, trail.width, trail.height);
    }
  });
  artEl.addEventListener("click", () => {
    t = 0;
    paused = false;
  });

  resize();
  requestAnimationFrame(tick);
})();
