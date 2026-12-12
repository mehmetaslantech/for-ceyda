(() => {
  const TAU = Math.PI * 2;
  const LOOP = 16;
  const DRAW0 = 0.18;
  const DRAW1 = 3.7;
  const SPIN0 = 4.05;
  const TURN = 8.2;
  const FLOOR = -0.72;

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

  const layer = document.createElement("canvas");
  const lctx = layer.getContext("2d", { alpha: true });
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
  let codeH = 1;
  let codeLine = 18;

  let part;
  let depth;
  let lum;
  let tag;
  let edge;
  let gx;
  let gy;
  let ch;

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

  const R_BAND = 0.62;
  const TUBE = 0.052;
  const GIRDLE_Y = 0.9;
  const GIRDLE_R = 0.172;
  const TABLE_Y = 1.07;
  const TABLE_R = 0.074;
  const CULET_Y = 0.705;

  function pushPoint(bag, x, y, z, nx, ny, nz, kind, partId) {
    bag.x.push(x);
    bag.y.push(y);
    bag.z.push(z);
    bag.nx.push(nx);
    bag.ny.push(ny);
    bag.nz.push(nz);
    bag.kind.push(kind);
    bag.part.push(partId);
  }

  function sampleFacet(bag, corners, normal, partId) {
    const n = norm3(normal[0], normal[1], normal[2]);
    const [a, b, c] = corners;
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        const u = i / steps;
        const v = j / steps;
        pushPoint(
          bag,
          a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v,
          a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v,
          a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v,
          n[0], n[1], n[2], GEM, partId,
        );
      }
    }
  }

  function buildRing() {
    const bag = { x: [], y: [], z: [], nx: [], ny: [], nz: [], kind: [], part: [] };

    for (let i = 0; i < 480; i++) {
      const a = (i / 480) * TAU;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const thin = 1 - 0.12 * Math.pow(Math.max(cy, 0), 8);
      const rr = TUBE * thin;
      for (let j = 0; j < 20; j++) {
        const b = (j / 20) * TAU;
        const cb = Math.cos(b);
        const sb = Math.sin(b);
        const nx = cx * cb;
        const ny = cy * cb;
        const nz = sb;
        pushPoint(
          bag,
          cx * R_BAND + nx * rr,
          cy * R_BAND + ny * rr,
          nz * rr * 1.22,
          nx, ny, nz, BAND, 0,
        );
      }
    }

    for (let i = 0; i < 4; i++) {
      const a = TAU * (i + 0.5) / 4;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      for (let u = 0; u <= 36; u++) {
        const k = u / 36;
        const ease = k * k * (3 - 2 * k);
        const rad = 0.11 + (GIRDLE_R * 0.9 - 0.11) * ease;
        const y = (R_BAND + TUBE * 0.2) + (GIRDLE_Y - 0.012 - (R_BAND + TUBE * 0.2)) * k;
        const bow = Math.sin(k * Math.PI) * 0.012;
        const px = (rad + bow) * ca;
        const pz = (rad + bow) * sa;
        for (let p = 0; p < 8; p++) {
          const phi = (p / 8) * TAU;
          const nx = Math.cos(phi) * ca;
          const nz = Math.cos(phi) * sa;
          const ny = Math.sin(phi);
          pushPoint(bag, px + nx * 0.013, y + ny * 0.013, pz + nz * 0.013, nx, ny, nz, PRONG, 1);
        }
      }
    }

    const facets = 16;
    for (let i = 0; i < 280; i++) {
      const a = (i / 280) * TAU;
      const sector = Math.floor((a / TAU) * facets);
      const tilt = (sector % 2 === 0 ? 1 : -1) * 0.22;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      for (let r = 0; r <= 8; r++) {
        const k = r / 8;
        pushPoint(bag, ca * TABLE_R * k, TABLE_Y, sa * TABLE_R * k, tilt * 0.15, 1, -tilt * 0.15, GEM, 10 + sector);
      }
      for (let s = 0; s <= 10; s++) {
        const k = s / 10;
        const rad = TABLE_R + (GIRDLE_R - TABLE_R) * k;
        const y = TABLE_Y + (GIRDLE_Y - TABLE_Y) * k;
        const n = norm3(ca + tilt, 0.72, sa - tilt);
        pushPoint(bag, ca * rad, y, sa * rad, n[0], n[1], n[2], GEM, 26 + sector);
      }
      for (let s = 0; s <= 3; s++) {
        const y = GIRDLE_Y - 0.012 + s * 0.008;
        pushPoint(bag, ca * GIRDLE_R, y, sa * GIRDLE_R, ca, 0.08, sa, GEM, 42 + sector);
      }
      for (let s = 0; s <= 12; s++) {
        const k = s / 12;
        const rad = GIRDLE_R * (1 - k);
        const y = GIRDLE_Y + (CULET_Y - GIRDLE_Y) * k;
        const n = norm3(ca - tilt, -0.55, sa + tilt);
        pushPoint(bag, ca * rad, y, sa * rad, n[0], n[1], n[2], GEM, 58 + sector);
      }
    }

    const n = bag.x.length;
    const order = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (bag.kind[i] === BAND) {
        const ang = Math.atan2(bag.y[i], bag.x[i]) + Math.PI / 2;
        order[i] = Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) / Math.PI;
      } else if (bag.kind[i] === PRONG) {
        order[i] = 1.02 + ((bag.y[i] - R_BAND) / (GIRDLE_Y - R_BAND)) * 0.22;
      } else {
        order[i] = 1.26 + ((bag.y[i] - CULET_Y) / (TABLE_Y - CULET_Y)) * 0.42;
      }
    }
    let orderMax = 0;
    for (let i = 0; i < n; i++) orderMax = Math.max(orderMax, order[i]);
    return { bag, n, order, orderMax };
  }

  const ring = buildRing();

  const sparks = Array.from({ length: 640 }, () => {
    const idx = Math.floor(rng() * ring.n);
    return {
      idx,
      born: DRAW0 + (ring.order[idx] / ring.orderMax) * (DRAW1 - DRAW0),
      life: 0.55 + 0.7 * rng(),
      ang: rng() * TAU,
      speed: 0.28 + 0.45 * rng(),
      rise: 0.35 + 0.7 * rng(),
      spark: rng() > 0.62,
    };
  });

  const burst = Array.from({ length: 280 }, () => ({ a: rng() * TAU, j: rng(), z: rng() }));
  const halo = Array.from({ length: 220 }, () => ({ a: rng(), p: rng() }));
  const dust = Array.from({ length: 150 }, () => ({ a: rng(), s: rng(), r: rng(), y: rng() }));
  const stars = Array.from({ length: 46 }, () => ({ x: rng(), y: rng(), p: rng() }));

  function cameraBasis() {
    const eye = [0.03, 1.36, 4.7];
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
    const zz = Math.max(cz, 0.25);
    const scale = cols >= 110 && rows >= 74 ? 2 : 1;
    const room = Math.max(24, rows - (14 * scale + 4));
    const F = 2.55 * Math.min(1, room / 52);
    const pix = (cx / zz) * F * 0.46 * viewW;
    const piy = (cy / zz) * F * 0.46 * viewW;
    return {
      sx: cols * 0.5 + pix / cellW,
      sy: rows * 0.36 - piy / cellH,
      z: cz,
    };
  }

  function yawOf(t) {
    const u = Math.max(0, t - SPIN0);
    const ramp = 0.7;
    const eased = u < ramp ? (u * u) / (2 * ramp) : u - ramp * 0.5;
    return TAU * eased / TURN;
  }

  function rotY(x, y, z, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [c * x + s * z, y, -s * x + c * z];
  }

  function rotX(x, y, z, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [x, c * y - s * z, s * y + c * z];
  }

  function pose(x, y, z, yaw, pitch, lift) {
    const spun = rotY(x, y, z, yaw);
    const tilted = rotX(spun[0], spun[1], spun[2], pitch);
    tilted[1] += lift;
    return tilted;
  }

  function ensureAtlas() {
    const chars = " .,:~+*^01|/\\-_#()x&%" + POOLS.join("") + "CEYDAforyou";
    const gw = Math.max(1, Math.ceil(cellW * dpr));
    const gh = Math.max(1, Math.ceil(cellH * dpr));
    const font = `600 ${Math.max(8, Math.round(cellH * 0.92))}px Consolas, "Courier New", monospace`;
    glyphs = COLORS.map((col) => {
      const map = new Map();
      for (const ch of new Set(chars.split(""))) {
        const c = document.createElement("canvas");
        c.width = gw;
        c.height = gh;
        const cx = c.getContext("2d");
        cx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cx.font = font;
        cx.textAlign = "center";
        cx.textBaseline = "middle";
        cx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
        cx.fillText(ch, cellW / 2, cellH / 2 + 0.3);
        map.set(ch, c);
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
    const narrow = window.innerWidth < 700;
    dpr = Math.min(window.devicePixelRatio || 1, narrow ? 1.25 : 1.6);
    viewW = Math.max(1, artEl.clientWidth);
    viewH = Math.max(1, artEl.clientHeight);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    canvas.style.width = viewW + "px";
    canvas.style.height = viewH + "px";
    cellW = Math.max(4, Math.min(6, Math.round(viewW / 124)));
    cellH = Math.round(cellW * 1.42);
    cols = Math.max(36, Math.floor(viewW / cellW));
    rows = Math.max(28, Math.floor(viewH / cellH));
    bloom.width = Math.max(1, Math.floor(canvas.width / 5));
    bloom.height = Math.max(1, Math.floor(canvas.height / 5));
    layer.width = canvas.width;
    layer.height = canvas.height;
    codeH = codeEl.clientHeight || 1;
    codeLine = parseFloat(getComputedStyle(codeEl).lineHeight) || 18;
    allocGrid();
    ensureAtlas();
    codeKey = "";
  }

  function fillChar(level, seed, t) {
    const pool = POOLS[Math.max(0, Math.min(3, level))];
    const i = Math.abs(seed + Math.floor(t * 2.2) + (seed % 11)) % pool.length;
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
    const built = smooth((t - DRAW1 + 0.2) / 0.8);
    const pitch = built * 0.055 * Math.sin(t * 0.85);
    const lift = built * 0.028 * Math.sin(t * 1.25);
    const head = smooth((t - DRAW0) / (DRAW1 - DRAW0)) * ring.orderMax;
    const key = norm3(0.15, 0.86, 0.48);
    const rim = norm3(Math.cos(t * 1.15), 0.42, Math.sin(t * 1.15));
    const halfK = norm3(key[0] + cam.view[0], key[1] + cam.view[1], key[2] + cam.view[2]);
    const halfR = norm3(rim[0] + cam.view[0], rim[1] + cam.view[1], rim[2] + cam.view[2]);
    const flash = Math.exp(-(((t - DRAW1 - 0.08) / 0.16) ** 2));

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
      const k = smooth((head - ring.order[i]) / 0.045);
      const tip = Math.abs(head - ring.order[i]) < 0.03;
      if (k < 0.02 && !tip) continue;

      const p = pose(bag.x[i], bag.y[i], bag.z[i], yaw, pitch, lift);
      const n0 = rotY(bag.nx[i], bag.ny[i], bag.nz[i], yaw);
      const n = rotX(n0[0], n0[1], n0[2], pitch);
      const pr = project(p[0], p[1], p[2]);

      const metal = bag.kind[i] !== GEM;
      const diff = Math.max(0, n[0] * key[0] + n[1] * key[1] + n[2] * key[2]);
      const specK = Math.max(0, n[0] * halfK[0] + n[1] * halfK[1] + n[2] * halfK[2]);
      const specR = Math.max(0, n[0] * halfR[0] + n[1] * halfR[1] + n[2] * halfR[2]);
      const spec = specK ** 28 + 0.85 * specR ** 18;
      let shade = metal
        ? 0.32 + 0.46 * diff + 0.42 * Math.min(spec, 1.15)
        : 0.4 + 0.38 * diff + 0.78 * Math.min(spec, 1.25);
      let kind = bag.kind[i];
      if (!metal && spec > 0.16) {
        const fire = (bag.part[i] + Math.floor(t * 8)) % 4;
        kind = fire === 0 ? GLINT : fire === 1 ? FIRE_R : fire === 2 ? FIRE_B : FIRE_G;
      } else if (metal && spec > 0.55) {
        kind = GLINT;
      }

      if (k < 0.98) {
        shade = tip ? 1.25 : shade * (0.28 + 0.72 * k);
        if (tip) kind = GLINT;
      }
      shade *= 1 + 0.7 * flash;
      put(pr.sx, pr.sy, pr.z, shade, kind, k >= 0.98 ? bag.part[i] : -2);

      if (k >= 0.98 && (i % 3) === 0) {
        const ry = 2 * FLOOR - p[1] - 0.04;
        const rp = project(p[0], ry, p[2]);
        put(rp.sx, rp.sy, rp.z + 0.55, 0.18 * Math.min(shade, 1), REFL, -1);
      }
    }

    const dustOn = smooth((t - 1.1) / 1.2);
    for (const d of dust) {
      const a = d.a * TAU + t * (0.35 + 0.45 * d.s);
      const r = 0.95 + 0.7 * d.r;
      const y = ((d.y * 2.2 + t * 0.1) % 2.2) - 0.75;
      const p = project(Math.cos(a) * r, y, Math.sin(a) * r * 0.65);
      const tw = 0.22 + 0.78 * Math.max(0, Math.sin(t * (2.2 + 2.4 * d.s) + d.a * 40)) ** 4;
      const ix = p.sx | 0;
      const iy = p.sy | 0;
      if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
      const i = iy * cols + ix;
      if (part[i] !== -9) continue;
      lum[i] = tw * dustOn * 0.38;
      tag[i] = DUST;
      part[i] = -3;
      ch[i] = lum[i] > 0.55 ? "+" : ".";
    }

    for (const s of stars) {
      const p = project(s.x * 10 - 5, s.y * 6 - 1.4, -6);
      const ix = p.sx | 0;
      const iy = p.sy | 0;
      if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
      const i = iy * cols + ix;
      if (part[i] !== -9) continue;
      lum[i] = 0.08 + 0.08 * Math.sin(t * 2 + s.p * TAU);
      tag[i] = STAR;
      part[i] = -3;
      ch[i] = ".";
    }

    for (const sp of sparks) {
      const age = t - sp.born;
      if (age <= 0 || age >= sp.life) continue;
      const fade = (1 - age / sp.life) ** 1.4;
      const src = pose(bag.x[sp.idx], bag.y[sp.idx], bag.z[sp.idx], yaw, pitch, lift);
      const p = project(
        src[0] + Math.cos(sp.ang) * sp.speed * age,
        src[1] + sp.rise * age - 0.9 * age * age,
        src[2] + Math.sin(sp.ang) * sp.speed * age,
      );
      const ix = p.sx | 0;
      const iy = p.sy | 0;
      if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
      const i = iy * cols + ix;
      if (part[i] !== -9) continue;
      lum[i] = Math.min(1, fade);
      tag[i] = sp.spark ? GLINT : DUST;
      part[i] = -3;
      ch[i] = fade > 0.65 ? "*" : fade > 0.3 ? "+" : ".";
    }

    const bk = t - DRAW1 - 0.05;
    if (bk >= 0 && bk <= 0.9) {
      const glow = (1 - bk / 0.9) ** 1.5;
      for (const b of burst) {
        const r = 0.22 + 0.7 * (1 - Math.exp(-bk * 3.2)) * (0.9 + 0.16 * b.j);
        const p = project(Math.cos(b.a) * r, 0.92 + Math.sin(b.a) * r * 0.55, (b.z - 0.5) * 0.05);
        const ix = p.sx | 0;
        const iy = p.sy | 0;
        if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
        const i = iy * cols + ix;
        if (part[i] !== -9) continue;
        lum[i] = glow * 0.85;
        tag[i] = b.j < 0.25 ? FIRE_R : b.j < 0.45 ? FIRE_B : b.j < 0.6 ? FIRE_G : GLINT;
        part[i] = -3;
        ch[i] = (ix + iy) % 3 === 0 ? "*" : ".";
      }
    }

    const haloOn = smooth((t - DRAW1 - 0.15) / 0.9);
    if (haloOn > 0) {
      const half = halo.length / 2;
      for (let n = 0; n < halo.length; n++) {
        const h = halo[n];
        const orbit = n < half ? 0 : 1;
        const tilt = orbit === 0 ? 0.62 : -0.48;
        const a = h.a * TAU + t * (orbit === 0 ? 1.15 : -0.9);
        const x0 = Math.cos(a) * 0.92;
        const y0 = Math.sin(a) * 0.28;
        const z0 = Math.sin(a) * 0.82;
        const c = Math.cos(tilt);
        const s = Math.sin(tilt);
        const p = project(x0 * c - y0 * s, x0 * s + y0 * c + 0.38 + lift, z0);
        const headp = (h.a * 37 + t * 1.6) % 1;
        const glow = haloOn * (0.12 + 0.88 * Math.max(0, 1 - headp * 3.2));
        const ix = p.sx | 0;
        const iy = p.sy | 0;
        if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) continue;
        const i = iy * cols + ix;
        if (part[i] !== -9) continue;
        lum[i] = Math.min(1, glow);
        tag[i] = h.p > 0.5 ? DUST : GLINT;
        part[i] = -3;
        ch[i] = glow > 0.65 ? "*" : ".";
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (part[i] < -2) continue;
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
            const out = np < -2 || (np !== part[i] && (nz > depth[i] + 0.012 || part[i] >= 10));
            if (!out) continue;
            gx[i] += dx;
            gy[i] += dy;
            if (dx === 0 || dy === 0) edge[i] = 1;
          }
        }
      }
    }

    let letters = 0;
    let glints = 0;
    const sparkle = [];
    for (let i = 0; i < ring.n; i++) {
      if (bag.kind[i] !== GEM || ring.order[i] > head) continue;
      const n0 = rotY(bag.nx[i], bag.ny[i], bag.nz[i], yaw);
      const n = rotX(n0[0], n0[1], n0[2], pitch);
      const specK = Math.max(0, n[0] * halfK[0] + n[1] * halfK[1] + n[2] * halfK[2]);
      const specR = Math.max(0, n[0] * halfR[0] + n[1] * halfR[1] + n[2] * halfR[2]);
      if (specK ** 28 + 0.85 * specR ** 18 > 0.16) glints++;
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (part[i] < -2) continue;
        letters++;
        const seed = (y * 7919 + x * 104729) % 9973;
        const level = Math.max(0, Math.min(3, (lum[i] * 3.2) | 0));
        if (tag[i] === GLINT || tag[i] === FIRE_R || tag[i] === FIRE_B || tag[i] === FIRE_G) {
          ch[i] = lum[i] > 0.85 ? "*" : "+";
          if (lum[i] > 0.7) sparkle.push(i);
        } else if (edge[i] && lum[i] > 0.55) {
          ch[i] = outlineChar(gx[i], gy[i]);
          lum[i] = Math.max(0.7, lum[i]);
        } else {
          ch[i] = fillChar(level, seed, t);
          lum[i] = Math.max(0.28, Math.min(1, lum[i]));
        }
      }
    }

    sparkle.sort((a, b) => lum[b] - lum[a]);
    for (let n = 0; n < Math.min(3, sparkle.length); n++) {
      const i = sparkle[n];
      const cy = (i / cols) | 0;
      const cx = i % cols;
      const pulse = 0.45 + 0.55 * Math.sin(t * 6.5 + n * 1.7);
      const reach = (3 + 3 * pulse) | 0;
      for (let dist = 1; dist <= reach; dist++) {
        const fade = 1 - dist / (reach + 1);
        const arms = [[0, 1, "-"], [0, -1, "-"], [1, 0, "|"], [-1, 0, "|"]];
        for (const [dy, dx, glyphCh] of arms) {
          const yy = cy + dy * dist;
          const xx = cx + dx * dist * 2;
          if (yy < 0 || xx < 0 || yy >= rows || xx >= cols) continue;
          const j = yy * cols + xx;
          if (part[j] >= -2 || lum[j] >= fade * 0.5) continue;
          ch[j] = glyphCh;
          lum[j] = fade * 0.5;
          tag[j] = GLINT;
        }
        if (dist <= 2) {
          const diags = [[1, 1, "\\"], [-1, -1, "\\"], [1, -1, "/"], [-1, 1, "/"]];
          for (const [dy, dx, glyphCh] of diags) {
            const yy = cy + dy * dist;
            const xx = cx + dx * dist;
            if (yy < 0 || xx < 0 || yy >= rows || xx >= cols) continue;
            const j = yy * cols + xx;
            if (part[j] >= -2 || lum[j] >= fade * 0.36) continue;
            ch[j] = glyphCh;
            lum[j] = fade * 0.36;
            tag[j] = GLINT;
          }
        }
      }
      ch[i] = "*";
      lum[i] = 1;
    }

    for (let i = 0; i < cells; i++) {
      if (part[i] !== -1 && part[i] !== -3) continue;
      if (ch[i] !== " " || lum[i] <= 0.02) continue;
      const y = (i / cols) | 0;
      const x = i % cols;
      if (tag[i] === REFL) ch[i] = fillChar(0, (y * 31 + x) % 9973, t);
      else if (tag[i] === STAR) ch[i] = ".";
      else if (tag[i] === DUST) ch[i] = lum[i] > 0.55 ? "+" : ".";
      else if (ch[i] === " ") ch[i] = lum[i] > 0.6 ? "*" : ".";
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
    return cols >= 110 && rows >= 74 ? 2 : 1;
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
    const intro = smooth((t - 0.04) / 0.4) * (1 - smooth((t - 1.15) / 0.35));
    stampLine("CEYDA", Math.floor(rows * 0.4), intro, GLINT, t, smooth((t - 0.04) / 0.5));

    const scale = captionScale();
    const lineH = 7 * scale;
    const named = smooth((t - DRAW1 - 0.15) / 0.45);
    stampLine("CEYDA", rows - lineH * 2 - 1, named, GLINT, t, named);

    const yours = smooth((t - DRAW1 - 0.7) / 0.45);
    stampLine("for you", rows - lineH, yours, FIRE_R, t, yours);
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
        const glyphCh = ch[i];
        if (!glyphCh || glyphCh === " " || lum[i] <= 0.03) continue;
        const atlas = glyphs[tag[i]] || glyphs[0];
        const img = atlas.get(glyphCh) || atlas.get(".");
        lctx.globalAlpha = Math.min(1, lum[i]);
        lctx.drawImage(img, ox + x * stepX, oy + y * stepY);
      }
    }
    lctx.globalAlpha = 1;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(layer, 0, 0);
    if (params.get("raw") === "1") return;

    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.fillStyle = "#000";
    bctx.fillRect(0, 0, bloom.width, bloom.height);
    bctx.filter = "blur(2px)";
    bctx.drawImage(layer, 0, 0, bloom.width, bloom.height);
    bctx.filter = "none";
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.38;
    ctx.drawImage(bloom, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function letterLabel(n) {
    if (n < 1000) return "0," + String(n).padStart(3, "0");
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
TURN = 8.2
DRAW = (0.18, 3.7)

R_BAND, TUBE = 0.58, 0.07
GIRDLE_Y, GIRDLE_R = 0.86, 0.215
TABLE_Y, TABLE_R, CULET_Y = 1.02, 0.112, 0.69

def band():
    a, b = np.meshgrid(np.linspace(0, TAU, 480), np.linspace(0, TAU, 20))
    rr = TUBE * (1 - 0.18 * np.clip(np.sin(a), 0, 1) ** 10)
    c = np.stack([np.cos(a), np.sin(a), np.zeros_like(a)], -1)
    n = c * np.cos(b)[..., None] + np.array([0, 0, 1.0]) * np.sin(b)[..., None]
    p = c * R_BAND + n * np.stack([rr, rr, rr * 1.08], -1)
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
        base = np.array([0.11 * np.cos(a), R_BAND + 0.02, 0.11 * np.sin(a)])
        tip = np.array([GIRDLE_R * 0.9 * np.cos(a), GIRDLE_Y, GIRDLE_R * 0.9 * np.sin(a)])
        u, phi = [x.ravel() for x in np.meshgrid(np.linspace(0, 1, 36), np.linspace(0, TAU, 8))]
        d = (tip - base) / np.linalg.norm(tip - base)
        s = np.cross(d, [0, 0, 1.0]); s /= np.linalg.norm(s)
        w = np.cross(s, d)
        n = np.cos(phi)[:, None] * s + np.sin(phi)[:, None] * w
        P.append(base + u[:, None] * (tip - base) + n * 0.013), N.append(n)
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
    key = np.array([0.15, 0.86, 0.48])
    rim = np.array([np.cos(t * 1.15), 0.42, np.sin(t * 1.15)])
    return key / np.linalg.norm(key), rim / np.linalg.norm(rim)

def spin(t):
    return TAU * max(t - 4.05, 0) / TURN

def rot_y(p, a):
    c, s = np.cos(a), np.sin(a)
    return np.stack([c * p[:, 0] + s * p[:, 2], p[:, 1], -s * p[:, 0] + c * p[:, 2]], 1)

def draw_order():
    """when each point appears: the band draws itself from the bottom up,
    then the prongs rise, then the diamond fills in from its tip"""
    p = RING_P
    up_band = np.abs(np.angle(np.exp(1j * (np.arctan2(p[:, 1], p[:, 0]) + np.pi / 2)))) / np.pi
    prong = 1.02 + (p[:, 1] - R_BAND) / (GIRDLE_Y - R_BAND) * 0.22
    gem = 1.26 + (p[:, 1] - CULET_Y) / (TABLE_Y - CULET_Y) * 0.42
    return np.select([RING_KIND == BAND, RING_KIND == PRONG], [up_band, prong], gem)

ORDER = draw_order()
DRAW = (0.18, 3.7)

def gather(p, t):
    """sweep: points appear where the drawing light has passed"""
    head = smooth((t - DRAW[0]) / (DRAW[1] - DRAW[0])) * ORDER.max()
    k = smooth((head - ORDER) / 0.045)
    return p, k, np.abs(head - ORDER) < 0.03`.split("\n");

  const LINE0 = 16;
  const lines = SOURCE;

  const CARET = [
    [0.0, 44],
    [0.35, 48],
    [1.1, 58],
    [1.8, 68],
    [2.4, 64],
    [3.1, 72],
    [3.7, 78],
    [4.4, 86],
    [5.2, 92],
    [6.2, 98],
    [7.4, 104],
    [8.8, 110],
    [10.2, 116],
    [11.6, 120],
    [13.2, 124],
    [14.6, 128],
    [16.0, 132],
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
    if (lineNo > caret + 0.98) return t < 0.9 && lineNo > 46 ? 0 : lines[lineNo - LINE0]?.length ?? 0;
    const text = lines[lineNo - LINE0] || "";
    const frac = Math.min(1, Math.max(0, caret - lineNo + 1));
    if (t > 1.0 && lineNo <= caret + 8) return text.length;
    return Math.floor(text.length * frac);
  }

  let codeKey = "";

  function drawCode(t) {
    const caret = caretLine(t);
    const active = Math.round(caret);
    const key = active + ":" + typedCount(t, active) + ":" + (t < 1 ? t.toFixed(1) : "1");
    if (key === codeKey) return;
    codeKey = key;
    const visible = Math.ceil(codeH / codeLine) + 2;
    const start = Math.max(LINE0, Math.min(active - 4, LINE0 + lines.length - visible));
    const end = Math.min(LINE0 + lines.length - 1, start + visible);
    let html = "";
    for (let n = start; n <= end; n++) {
      const idx = n - LINE0;
      const full = lines[idx] || "";
      const count = typedCount(t, n);
      const shown = count >= full.length ? highlighted[idx] : highlight(full.slice(0, count));
      const dist = Math.abs(n - caret);
      const fade = dist < 6 ? 1 : Math.max(0.18, 1 - (dist - 6) * 0.16);
      const isActive = n === active;
      const caretHtml = isActive ? '<span class="caret"></span>' : "";
      html += `<div class="row${isActive ? " active" : ""}" style="opacity:${fade.toFixed(2)}"><span class="ln">${n}</span><span>${shown}${caretHtml}</span></div>`;
    }
    codeEl.innerHTML = html;
  }

  let t = frozen == null || Number.isNaN(frozen) ? 0 : Math.max(0, Math.min(LOOP, frozen));
  let paused = frozen != null;
  let origin = performance.now();
  let last = performance.now();
  let fps = 60;
  let fpsAcc = 0;
  let fpsN = 0;

  function tick(now) {
    const dt = Math.max(0.001, (now - last) / 1000);
    last = now;
    if (!paused) {
      t = ((now - origin) / 1000) % LOOP;
    }
    const frame = renderFrame(t);
    paint();
    fpsAcc += 1 / dt;
    fpsN++;
    if (fpsN >= 12) {
      fps = fpsAcc / fpsN;
      fpsAcc = 0;
      fpsN = 0;
    }
    updateHud(t, frame, paused ? fps : fps);
    drawCode(t);
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      if (paused) {
        paused = false;
        origin = performance.now() - t * 1000;
      } else {
        paused = true;
      }
    }
    if (e.key === "r" || e.key === "R") {
      t = 0;
      paused = false;
      origin = performance.now();
      codeKey = "";
    }
  });
  artEl.addEventListener("click", () => {
    t = 0;
    paused = false;
    origin = performance.now();
    codeKey = "";
  });

  resize();
  requestAnimationFrame(tick);
})();
