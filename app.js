(() => {
  const TAU = Math.PI * 2;
  const LOOP = 20;
  const DRAW0 = 0.3;
  const DRAW1 = 5.6;
  const SPIN0 = DRAW1 + 0.6;
  const TURN = 12;
  const FLOOR = -0.78;
  const BUILD = 3.2;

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
  const stage = document.getElementById("stage");

  const layer = document.createElement("canvas");
  const lctx = layer.getContext("2d");
  const trail = document.createElement("canvas");
  const tctx = trail.getContext("2d", { alpha: false });
  const bloom = document.createElement("canvas");
  const bctx = bloom.getContext("2d", { alpha: false });

  let cols = 0;
  let rows = 0;
  let cellW = 6;
  let cellH = 9;
  let glyphs = null;
  let dpr = 1;
  let viewW = 1;
  let viewH = 1;

  let part, depth, lum, tag, edge, gx, gy, ch;

  const rng = mulberry32(13);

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

  const R = 0.55;
  const TUBE = 0.066;
  const GIRDLE_Y = 0.88;
  const GIRDLE_R = 0.248;
  const TABLE_Y = 1.005;
  const TABLE_R = 0.132;
  const CULET_Y = 0.655;

  function push(bag, x, y, z, nx, ny, nz, kind, id) {
    bag.x.push(x); bag.y.push(y); bag.z.push(z);
    bag.nx.push(nx); bag.ny.push(ny); bag.nz.push(nz);
    bag.kind.push(kind); bag.part.push(id);
  }

  function facet(bag, corners, normal, id) {
    const n = norm3(normal[0], normal[1], normal[2]);
    const [a, b, c] = corners;
    const steps = 15;
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        const u = i / steps;
        const v = j / steps;
        push(
          bag,
          a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v,
          a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v,
          a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v,
          n[0], n[1], n[2], GEM, id,
        );
      }
    }
  }

  function buildRing() {
    const bag = { x: [], y: [], z: [], nx: [], ny: [], nz: [], kind: [], part: [] };

    for (let i = 0; i < 520; i++) {
      const a = (i / 520) * TAU;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const rr = TUBE * (1 - 0.34 * Math.pow(Math.max(cy, 0), 6));
      for (let j = 0; j < 40; j++) {
        const b = (j / 40) * TAU;
        const nx = cx * Math.cos(b);
        const ny = cy * Math.cos(b);
        const nz = Math.sin(b);
        push(bag, cx * R + nx * rr, cy * R + ny * rr, nz * rr * 1.48, nx, ny, nz, BAND, 0);
      }
    }

    for (let i = 0; i < 4; i++) {
      const a = TAU * (i + 0.5) / 4;
      const base = [0.08 * Math.cos(a), R + 0.02, 0.08 * Math.sin(a)];
      const tip = [(GIRDLE_R + 0.016) * Math.cos(a), TABLE_Y - 0.03, (GIRDLE_R + 0.016) * Math.sin(a)];
      const dir = norm3(tip[0] - base[0], tip[1] - base[1], tip[2] - base[2]);
      let side = [dir[1] * 0 - dir[2] * 1, dir[2] * 0 - dir[0] * 0, dir[0] * 1 - dir[1] * 0];
      const sl = Math.hypot(side[0], side[1], side[2]) || 1;
      side = [side[0] / sl, side[1] / sl, side[2] / sl];
      const bit = [
        side[1] * dir[2] - side[2] * dir[1],
        side[2] * dir[0] - side[0] * dir[2],
        side[0] * dir[1] - side[1] * dir[0],
      ];
      for (let u = 0; u <= 36; u++) {
        const k = u / 36;
        const px = base[0] + (tip[0] - base[0]) * k;
        const py = base[1] + (tip[1] - base[1]) * k;
        const pz = base[2] + (tip[2] - base[2]) * k;
        for (let p = 0; p < 12; p++) {
          const phi = (p / 12) * TAU;
          const nx = Math.cos(phi) * side[0] + Math.sin(phi) * bit[0];
          const ny = Math.cos(phi) * side[1] + Math.sin(phi) * bit[1];
          const nz = Math.cos(phi) * side[2] + Math.sin(phi) * bit[2];
          push(bag, px + nx * 0.022, py + ny * 0.022, pz + nz * 0.022, nx, ny, nz, PRONG, 1);
        }
      }
    }

    let id = 10;
    for (let i = 0; i < 16; i++) {
      const a0 = TAU * i / 16;
      const a1 = TAU * (i + 1) / 16;
      const g0 = [GIRDLE_R * Math.cos(a0), GIRDLE_Y, GIRDLE_R * Math.sin(a0)];
      const g1 = [GIRDLE_R * Math.cos(a1), GIRDLE_Y, GIRDLE_R * Math.sin(a1)];
      const t0 = [TABLE_R * Math.cos(a0), TABLE_Y, TABLE_R * Math.sin(a0)];
      const t1 = [TABLE_R * Math.cos(a1), TABLE_Y, TABLE_R * Math.sin(a1)];
      const culet = [0, CULET_Y, 0];
      const e1 = [g1[0] - g0[0], g1[1] - g0[1], g1[2] - g0[2]];
      const e2 = [t0[0] - g0[0], t0[1] - g0[1], t0[2] - g0[2]];
      let crown = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      if (crown[1] < 0) crown = crown.map((v) => -v);
      facet(bag, [g0, g1, t0], crown, id++);
      facet(bag, [g1, t1, t0], [crown[0], crown[1] * 1.12, crown[2]], id++);
      const p1 = [culet[0] - g0[0], culet[1] - g0[1], culet[2] - g0[2]];
      let pav = [
        p1[1] * e1[2] - p1[2] * e1[1],
        p1[2] * e1[0] - p1[0] * e1[2],
        p1[0] * e1[1] - p1[1] * e1[0],
      ];
      if (pav[1] > 0) pav = pav.map((v) => -v);
      facet(bag, [g0, g1, culet], pav, id++);
      facet(bag, [[0, TABLE_Y, 0], t0, t1], [0, 1, 0], id++);
    }

    const n = bag.x.length;
    const order = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (bag.kind[i] === BAND) {
        const ang = Math.atan2(bag.y[i], bag.x[i]) + Math.PI / 2;
        order[i] = Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) / Math.PI;
      } else if (bag.kind[i] === PRONG) {
        order[i] = 1 + ((bag.y[i] - R) / (TABLE_Y - R)) * 0.25;
      } else {
        order[i] = 1.25 + ((bag.y[i] - CULET_Y) / (TABLE_Y - CULET_Y)) * 0.45;
      }
    }
    let orderMax = 0;
    for (let i = 0; i < n; i++) orderMax = Math.max(orderMax, order[i]);
    return { bag, n, order, orderMax };
  }

  const ring = buildRing();

  const sparks = Array.from({ length: 2200 }, () => {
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
  const burst = Array.from({ length: 640 }, () => ({ a: rng() * TAU, j: rng(), z: rng() }));
  const halo = Array.from({ length: 820 }, () => ({ a: rng(), p: rng() }));
  const dust = Array.from({ length: 480 }, () => ({ a: rng(), s: rng(), r: rng(), y: rng() }));
  const stars = Array.from({ length: 86 }, () => ({ x: rng(), y: rng(), p: rng() }));

  function camera() {
    const eye = [0, 0.86, 4.65];
    const target = [0, 0.2, 0];
    const fwd = norm3(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]);
    let right = [fwd[1] * 0 - fwd[2] * 1, fwd[2] * 0 - fwd[0] * 0, fwd[0] * 1 - fwd[1] * 0];
    const rl = Math.hypot(right[0], right[1], right[2]) || 1;
    right = [right[0] / rl, right[1] / rl, right[2] / rl];
    const up = [
      right[1] * fwd[2] - right[2] * fwd[1],
      right[2] * fwd[0] - right[0] * fwd[2],
      right[0] * fwd[1] - right[1] * fwd[0],
    ];
    return { eye, fwd, right, up, view: [-fwd[0], -fwd[1], -fwd[2]] };
  }

  const cam = camera();

  function project(x, y, z) {
    const rx = x - cam.eye[0];
    const ry = y - cam.eye[1];
    const rz = z - cam.eye[2];
    const cx = rx * cam.right[0] + ry * cam.right[1] + rz * cam.right[2];
    const cy = rx * cam.up[0] + ry * cam.up[1] + rz * cam.up[2];
    const cz = rx * cam.fwd[0] + ry * cam.fwd[1] + rz * cam.fwd[2];
    const zz = Math.max(cz, 0.2);
    const portrait = viewH > viewW;
    const F = portrait ? 2.92 : 1.68;
    const aspect = (cols * cellW) / (rows * cellH);
    const centerY = portrait ? 0.27 : 0.33;
    return {
      sx: (0.5 + (cx / zz) * F * 0.5) * cols,
      sy: (centerY - (cy / zz) * F * 0.5 * aspect) * rows,
      z: cz,
    };
  }

  function yawOf(t) {
    return TAU * Math.max(t - SPIN0, 0) / TURN;
  }

  function rotY(x, y, z, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [c * x + s * z, y, -s * x + c * z];
  }

  function ensureAtlas() {
    const chars = " .,:~+*^01|/\\-_#()x&%" + POOLS.join("") + "CEYDAforyou";
    const gw = Math.max(1, Math.ceil(cellW * dpr));
    const gh = Math.max(1, Math.ceil(cellH * dpr));
    const font = `${Math.max(3, Math.round(cellH * 0.95))}px Consolas, Menlo, "Courier New", monospace`;
    glyphs = COLORS.map((col) => {
      const map = new Map();
      for (const glyph of new Set(chars.split(""))) {
        const c = document.createElement("canvas");
        c.width = gw;
        c.height = gh;
        const cx = c.getContext("2d");
        cx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cx.font = font;
        cx.textAlign = "center";
        cx.textBaseline = "middle";
        cx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
        cx.fillText(glyph, cellW / 2, cellH / 2);
        map.set(glyph, c);
      }
      return map;
    });
  }

  function allocGrid() {
    const n = rows * cols;
    part = new Int16Array(n);
    depth = new Float32Array(n);
    lum = new Float32Array(n);
    tag = new Uint8Array(n);
    edge = new Uint8Array(n);
    gx = new Float32Array(n);
    gy = new Float32Array(n);
    ch = new Array(n);
  }

  function resize() {
    const cssW = Math.max(1, stage.clientWidth);
    const cssH = Math.max(1, stage.clientHeight);
    const portrait = cssH > cssW * 1.05;
    dpr = Math.min(window.devicePixelRatio || 1, portrait ? 3 : 2);
    viewW = portrait ? cssW : 1080;
    viewH = portrait ? cssH : 960;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    cols = 168;
    if (portrait) {
      cellW = viewW / cols;
      cellH = cellW * 1.5;
      rows = Math.max(48, Math.floor(viewH / cellH));
    } else {
      rows = 100;
      cellW = viewW / cols;
      cellH = viewH / rows;
    }
    stage.style.setProperty("--hud-size", Math.max(portrait ? 13 : 10, cssH * (portrait ? 0.018 : 0.016)) + "px");
    trail.width = canvas.width;
    trail.height = canvas.height;
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.fillStyle = "#000";
    tctx.fillRect(0, 0, trail.width, trail.height);
    bloom.width = Math.max(1, Math.floor(canvas.width / 4));
    bloom.height = Math.max(1, Math.floor(canvas.height / 4));
    layer.width = canvas.width;
    layer.height = canvas.height;
    allocGrid();
    ensureAtlas();
  }

  function fillChar(level, seed, t) {
    const pool = POOLS[Math.max(0, Math.min(3, level))];
    const i = Math.abs(seed + Math.floor(t * 4) + (seed % 11)) % pool.length;
    return pool[i];
  }

  function outlineChar(ox, oy) {
    const ax = Math.abs(ox);
    const ay = Math.abs(oy);
    if (ax + ay === 0) return "+";
    if (ax > 2 * ay) return "|";
    if (ay > 2 * ax) return oy > 0 ? "_" : "-";
    return ox * oy > 0 ? "/" : "\\";
  }

  function renderFrame(t) {
    const yaw = yawOf(t);
    const head = ((t - DRAW0) / (DRAW1 - DRAW0)) * ring.orderMax;
    const key = norm3(0, 0.8, 0.6);
    const rim = norm3(Math.cos(t * 0.9), 0.5, Math.sin(t * 0.9));
    const halfK = norm3(key[0] + cam.view[0], key[1] + cam.view[1], key[2] + cam.view[2]);
    const halfR = norm3(rim[0] + cam.view[0], rim[1] + cam.view[1], rim[2] + cam.view[2]);
    const flash = Math.exp(-(((t - DRAW1 - 0.15) / 0.18) ** 2));
    const cells = rows * cols;

    part.fill(-9);
    depth.fill(99);
    lum.fill(0);
    tag.fill(0);
    edge.fill(0);
    gx.fill(0);
    gy.fill(0);
    for (let i = 0; i < cells; i++) ch[i] = " ";

    const bag = ring.bag;
    let glints = 0;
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
        ? 0.5 + 0.35 * diff + 0.9 * Math.min(spec, 1.2)
        : 0.8 + 0.2 * diff + 1.4 * Math.min(spec, 1.3);
      let kind = bag.kind[i];
      if (!metal && spec > 0.18) {
        glints++;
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
        const rp = project(p[0], 2 * FLOOR - p[1] - 0.06, p[2]);
        put(rp.sx, rp.sy, rp.z + 0.35, 0.22 * Math.min(shade, 1.2), REFL, -1);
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
      if (part[i] >= -1) continue;
      lum[i] = tw * dustOn * 0.55;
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
      if (part[i] >= -1 || part[i] === -3) continue;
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
      const p = project(
        src[0] + Math.cos(sp.ang) * sp.speed * age,
        src[1] + sp.rise * age - 1.1 * age * age,
        src[2] + Math.sin(sp.ang) * sp.speed * age,
      );
      const ix = p.sx | 0;
      const iy = p.sy | 0;
      if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
      const i = iy * cols + ix;
      if (part[i] >= -1) continue;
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
        if (part[i] >= -1) continue;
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
        if (part[i] >= -1) continue;
        lum[i] = Math.min(1, glow);
        tag[i] = h.p > 0.5 ? DUST : GLINT;
        part[i] = -3;
        ch[i] = glow > 0.7 ? "*" : glow > 0.35 ? "+" : ".";
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (part[i] < 0) continue;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx;
            const ny = y + dy;
            let np = -9;
            let nz = 99;
            if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) {
              const j = ny * cols + nx;
              np = part[j];
              nz = depth[j];
            }
            const out = np < 0 || (np !== part[i] && nz > depth[i] + 0.02);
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
        if (part[i] < 0) continue;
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

    for (let i = 0; i < cells; i++) {
      if (ch[i] !== " " || lum[i] <= 0.02) continue;
      if (part[i] !== -1 && part[i] !== -3) continue;
      const y = (i / cols) | 0;
      const x = i % cols;
      if (tag[i] === REFL) ch[i] = fillChar(Math.max(0, Math.min(1, (lum[i] * 6) | 0)), (y * 31 + x) % 9973, t);
      else if (tag[i] === STAR) ch[i] = ".";
      else if (tag[i] === DUST) ch[i] = lum[i] > 0.7 ? "*" : lum[i] > 0.35 ? "+" : ".";
      else ch[i] = (x + y) % 3 === 0 ? "&" : (x + y) % 3 === 1 ? "8" : "%";
    }

    sparkle.sort((a, b) => lum[b] - lum[a]);
    for (let n = 0; n < Math.min(6, sparkle.length); n++) {
      const i = sparkle[n];
      const cy = (i / cols) | 0;
      const cx = i % cols;
      const pulse = 0.5 + 0.5 * Math.sin(t * 7 + n * 1.7);
      const reach = (5 + 9 * pulse) | 0;
      for (let dist = 1; dist <= reach; dist++) {
        const fade = 1 - dist / (reach + 1);
        const arms = [[0, 1, "-"], [0, -1, "-"], [1, 0, "|"], [-1, 0, "|"]];
        for (const [dy, dx, glyph] of arms) {
          const yy = cy + dy * dist;
          const xx = cx + dx * dist * 2;
          if (yy < 0 || xx < 0 || yy >= rows || xx >= cols) continue;
          const j = yy * cols + xx;
          if (part[j] >= 0 || lum[j] >= fade) continue;
          ch[j] = glyph;
          lum[j] = fade;
          tag[j] = GLINT;
        }
        if (dist <= reach / 2) {
          const diags = [[1, 1, "\\"], [-1, -1, "\\"], [1, -1, "/"], [-1, 1, "/"]];
          for (const [dy, dx, glyph] of diags) {
            const yy = cy + dy * dist;
            const xx = cx + dx * dist;
            if (yy < 0 || xx < 0 || yy >= rows || xx >= cols) continue;
            const j = yy * cols + xx;
            if (part[j] >= 0 || lum[j] >= fade * 0.7) continue;
            ch[j] = glyph;
            lum[j] = fade * 0.7;
            tag[j] = GLINT;
          }
        }
      }
      ch[i] = "*";
      lum[i] = 1;
    }

    writeDedication(t);
    return { letters, glints, deg: ((yaw * 180) / Math.PI) % 360 };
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

  function captionScale() {
    return viewH > viewW ? 3 : (cols >= 120 ? 2 : 1);
  }

  function stampLine(text, top, alpha, kind, t, reveal) {
    if (alpha <= 0.02) return;
    const scale = captionScale();
    const gap = scale;
    const width = text.length * 5 * scale + (text.length - 1) * gap;
    let x0 = Math.floor((cols - width) / 2);
    const shown = Math.max(1, Math.ceil(text.length * Math.min(1, reveal)));
    for (let n = 0; n < shown; n++) {
      const glyph = BITMAP[text[n]] || BITMAP[" "];
      const letterAlpha = n === shown - 1 ? alpha * Math.min(1, reveal * text.length - n) : alpha;
      for (let gy0 = 0; gy0 < 7; gy0++) {
        for (let gx0 = 0; gx0 < 5; gx0++) {
          if (glyph[gy0][gx0] !== "1") continue;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const x = x0 + gx0 * scale + sx;
              const y = top + gy0 * scale + sy;
              if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
              const i = y * cols + x;
              const seed = (y * 7919 + x * 104729) % 9973;
              ch[i] = fillChar(3, seed, t);
              lum[i] = Math.max(lum[i], letterAlpha);
              tag[i] = kind;
            }
          }
        }
      }
      x0 += 5 * scale + gap;
    }
  }

  function writeDedication(t) {
    const scale = captionScale();
    const lineH = 7 * scale;
    const portrait = viewH > viewW;
    const reserve = portrait ? Math.max(18, Math.ceil(rows * 0.13)) : 12;
    const yoursTop = portrait ? rows - reserve - lineH : rows - lineH - 11;
    const top = portrait ? yoursTop - lineH - 3 : rows - lineH * 2 - 12;
    const named = smooth((t - DRAW1 - 0.2) / 0.6);
    const yours = smooth((t - DRAW1 - 0.8) / 0.6);
    if (named > 0.02 || yours > 0.02) {
      const bottom = portrait ? yoursTop + lineH + 1 : rows - 12;
      for (let y = Math.max(0, top - 6); y <= bottom && y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          if (part[i] >= 0) continue;
          ch[i] = " ";
          lum[i] = 0;
        }
      }
    }
    stampLine("CEYDA", top, named, GLINT, t, named);
    stampLine("for you", yoursTop, yours, FIRE_R, t, yours);
  }

  function paint() {
    const w = canvas.width;
    const h = canvas.height;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, w, h);
    const ox = Math.round((viewW * dpr - cols * cellW * dpr) / 2);
    const oy = Math.round((viewH * dpr - rows * cellH * dpr) / 2);
    const stepX = cellW * dpr;
    const stepY = cellH * dpr;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const glyph = ch[i];
        if (!glyph || glyph === " " || lum[i] <= 0.02) continue;
        const atlas = glyphs[tag[i]] || glyphs[0];
        const img = atlas.get(glyph) || atlas.get(".");
        lctx.globalAlpha = Math.min(1, lum[i]);
        lctx.drawImage(img, ox + x * stepX, oy + y * stepY);
      }
    }
    lctx.globalAlpha = 1;

    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.fillStyle = "rgba(0,0,0,0.5)";
    tctx.fillRect(0, 0, w, h);
    tctx.globalCompositeOperation = "lighter";
    tctx.drawImage(layer, 0, 0);
    tctx.globalCompositeOperation = "source-over";

    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.fillStyle = "#000";
    bctx.fillRect(0, 0, bloom.width, bloom.height);
    bctx.filter = "blur(2px)";
    bctx.drawImage(trail, 0, 0, bloom.width, bloom.height);
    bctx.filter = "none";

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(trail, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.55;
    ctx.drawImage(bloom, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function letterLabel(n) {
    if (n < 1000) return "0," + String(n).padStart(3, "0");
    return n.toLocaleString("en-US");
  }

  let t = frozen == null || Number.isNaN(frozen) ? 0 : Math.max(0, Math.min(LOOP, frozen));
  let paused = frozen != null;
  let origin = performance.now();
  let lastDraw = 0;

  function tick(now) {
    if (!paused) {
      t = ((now - origin) / 1000) % LOOP;
      if (t < 0.05 && now - origin > 1000) {
        tctx.fillStyle = "#000";
        tctx.fillRect(0, 0, trail.width, trail.height);
      }
    }
    if (now - lastDraw >= 1000 / 60 || frozen != null) {
      lastDraw = now;
      const frame = renderFrame(t);
      paint();
      const blink = Math.floor(t * 2) % 2 === 0 ? "●" : " ";
      timerEl.textContent = `${blink} t ${t.toFixed(2).padStart(5, "0")}s`;
      rotationEl.textContent = `rotation ${frame.deg.toFixed(2).padStart(6, "0")}°`;
      glintsEl.textContent = `glints ${String(frame.glints).padStart(4, " ")}`;
      lettersEl.textContent = `letters ${letterLabel(frame.letters)}`;
    }
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      if (paused) {
        paused = false;
        origin = performance.now() - t * 1000;
      } else paused = true;
    }
    if (e.key === "r" || e.key === "R") {
      t = 0;
      paused = false;
      origin = performance.now();
      tctx.fillStyle = "#000";
      tctx.fillRect(0, 0, trail.width, trail.height);
    }
  });
  stage.addEventListener("click", () => {
    t = 0;
    paused = false;
    origin = performance.now();
  });

  resize();
  requestAnimationFrame(tick);
})();
